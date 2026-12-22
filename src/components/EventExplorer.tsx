import { ArrowDown, ArrowUp, CalendarDays, CalendarPlus, ChevronsDownUp, ChevronsUpDown, Compass, Heart, List, Plus, Search, Share2, Star, X } from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ClientEvent } from '../lib/data';
import { CATEGORIES, type Category, type Town } from '../lib/event';
import {
  DEFAULT_FILTERS,
  TIMEFRAMES,
  TOWN_OPTIONS,
  MAX_QUERY_LENGTH,
  filterEvents,
  highlightTerms,
  isDefault,
  parseFilters,
  serializeFilters,
  tokenize,
  type FilterState,
  type Timeframe,
} from '../lib/filters';
import { groupEvents, pickHighlights, type Highlights } from '../lib/highlights';
import { initiallyOpen } from '../lib/threads';
import { addDays, easternDateKey, endsAtMs, formatDayLong, formatDayShort, formatSyncShort } from '../lib/time';
import { SAVED_KEY, loadSaved, parseSaved, savedCalendar, storeSaved, toggleSaved } from '../lib/saved';
import { DEFAULT_VIEW, parseView, shareableView, withView, type ViewMode, type ViewState } from '../lib/view';
import EventCard from './EventCard';
import EventDetail from './EventDetail';
import Thread, { DayParts } from './Thread';
import HighlightStrip from './HighlightStrip';
import WeekView from './WeekView';
import type { Lang } from '../i18n/lang';
import { LangProvider } from '../i18n/react';
import { UI, townLabel } from '../i18n/ui';

/** Days listed at first, and added by each "Show more days". */
const DAYS_PER_PAGE = 14;
/** Days start open until this many events are showing: a couple of days normally, more when searching. */
const OPEN_EVENTS = 12;
const OPEN_MATCHES = 40;

/** The filters offered as pills under the search box; All filters has the rest. */
const QUICK_TIMES: Timeframe[] = ['today', 'tonight', 'weekend'];
const QUICK_TOWNS: Town[] = ['Wheaton', 'Silver Spring', 'Kensington'];
const QUICK_CATEGORIES: Category[] = ['Free', 'Family & Kids', 'Outdoors/Parks'];

export interface SourceOption {
  id: string;
  name: string;
  isChamber: boolean;
}

interface Props {
  /** Events rendered into the page at build time (the first page). */
  initialEvents: ClientEvent[];
  /** Total upcoming events; the rest load from dataUrl. */
  total: number;
  dataUrl: string;
  sources: SourceOption[];
  /** Build timestamp, so server and first client render agree on "now". */
  renderedAt: string;
  /** Highlight cards as of the build, shown until every event has loaded. */
  initialHighlights: Highlights<ClientEvent>;
  /** The Chamber's own calendar, for when it has nothing listed here. */
  chamberCalendarUrl: string;
  /** Language of the page's own text (event details stay as posted). */
  lang?: Lang;
}

/** Marks the history entries this page adds: one for an opened event, or for a switch of view. */
interface HistoryMark {
  grep: 'event' | 'view';
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export default function EventExplorer({
  initialEvents,
  total,
  dataUrl,
  sources,
  renderedAt,
  initialHighlights,
  chamberCalendarUrl,
  lang = 'en',
}: Props) {
  const ui = UI[lang];
  const t = ui.explorer;
  const [events, setEvents] = useState<ClientEvent[]>(initialEvents);
  const [loaded, setLoaded] = useState(initialEvents.length >= total);
  const [loadError, setLoadError] = useState(false);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [now, setNow] = useState(() => new Date(renderedAt));
  const [dayLimit, setDayLimit] = useState(DAYS_PER_PAGE);
  /** Threads the visitor has opened (true) or folded (false); the rest follow the defaults. */
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [shareMessage, setShareMessage] = useState('');
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW);
  const urlReady = useRef(false);
  /** Set just before a page-like change, so the URL update adds a history entry. */
  const pushNext = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // After hydration: read filters from the URL, use the real clock, load all events.
  useEffect(() => {
    setFilters(parseFilters(window.location.search));
    setView(parseView(window.location.search));
    setNow(new Date());
    urlReady.current = true;
    const tick = window.setInterval(() => setNow(new Date()), 60_000);

    if (initialEvents.length < total) {
      fetch(dataUrl)
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
        .then((data: { events: ClientEvent[] }) => {
          setEvents(data.events);
          setLoaded(true);
        })
        .catch(() => setLoadError(true));
    }
    return () => window.clearInterval(tick);
  }, [dataUrl, initialEvents.length, total]);

  // Keep the URL in step with the filters and view so any view can be shared.
  // "Page-like" changes (opening an event, switching between List, Week and
  // Saved) add a history entry, so Back undoes them; filters, search and the
  // week view's day just update the current entry.
  useEffect(() => {
    if (!urlReady.current) return;
    const push = pushNext.current;
    pushNext.current = false;
    const qs = withView(serializeFilters(filters), shareableView(view, easternDateKey()));
    const url = `${window.location.pathname}${qs}${window.location.hash}`;
    if (url === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
    if (push) {
      window.history.pushState({ grep: view.event ? 'event' : 'view' } satisfies HistoryMark, '', url);
    } else {
      // An entry opened for an event stays marked as such only while the event is open.
      const mark = window.history.state as HistoryMark | null;
      window.history.replaceState(mark?.grep === 'event' && !view.event ? null : mark, '', url);
    }
  }, [filters, view]);

  // Back and Forward: show the view (and event) of that history entry. Filters
  // aren't part of history, so they stay as they are.
  useEffect(() => {
    const onPop = () => setView(parseView(window.location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    setDayLimit(DAYS_PER_PAGE);
    setFolds({});
  }, [filters]);

  // After jumping to a day, or folding one from further down: bring its heading back into view.
  const jumpTo = useRef<string | null>(null);
  useEffect(() => {
    if (!jumpTo.current) return;
    const thread = document.getElementById(`thread-${jumpTo.current}`);
    if (!thread) return;
    jumpTo.current = null;
    thread.scrollIntoView({ block: 'start' });
    thread.querySelector<HTMLElement>('[data-thread-toggle]')?.focus({ preventScroll: true });
  });
  const setFold = useCallback((id: string, open: boolean) => {
    const thread = document.getElementById(`thread-${id}`);
    const bar = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    if (!open && thread && thread.getBoundingClientRect().top < bar) jumpTo.current = id;
    setFolds((f) => ({ ...f, [id]: open }));
  }, []);

  // Press "/" anywhere to jump to the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const update = useCallback((patch: Partial<FilterState>) => setFilters((f) => ({ ...f, ...patch })), []);

  const results = useMemo(() => filterEvents(events, filters, now), [events, filters, now]);
  // The week view has its own day picker, so it ignores the "When" filter.
  const weekResults = useMemo(
    () => (view.view === 'week' ? filterEvents(events, { ...filters, when: 'all' }, now) : []),
    [events, filters, now, view.view],
  );
  const todayKey = easternDateKey(now);
  const selected = useMemo(() => (view.event ? events.find((e) => e.id === view.event) ?? null : null), [events, view.event]);

  // Saved events live in this browser only. Other open tabs stay in step through the storage event.
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    setSavedIds(loadSaved());
    const onStorage = (e: StorageEvent) => {
      if (e.key === SAVED_KEY) setSavedIds(parseSaved(e.newValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const savedResults = useMemo(
    () => (savedIds.length ? filterEvents(events, DEFAULT_FILTERS, now).filter((e) => savedSet.has(e.id)) : []),
    [events, now, savedIds.length, savedSet],
  );

  // Forget saved events that are over (events.json lists upcoming events only).
  useEffect(() => {
    if (!loaded || loadError || !savedIds.length) return;
    const known = new Set(events.map((e) => e.id));
    const kept = savedIds.filter((id) => known.has(id));
    if (kept.length !== savedIds.length) {
      setSavedIds(kept);
      storeSaved(kept);
    }
  }, [loaded, loadError, events, savedIds]);

  const toggleSave = useCallback(
    (id: string) => {
      const title = events.find((e) => e.id === id)?.title ?? '';
      setSavedIds((prev) => {
        const next = toggleSaved(prev, id);
        storeSaved(next);
        setAnnouncement(next.includes(id) ? t.saved.announceSaved(title) : t.saved.announceRemoved(title));
        return next;
      });
    },
    [events, t],
  );

  function downloadSaved() {
    const ics = savedCalendar(savedResults, window.location.origin, new Date(), t.saved.calendarName);
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = t.saved.fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // A shared link to an event that has since ended (or never existed): drop it once everything has loaded.
  useEffect(() => {
    if (view.event && !selected && (loaded || loadError)) setView((v) => ({ ...v, event: null }));
  }, [view.event, selected, loaded, loadError]);

  const closing = useRef(false);
  const closeEvent = useCallback(() => {
    // Esc can reach this twice (the panel's own key handler and the dialog's): step back only once.
    if (closing.current) return;
    closing.current = true;
    // Opened from this page: step back, so Back afterwards doesn't reopen it.
    // Opened from a shared link: there's no entry of ours to go back to.
    if ((window.history.state as HistoryMark | null)?.grep === 'event') window.history.back();
    else setView((v) => ({ ...v, event: null }));
  }, []);

  // However the details were closed (button, Esc, Back), return focus to the event they were opened from.
  const opener = useRef<HTMLElement | null>(null);
  const openedId = useRef<string | null>(null);
  useEffect(() => {
    closing.current = false;
    if (selected) {
      openedId.current = selected.id;
    } else if (openedId.current) {
      const link = opener.current?.isConnected
        ? opener.current
        : document.querySelector<HTMLElement>(`[data-event-button="${CSS.escape(openedId.current)}"]`);
      link?.focus({ preventScroll: true });
      openedId.current = null;
    }
  }, [selected]);

  const selectEvent = useCallback(
    (id: string, from?: HTMLElement) => {
      if (view.event === id) return closeEvent();
      opener.current = from ?? null;
      // Opening the panel adds a history entry; going from one event to another reuses it.
      pushNext.current = view.event === null;
      setView((v) => ({ ...v, event: id }));
    },
    [view.event, closeEvent],
  );

  const weekMode = view.view === 'week';
  const savedMode = view.view === 'saved';
  const setMode = (mode: ViewMode) => {
    if (mode === view.view) return;
    pushNext.current = true;
    setView((v) => ({ ...v, view: mode }));
  };
  const terms = useMemo(() => highlightTerms(tokenize(filters.q)), [filters.q]);

  // Facet counts: how many events match each option, with the other filters as they are.
  // Towns and sources count that one option ("Kensington 75"), like a shop's filters.
  // The week view ignores "When", so its counts do too.
  const counts = useMemo(() => {
    const base: FilterState = view.view === 'week' ? { ...filters, when: 'all' } : filters;
    const count = (patch: Partial<FilterState>) => filterEvents(events, { ...base, ...patch }, now).length;
    return {
      when: Object.fromEntries(TIMEFRAMES.map((tf) => [tf, count({ when: tf })])) as Record<Timeframe, number>,
      chamber: count({ chamber: true }),
      towns: Object.fromEntries(TOWN_OPTIONS.map((t) => [t, count({ towns: [t] })])) as Record<Town, number>,
      categories: Object.fromEntries(
        CATEGORIES.map((c) => [c, count({ categories: toggle(filters.categories.filter((x) => x !== c), c) })]),
      ) as Record<Category, number>,
      sources: Object.fromEntries(sources.map((s) => [s.id, count({ sources: [s.id] })])) as Record<string, number>,
    };
  }, [events, filters, now, sources, view.view]);

  const highlights = useMemo(() => pickHighlights(events, now), [events, now]);
  const chamberTotal = useMemo(() => filterEvents(events, { ...DEFAULT_FILTERS, chamber: true }, now).length, [events, now]);

  // The header's "N upcoming events" was counted when the page was built; keep it current.
  const upcomingCount = useMemo(() => filterEvents(events, DEFAULT_FILTERS, now).length, [events, now]);
  useEffect(() => {
    if (!loaded) return;
    document.querySelectorAll('[data-upcoming-count]').forEach((el) => {
      el.textContent = String(upcomingCount);
    });
  }, [loaded, upcomingCount]);

  // Same for "Synced 8:55 PM": once that's yesterday, the time needs its date.
  useEffect(() => {
    document.querySelectorAll<HTMLTimeElement>('time[data-synced]').forEach((el) => {
      el.textContent = formatSyncShort(el.dateTime, now, lang);
    });
  }, [now, lang]);

  // A shared link can open an event that has since ended: say so, and offer nothing for it.
  const selectedEnded = selected !== null && endsAtMs(selected) < now.getTime();

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: t.shareTitle, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareMessage(t.linkCopied);
    } catch {
      setShareMessage(t.copyAddressBar);
    }
    window.setTimeout(() => setShareMessage(''), 2500);
  }

  // Hide a town with no upcoming events at all (Glenmont, most of the time),
  // so nobody taps a chip that can only show "0". It comes back as soon as
  // any source lists an event there, and stays if a shared link selects it.
  const townTotals = useMemo(() => {
    const totals = Object.fromEntries(TOWN_OPTIONS.map((t) => [t, 0])) as Record<Town, number>;
    for (const e of filterEvents(events, DEFAULT_FILTERS, now)) totals[e.town] += 1;
    return totals;
  }, [events, now]);
  const shownTowns = TOWN_OPTIONS.filter((town) => townTotals[town] > 0 || filters.towns.includes(town));

  const shownCount = savedMode ? savedResults.length : weekMode ? weekResults.length : results.length;

  // Everything narrowing the list right now, each with how to undo it.
  const setWhen = (when: Timeframe) => update({ when: filters.when === when ? 'all' : when });
  const toggleTown = (town: Town) => update({ towns: toggle(filters.towns, town) });
  const toggleCategory = (c: Category) => update({ categories: toggle(filters.categories, c) });
  const toggleSource = (id: string) => update({ sources: toggle(filters.sources, id) });
  const active: Array<{ key: string; label: string; remove: () => void }> = [
    ...(filters.chamber ? [{ key: 'chamber', label: t.chamberEventsShort, remove: () => update({ chamber: false }) }] : []),
    ...(filters.when !== 'all' && !weekMode
      ? [{ key: 'when', label: ui.timeframes[filters.when], remove: () => update({ when: 'all' }) }]
      : []),
    ...filters.towns.map((town) => ({ key: town, label: townLabel(town, lang), remove: () => toggleTown(town) })),
    ...filters.categories.map((c) => ({ key: c, label: ui.categories[c], remove: () => toggleCategory(c) })),
    ...filters.sources.map((id) => ({
      key: id,
      label: sources.find((s) => s.id === id)?.name ?? id,
      remove: () => toggleSource(id),
    })),
  ];
  const filtering = !isDefault(filters);

  const searchBar = (
    <form role="search" onSubmit={(e) => e.preventDefault()}>
      <label htmlFor="grep" className="sr-only">
        {t.searchLabel}
      </label>
      <div className="flex h-11 items-center rounded-xl border border-line bg-field focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-accent hover:border-line-strong md:h-12">
        <Search aria-hidden="true" size={18} className="ml-3.5 shrink-0 text-ink-mute" />
        <input
          ref={searchRef}
          id="grep"
          type="search"
          inputMode="search"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={t.placeholder}
          maxLength={MAX_QUERY_LENGTH}
          value={filters.q}
          onChange={(e) => update({ q: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && filters.q) {
              e.preventDefault();
              update({ q: '' });
            }
          }}
          className="min-w-0 flex-1 bg-transparent px-2.5 text-base text-ink outline-none placeholder:text-ink-mute [&::-webkit-search-cancel-button]:hidden"
        />
        {filters.q ? (
          <button
            type="button"
            onClick={() => update({ q: '' })}
            className="mr-1 inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-hover hover:text-ink"
          >
            <X aria-hidden="true" size={18} />
            <span className="sr-only">{t.clearSearch}</span>
          </button>
        ) : (
          <kbd aria-hidden="true" className="mr-3 hidden rounded border border-line px-1.5 font-mono text-xs text-ink-mute md:block">
            /
          </kbd>
        )}
      </div>
    </form>
  );

  const allFilters = (
    <button type="button" className="chip max-md:order-first max-md:min-h-9" aria-haspopup="dialog" onClick={() => setDrawerOpen(true)}>
      <Plus aria-hidden="true" size={13} className="-mr-0.5" /> {t.allFilters}
      {active.length > 0 && (
        <span className="rounded-full bg-brand px-1.5 text-xs font-semibold text-on-brand">
          <span className="sr-only">, </span>
          {active.length}
          <span className="sr-only">{t.activeSuffix(active.length)}</span>
        </span>
      )}
    </button>
  );

  const controls = (
    <div className="controls flex items-center gap-1.5">
      <PillRow label={t.quickPicks} hidden={savedMode}>
        {!weekMode &&
          QUICK_TIMES.map((when) => (
            <button key={when} type="button" className="chip" aria-pressed={filters.when === when} onClick={() => setWhen(when)}>
              {ui.timeframes[when]}
            </button>
          ))}
        {QUICK_TOWNS.map((town) => (
          <button key={town} type="button" className="chip" aria-pressed={filters.towns.includes(town)} onClick={() => toggleTown(town)}>
            {townLabel(town, lang)}
          </button>
        ))}
        {QUICK_CATEGORIES.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={filters.categories.includes(c)} onClick={() => toggleCategory(c)}>
            {c === 'Outdoors/Parks' ? t.outdoors : ui.categories[c]}
          </button>
        ))}
      </PillRow>
      {!savedMode && allFilters}
      <div role="group" aria-label={t.showAs} className="segmented max-md:hidden">
        <button type="button" aria-pressed={view.view === 'list'} onClick={() => setMode('list')}>
          {t.views.list}
        </button>
        <button type="button" aria-pressed={weekMode} onClick={() => setMode('week')}>
          {t.views.week}
        </button>
        <button type="button" aria-pressed={savedMode} onClick={() => setMode('saved')}>
          {t.views.saved}
          {savedResults.length > 0 && <SavedCount n={savedResults.length} />}
        </button>
      </div>
      <button type="button" className={`icon-btn max-md:size-8 ${savedMode ? 'max-md:hidden' : ''}`} onClick={share} title={t.share}>
        <Share2 aria-hidden="true" size={15} />
        <span className="sr-only">{t.share}</span>
      </button>
    </div>
  );

  // What the list shows, and what is narrowing it. With nothing to say it's there for screen readers only.
  const showSummary = filtering || savedMode || loadError;
  const summary = (
    <div className={showSummary ? 'flex flex-wrap items-center gap-x-2 gap-y-1.5' : 'sr-only'}>
      <p aria-live="polite" className="mr-1 text-sm text-ink-soft">
        <strong className="font-semibold text-ink">{shownCount}</strong>{' '}
        {t.count(shownCount, savedMode ? 'saved' : filtering ? 'match' : 'all')}
        {!loaded && !loadError && <span>{t.loading}</span>}
        {loadError && <span className="text-ink">{t.offline(events.length)}</span>}
      </p>
      {filtering && !savedMode && (
        <>
          {active.map((f) => (
            <button key={f.key} type="button" onClick={f.remove} className="pill inline-flex items-center gap-1 leading-6 hover:text-ink">
              <span className="sr-only">{t.removeFilter} </span>
              {f.label}
              <X aria-hidden="true" size={12} />
            </button>
          ))}
          <button
            type="button"
            className="min-h-6 px-1 text-[0.8125rem] font-semibold text-accent underline underline-offset-2 hover:text-accent-hover"
            onClick={() => setFilters(DEFAULT_FILTERS)}
          >
            {t.clearAll}
          </button>
        </>
      )}
    </div>
  );

  const chipWithCount = (key: string, label: string, pressed: boolean, count: number | null, onClick: () => void) => (
    <button key={key} type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {label} {count !== null && <span className="chip-count">{count}</span>}
    </button>
  );

  const filterDrawer = (
    <Drawer open={drawerOpen} labelledBy="filters-title" onClose={() => setDrawerOpen(false)}>
      <div className="flex min-h-full flex-col">
        <div className="drawer-head">
          <h2 id="filters-title" className="font-semibold">
            {t.filters}
          </h2>
          <button type="button" onClick={() => setDrawerOpen(false)} className="drawer-close">
            <X aria-hidden="true" size={18} /> {t.close}
          </button>
        </div>
        <div className="flex-1 space-y-4 px-4 py-3">
          <FilterRow label={t.rows.chamber}>
            <button type="button" className="chip" aria-pressed={filters.chamber} onClick={() => update({ chamber: !filters.chamber })}>
              <Star aria-hidden="true" size={14} /> {t.chamberEventsFull} <span className="chip-count">{counts.chamber}</span>
            </button>
          </FilterRow>
          {!weekMode && (
            <FilterRow label={t.rows.when}>
              {TIMEFRAMES.map((tf) =>
                chipWithCount(tf, ui.timeframes[tf], filters.when === tf, tf === 'all' ? null : counts.when[tf], () => update({ when: tf })),
              )}
            </FilterRow>
          )}
          <FilterRow label={t.rows.town}>
            {shownTowns.map((town) => chipWithCount(town, townLabel(town, lang), filters.towns.includes(town), counts.towns[town], () => toggleTown(town)))}
          </FilterRow>
          <FilterRow label={t.rows.category}>
            {CATEGORIES.map((c) => chipWithCount(c, ui.categories[c], filters.categories.includes(c), counts.categories[c], () => toggleCategory(c)))}
          </FilterRow>
          <FilterRow label={t.rows.source}>
            {sources.map((s) => chipWithCount(s.id, s.name, filters.sources.includes(s.id), counts.sources[s.id], () => toggleSource(s.id)))}
          </FilterRow>
          <p className="border-t border-line pt-3 text-xs text-ink-soft">
            <SearchTip lang={lang} />
          </p>
        </div>
        <div className="sticky bottom-0 flex items-center gap-3 border-t border-line bg-card px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setFilters((f) => ({ ...DEFAULT_FILTERS, q: f.q }))}
            disabled={active.length === 0}
          >
            {t.clearFilters}
          </button>
          <button type="button" className="btn btn-primary flex-1" onClick={() => setDrawerOpen(false)}>
            {t.showN(shownCount)}
          </button>
        </div>
      </div>
    </Drawer>
  );

  const cards = (list: ClientEvent[], level: 4 | 5 = 4, ongoing = false) => (
    <div className="event-list">
      {list.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          terms={terms}
          ongoing={ongoing}
          level={level}
          todayKey={todayKey}
          selected={event.id === view.event}
          onSelect={selectEvent}
          saved={savedSet.has(event.id)}
          onToggleSave={toggleSave}
        />
      ))}
    </div>
  );

  /**
   * The events as threads, one per day. The runs of days already open are a
   * thread of their own, after today's.
   */
  const renderThreads = (list: ClientEvent[], openEvents: number) => {
    const grouped = groupEvents(list, todayKey);
    const ongoing = grouped.ongoing;
    // Until every event has loaded, the last day may be missing some: leave it out.
    const days = !loaded && !loadError && grouped.days.length > 1 ? grouped.days.slice(0, -1) : grouped.days;
    const shown = days.slice(0, dayLimit);
    const opened = initiallyOpen(days, openEvents);
    const isDayOpen = (key: string) => folds[key] ?? opened.has(key);
    const ongoingOpen = folds.ongoing ?? openEvents > OPEN_EVENTS;
    const anyOpen = shown.some((d) => isDayOpen(d.key));
    const setAll = (open: boolean) =>
      setFolds(Object.fromEntries([...shown.map((d) => [d.key, open]), ['ongoing', open]]) as Record<string, boolean>);
    const goToDay = (index: number) => {
      const { key } = days[index];
      jumpTo.current = key;
      setDayLimit((n) => Math.max(n, index + 1));
      setFolds((f) => ({ ...f, [key]: true }));
    };
    const titles = (events: ClientEvent[]) => (
      <span lang={lang === 'en' ? undefined : 'en'}>{events.slice(0, 6).map((e) => e.title).join(' · ')}</span>
    );
    const dayButton = (index: number, label: string, icon: ReactNode) => (
      <button type="button" className="thread-step" disabled={!days[index]} onClick={() => goToDay(index)} title={label}>
        {icon}
        <span className="sr-only">{label}</span>
      </button>
    );

    /** Folds or opens everything; sits in the first heading. */
    const FoldAll = anyOpen ? ChevronsDownUp : ChevronsUpDown;
    const foldAllLabel = anyOpen ? t.collapseAll : t.expandAll;
    const foldAll = shown.length > 1 && (
      <button type="button" className="thread-step" onClick={() => setAll(!anyOpen)} title={foldAllLabel}>
        <FoldAll aria-hidden="true" size={16} />
        <span className="sr-only">{foldAllLabel}</span>
      </button>
    );

    const ongoingThread = ongoing.length > 0 && (
      <Thread
        key="ongoing"
        id="ongoing"
        level="day"
        label={t.ongoing}
        count={ongoing.length}
        open={ongoingOpen}
        onToggle={() => setFold('ongoing', !ongoingOpen)}
        preview={titles(ongoing)}
      >
        {cards(ongoing, 4, true)}
      </Thread>
    );
    const todayFirst = days[0]?.key === todayKey;
    return (
      <div>
        {!todayFirst && ongoingThread}
        {shown.map((day, i) => (
          <Fragment key={day.key}>
            <Thread
              id={day.key}
              level="day"
              label={dayLabel(day.key, todayKey, lang)}
              count={day.events.length}
              open={isDayOpen(day.key)}
              onToggle={() => setFold(day.key, !isDayOpen(day.key))}
              preview={titles(day.events)}
              actions={
                <div className="flex shrink-0">
                  {i === 0 && foldAll}
                  {isDayOpen(day.key) && days.length > 1 && (
                    <>
                      {dayButton(i - 1, t.previousDay, <ArrowUp aria-hidden="true" size={16} />)}
                      {dayButton(i + 1, t.nextDay, <ArrowDown aria-hidden="true" size={16} />)}
                    </>
                  )}
                </div>
              }
            >
              <DayParts day={day.key} events={day.events} isOpen={(id) => folds[id] ?? true} onToggle={(id) => setFold(id, !(folds[id] ?? true))}>
                {(events, level) => cards(events, level)}
              </DayParts>
            </Thread>
            {day.key === todayKey && ongoingThread}
          </Fragment>
        ))}
        {days.length > dayLimit && (
          <div className="mt-5 text-center">
            <button type="button" className="btn btn-outline" onClick={() => setDayLimit((n) => n + DAYS_PER_PAGE)}>
              {t.showMoreDays(days.length - dayLimit)}
            </button>
          </div>
        )}
      </div>
    );
  };

  const listView =
    results.length === 0 ? (
      <div className="surface border-dashed p-6 text-center">
        <p className="font-semibold">{t.noMatchTitle}</p>
        <p className="mt-1 text-ink-soft">{t.noMatchBody}</p>
        {filtering && (
          <button type="button" className="btn btn-primary mt-4" onClick={() => setFilters(DEFAULT_FILTERS)}>
            {t.clearAllFilters}
          </button>
        )}
      </div>
    ) : (
      renderThreads(results, filtering ? OPEN_MATCHES : OPEN_EVENTS)
    );

  const savedView = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[0.8125rem] text-ink-soft">
        <p>{t.saved.note}</p>
        {savedResults.length > 0 && (
          <button type="button" className="btn btn-sm btn-outline" onClick={downloadSaved}>
            <CalendarPlus aria-hidden="true" size={16} /> {t.saved.addAll}
          </button>
        )}
      </div>
      {savedResults.length === 0 ? (
        <div className="surface border-dashed p-6 text-center">
          <Heart aria-hidden="true" size={28} className="mx-auto text-accent" />
          <p className="mt-2 font-semibold">{t.saved.emptyTitle}</p>
          <p className="mt-1 text-ink-soft">{t.saved.emptyBody}</p>
          <button type="button" className="btn btn-outline mt-4" onClick={() => setMode('list')}>
            {t.saved.browse}
          </button>
        </div>
      ) : (
        renderThreads(savedResults, Infinity)
      )}
    </div>
  );

  const showChamber = () => {
    setFilters({ ...DEFAULT_FILTERS, chamber: true });
    setMode('list');
    toTop();
  };
  const goTo = (target: ViewMode | 'chamber' | 'new') => {
    if (target === 'chamber') return showChamber();
    if (target === 'new') {
      (document.getElementById('new-to-wheaton') as HTMLDialogElement | null)?.showModal();
      return;
    }
    setMode(target);
    toTop();
  };

  // Phones: app-style tab bar along the bottom of the screen.
  const tabBar = (
    <nav
      aria-label={t.tabs.label}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {(
          [
            ['list', t.tabs.list, List],
            ['week', t.tabs.week, CalendarDays],
            ['saved', t.tabs.saved, Heart],
            ['chamber', t.tabs.chamber, Star],
            ['new', t.tabs.new, Compass],
          ] as const
        ).map(([target, label, Icon]) => {
          const current = target === 'chamber' ? filters.chamber && view.view === 'list' : target === view.view && !(target === 'list' && filters.chamber);
          return (
            <li key={target}>
              <button
                type="button"
                aria-current={current ? 'true' : undefined}
                aria-haspopup={target === 'new' ? 'dialog' : undefined}
                onClick={() => goTo(target)}
                className={`relative flex min-h-12 w-full flex-col items-center justify-center text-[0.6875rem] leading-4 font-semibold ${
                  current ? 'text-accent' : 'text-ink-soft hover:text-ink'
                }`}
              >
                <Icon aria-hidden="true" size={20} strokeWidth={current ? 2.4 : 2} />
                {label}
                {target === 'saved' && savedResults.length > 0 && (
                  <span className="absolute top-0.5 left-1/2 ml-2">
                    <span className="sr-only">, </span>
                    <SavedCount n={savedResults.length} />
                    <span className="sr-only">{t.tabBadge(savedResults.length)}</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return (
    <LangProvider value={lang}>
      <section id="events" aria-labelledby="events-heading" className="space-y-3">
        <h2 id="events-heading" className="sr-only">
          {t.heading}
        </h2>

        {searchBar}
        {controls}
        {summary}
        {filterDrawer}

        {/* Searching or filtering hides the highlights, so what matches is right there. */}
        {view.view === 'list' && !filtering && (
          <HighlightStrip
            highlights={loaded ? highlights : initialHighlights}
            now={now}
            todayKey={todayKey}
            selectedId={view.event}
            onSelect={selectEvent}
            chamberCount={chamberTotal}
            onShowChamber={showChamber}
            chamberCalendarUrl={chamberCalendarUrl}
          />
        )}

        {weekMode ? (
          <WeekView
            events={weekResults}
            todayKey={todayKey}
            day={view.day ?? todayKey}
            onDayChange={(day) => setView((v) => ({ ...v, day }))}
            selectedId={view.event}
            onSelect={selectEvent}
            savedIds={savedSet}
            onToggleSave={toggleSave}
          />
        ) : savedMode ? (
          savedView
        ) : (
          listView
        )}

        {selected && (
          <Drawer open labelledBy="event-detail-title" focusId="event-detail-title" contentKey={selected.id} onClose={closeEvent}>
            <EventDetail
              event={selected}
              onClose={closeEvent}
              saved={savedSet.has(selected.id)}
              onToggleSave={toggleSave}
              ended={selectedEnded}
              todayKey={todayKey}
            />
          </Drawer>
        )}

        {/* Screen readers hear "Saved …" / "Removed …" when a heart is pressed. */}
        <p role="status" className="sr-only">
          {announcement}
        </p>
        <p
          role="status"
          className={
            shareMessage
              ? 'surface fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 px-4 py-2 text-sm font-semibold md:bottom-6'
              : 'sr-only'
          }
        >
          {shareMessage}
        </p>

        {tabBar}
      </section>
    </LangProvider>
  );
}

function toTop() {
  window.scrollTo({ top: 0 });
}

/** "Today · Saturday, December 19", or "Today · Sat, Dec 19" on phones. */
function dayLabel(key: string, todayKey: string, lang: Lang): ReactNode {
  const t = UI[lang].explorer;
  const prefix = key === todayKey ? `${t.today} · ` : key === addDays(todayKey, 1) ? `${t.tomorrow} · ` : '';
  const short = formatDayShort(key, lang);
  return (
    <>
      {prefix}
      <span className="max-sm:hidden">{formatDayLong(key, lang)}</span>
      <span className="sm:hidden">{prefix ? short : short.charAt(0).toUpperCase() + short.slice(1)}</span>
    </>
  );
}

function SavedCount({ n }: { n: number }) {
  return <span className="rounded-full bg-brand px-1.5 text-[0.7rem] leading-4 font-semibold text-on-brand">{n}</span>;
}

/** One line of filter pills. When they don't all fit it scrolls sideways, and fades at the edge with more to see. */
function PillRow({ label, hidden, children }: { label: string; hidden: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });
  const check = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const start = el.scrollLeft > 4;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((m) => (m.start === start && m.end === end ? m : { start, end }));
  }, []);
  // Which pills show depends on the view, so check after every render as well as on resize.
  useEffect(check);
  useEffect(() => {
    const observer = new ResizeObserver(check);
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [check]);
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      onScroll={check}
      className={`scroll-row min-w-0 flex-1 ${more.start ? 'fade-start' : ''} ${more.end ? 'fade-end' : ''} ${hidden ? 'invisible' : ''}`}
    >
      {children}
    </div>
  );
}

/** A modal panel: slides up on phones, in from the right on wider screens. Focus stays inside; Esc and the backdrop close it. */
function Drawer({
  open,
  labelledBy,
  focusId,
  contentKey,
  onClose,
  children,
}: {
  open: boolean;
  labelledBy: string;
  /** Move focus here once open, instead of to the first button. */
  focusId?: string;
  /** Changes when the panel shows something new: scrolls it back to the top. */
  contentKey?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) return;
    dialog.scrollTop = 0;
    if (focusId) document.getElementById(focusId)?.focus();
  }, [open, focusId, contentKey]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="drawer"
    >
      {open && children}
    </dialog>
  );
}

function SearchTip({ lang }: { lang: Lang }) {
  const [before, after] = UI[lang].explorer.tip;
  return (
    <>
      {before}
      <kbd className="rounded border border-line-strong px-1 font-mono">/</kbd>
      {after}
    </>
  );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-xs font-semibold tracking-wider text-ink-soft uppercase">{label}</p>
      <div className="scroll-row">{children}</div>
    </div>
  );
}
