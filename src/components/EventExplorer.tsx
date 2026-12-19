import { CalendarDays, CalendarPlus, Compass, Heart, List, Search, Share2, SlidersHorizontal, Star, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ClientEvent } from '../lib/data';
import { CATEGORIES, type Category, type Town } from '../lib/event';
import {
  DEFAULT_FILTERS,
  QUICK_PICKS,
  TIMEFRAMES,
  TOWN_OPTIONS,
  MAX_QUERY_LENGTH,
  filterEvents,
  highlightTerms,
  isDefault,
  isPickActive,
  parseFilters,
  serializeFilters,
  togglePick,
  tokenize,
  type FilterState,
  type Timeframe,
} from '../lib/filters';
import { addDays, easternDateKey, endsAtMs, formatDayLong, startKey } from '../lib/time';
import { SAVED_KEY, loadSaved, parseSaved, savedCalendar, storeSaved, toggleSaved } from '../lib/saved';
import { DEFAULT_VIEW, parseView, shareableView, withView, type ViewMode, type ViewState } from '../lib/view';
import EventCard from './EventCard';
import EventDetail from './EventDetail';
import WeekView from './WeekView';
import type { Lang } from '../i18n/lang';
import { LangProvider } from '../i18n/react';
import { UI, townLabel } from '../i18n/ui';

const PAGE_SIZE = 40;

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
  /** Desktop right-hand column (Chamber spotlight, new-resident links), rendered by Astro. */
  rail?: ReactNode;
  /** Language of the page's own text (event details stay as posted). */
  lang?: Lang;
}

const DESKTOP_QUERY = '(min-width: 64rem)';

/** Marks the history entries this page adds: one for an opened event, or for a switch of view. */
interface HistoryMark {
  grep: 'event' | 'view';
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

interface Group {
  key: string;
  label: string;
  ongoing: boolean;
  events: ClientEvent[];
}

function groupByDay(events: ClientEvent[], todayKey: string, lang: Lang): Group[] {
  const t = UI[lang].explorer;
  const groups = new Map<string, Group>();
  const ongoing: ClientEvent[] = [];
  for (const event of events) {
    const key = startKey(event);
    if (key < todayKey) {
      ongoing.push(event);
      continue;
    }
    let group = groups.get(key);
    if (!group) {
      const prefix = key === todayKey ? `${t.today} · ` : key === addDays(todayKey, 1) ? `${t.tomorrow} · ` : '';
      group = { key, label: `${prefix}${formatDayLong(key, lang)}`, ongoing: false, events: [] };
      groups.set(key, group);
    }
    group.events.push(event);
  }
  const result = [...groups.values()];
  if (ongoing.length) {
    result.push({ key: 'ongoing', label: t.ongoing, ongoing: true, events: ongoing });
  }
  return result;
}

export default function EventExplorer({ initialEvents, total, dataUrl, sources, renderedAt, rail, lang = 'en' }: Props) {
  const ui = UI[lang];
  const t = ui.explorer;
  const [events, setEvents] = useState<ClientEvent[]>(initialEvents);
  const [loaded, setLoaded] = useState(initialEvents.length >= total);
  const [loadError, setLoadError] = useState(false);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [now, setNow] = useState(() => new Date(renderedAt));
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [shareMessage, setShareMessage] = useState('');
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const urlReady = useRef(false);
  /** Set just before a page-like change, so the URL update adds a history entry. */
  const pushNext = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useRef<HTMLDialogElement>(null);

  // The phone filter panel has no place on desktop; close it if the window grows.
  useEffect(() => {
    if (isDesktop) setSheetOpen(false);
  }, [isDesktop]);

  // Open and close the phone filter panel as a real modal dialog (focus stays inside; Esc closes it).
  useEffect(() => {
    const dialog = sheetRef.current;
    if (!dialog) return;
    if (sheetOpen && !dialog.open) dialog.showModal();
    if (!sheetOpen && dialog.open) dialog.close();
  }, [sheetOpen]);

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

  useEffect(() => setVisible(PAGE_SIZE), [filters]);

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
  const openedId = useRef<string | null>(null);
  useEffect(() => {
    closing.current = false;
    if (selected) {
      openedId.current = selected.id;
    } else if (openedId.current) {
      document
        .querySelector<HTMLElement>(`[data-event-button="${CSS.escape(openedId.current)}"]`)
        ?.focus({ preventScroll: true });
      openedId.current = null;
    }
  }, [selected]);

  const selectEvent = useCallback(
    (id: string) => {
      if (view.event === id) return closeEvent();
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
  const groups = useMemo(() => groupByDay(results.slice(0, visible), todayKey, lang), [results, visible, todayKey, lang]);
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

  // The header's "N upcoming events" was counted when the page was built; keep it current.
  const upcomingCount = useMemo(() => filterEvents(events, DEFAULT_FILTERS, now).length, [events, now]);
  useEffect(() => {
    if (!loaded) return;
    document.querySelectorAll('[data-upcoming-count]').forEach((el) => {
      el.textContent = String(upcomingCount);
    });
  }, [loaded, upcomingCount]);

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
  const hiddenTowns = TOWN_OPTIONS.filter((t) => townTotals[t] === 0 && !filters.towns.includes(t));

  const shownCountFor = savedMode ? savedResults.length : weekMode ? weekResults.length : results.length;
  const activeFilterCount = filters.towns.length + filters.categories.length + filters.sources.length + (filters.chamber ? 1 : 0);

  const searchBar = (
    <div className="explorer-search sticky top-0 z-20 -mx-3 bg-paper px-3 pt-2 pb-1 sm:-mx-4 sm:px-4 lg:static lg:m-0 lg:p-0">
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="grep" className="sr-only">
          {t.searchLabel}
        </label>
        <div className="flex h-10 items-center rounded-lg border border-line-strong bg-card focus-within:border-civic focus-within:outline-3 focus-within:outline-offset-1 focus-within:outline-civic/40">
          <Search aria-hidden="true" size={17} className="ml-3 shrink-0 text-ink-soft" />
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
            className="min-w-0 flex-1 bg-transparent px-2 text-base text-ink outline-none lg:text-sm placeholder:text-ink-soft"
          />
          {filters.q && (
            <button
              type="button"
              onClick={() => update({ q: '' })}
              className="mr-0.5 inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-civic-soft hover:text-ink"
            >
              <X aria-hidden="true" size={18} />
              <span className="sr-only">{t.clearSearch}</span>
            </button>
          )}
        </div>
      </form>

      {/* Quick picks. Phones also get the Filters button (the full list opens in a panel) and the Chamber toggle. */}
      <div role="group" aria-label={t.quickPicks} className={`scroll-row mt-1.5 ${savedMode ? 'hidden' : ''}`}>
        <button type="button" className="chip lg:hidden" aria-haspopup="dialog" onClick={() => setSheetOpen(true)}>
          <SlidersHorizontal aria-hidden="true" size={15} /> {t.filters}
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-civic px-1.5 text-xs font-semibold text-on-civic">
              <span className="sr-only">, </span>
              {activeFilterCount}
              <span className="sr-only">{t.activeSuffix(activeFilterCount)}</span>
            </span>
          )}
        </button>
        <button
          type="button"
          className="chip lg:hidden"
          aria-pressed={filters.chamber}
          onClick={() => update({ chamber: !filters.chamber })}
        >
          <Star aria-hidden="true" size={15} /> {t.chamberChip}
        </button>
        {QUICK_PICKS.filter((pick) => !(weekMode && pick.patch.when)).map((pick) => (
          <button
            key={pick.id}
            type="button"
            className="chip"
            aria-pressed={isPickActive(filters, pick)}
            onClick={() => setFilters((f) => togglePick(f, pick))}
          >
            {ui.quickPicks[pick.id] ?? pick.label}
          </button>
        ))}
      </div>
    </div>
  );

  const filterControls = (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={filters.chamber}
          onClick={() => update({ chamber: !filters.chamber })}
          className={`inline-flex min-h-8 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-[0.8125rem] font-semibold ${
            filters.chamber
              ? 'border-chamber-strong bg-chamber-strong text-[#111418]'
              : 'border-chamber-strong bg-chamber-bg text-chamber hover:bg-chamber-hover'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Star aria-hidden="true" size={16} />
            <span className="lg:hidden">{t.chamberEventsFull}</span>
            <span className="hidden lg:inline">{t.chamberEventsShort}</span>
          </span>
          <span className="chip-count">{counts.chamber}</span>
        </button>
      </div>

      {!weekMode && (
        <FilterRow label={t.rows.when}>
          {TIMEFRAMES.map((tf) => (
            <button key={tf} type="button" className="chip" aria-pressed={filters.when === tf} onClick={() => update({ when: tf })}>
              {ui.timeframes[tf]} {tf !== 'all' && <span className="chip-count">{counts.when[tf]}</span>}
            </button>
          ))}
        </FilterRow>
      )}

      <FilterRow label={t.rows.town}>
        {TOWN_OPTIONS.filter((town) => !hiddenTowns.includes(town)).map((town) => (
          <button
            key={town}
            type="button"
            className="chip"
            aria-pressed={filters.towns.includes(town)}
            onClick={() => update({ towns: toggle(filters.towns, town) })}
          >
            {townLabel(town, lang)} <span className="chip-count">{counts.towns[town]}</span>
          </button>
        ))}
      </FilterRow>

      <FilterRow label={t.rows.category}>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className="chip"
            aria-pressed={filters.categories.includes(c)}
            onClick={() => update({ categories: toggle(filters.categories, c) })}
          >
            {ui.categories[c]} <span className="chip-count">{counts.categories[c]}</span>
          </button>
        ))}
      </FilterRow>

      <FilterRow label={t.rows.source}>
        {sources.map((s) => (
          <button
            key={s.id}
            type="button"
            className="chip"
            aria-pressed={filters.sources.includes(s.id)}
            onClick={() => update({ sources: toggle(filters.sources, s.id) })}
          >
            <span>{s.name}</span> <span className="chip-count">{counts.sources[s.id]}</span>
          </button>
        ))}
      </FilterRow>
    </>
  );

  // Desktop: the sticky left sidebar.
  const sidebar = (
    <div className="explorer-side hidden space-y-3 lg:block" aria-label={t.filters} role="group">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wider text-ink-soft uppercase">{t.filters}</h2>
        {!isDefault(filters) && (
          <button
            type="button"
            className="-my-1 py-1 text-sm font-semibold text-civic underline underline-offset-2"
            onClick={() => setFilters(DEFAULT_FILTERS)}
          >
            {t.clearAll}
          </button>
        )}
      </div>
      {filterControls}
      <p className="border-t border-line pt-3 text-xs text-ink-soft">
        <SearchTip lang={lang} />
      </p>
    </div>
  );

  // Phones and tablets: the same filters in a panel that slides up from the bottom.
  const sheet = (
    <dialog
      ref={sheetRef}
      aria-labelledby="filters-sheet-title"
      onClose={() => setSheetOpen(false)}
      onClick={(e) => {
        if (e.target === e.currentTarget) setSheetOpen(false);
      }}
      className="sheet mt-auto mb-0 max-h-[88dvh] w-full max-w-none rounded-t-2xl bg-paper p-0 text-ink backdrop:bg-black/45 lg:hidden"
    >
      {sheetOpen && (
        <div className="flex max-h-[88dvh] flex-col">
          <div className="flex items-center justify-between border-b border-line px-4 py-1.5">
            <h2 id="filters-sheet-title" className="text-lg font-bold">
              {t.filters}
            </h2>
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="-mr-2 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-ink-soft hover:bg-civic-soft hover:text-ink"
            >
              <X aria-hidden="true" size={18} /> {t.close}
            </button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
            {filterControls}
            <p className="border-t border-line pt-4 text-sm text-ink-soft">
              <SearchTip lang={lang} />
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line bg-card px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setFilters((f) => ({ ...DEFAULT_FILTERS, q: f.q }))}
              disabled={activeFilterCount === 0 && filters.when === 'all'}
            >
              {t.clearFilters}
            </button>
            <button type="button" className="btn btn-primary flex-1" onClick={() => setSheetOpen(false)}>
              {t.showN(shownCountFor)}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );

  const renderGroups = (list: Group[]) => (
    <div className="mt-1 space-y-3 lg:space-y-4">
      {list.map((group) => (
        <section key={group.key} aria-labelledby={`day-${group.key}`}>
          <h3
            id={`day-${group.key}`}
            className="sticky top-(--list-top) z-10 -mx-1 bg-paper px-1 py-1.5 text-sm font-bold tracking-tight lg:top-0"
          >
            {group.label}
          </h3>
          <div className="event-rows">
            {group.events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                terms={terms}
                ongoing={group.ongoing}
                todayKey={todayKey}
                selected={event.id === view.event}
                onSelect={selectEvent}
                saved={savedSet.has(event.id)}
                onToggleSave={toggleSave}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );

  const listView =
    results.length === 0 ? (
      <div className="mt-6 rounded-xl border border-dashed border-line-strong bg-card p-6 text-center">
        <p className="font-bold">{t.noMatchTitle}</p>
        <p className="mt-1 text-ink-soft">{t.noMatchBody}</p>
        {!isDefault(filters) && (
          <button type="button" className="btn btn-primary mt-4" onClick={() => setFilters(DEFAULT_FILTERS)}>
            {t.clearAllFilters}
          </button>
        )}
      </div>
    ) : (
      <>
        {renderGroups(groups)}
        {results.length > visible && (
          <div className="mt-6 text-center">
            <button type="button" className="btn btn-outline" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
              {t.showMore(Math.min(PAGE_SIZE, results.length - visible), results.length - visible)}
            </button>
          </div>
        )}
      </>
    );

  const savedGroups = useMemo(() => groupByDay(savedResults, todayKey, lang), [savedResults, todayKey, lang]);
  const savedView = (
    <div className="mt-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-lg bg-civic-soft px-3 py-2 text-[0.8125rem]">
        <p>{t.saved.note}</p>
        {savedResults.length > 0 && (
          <button type="button" className="btn btn-sm btn-primary" onClick={downloadSaved}>
            <CalendarPlus aria-hidden="true" size={16} /> {t.saved.addAll}
          </button>
        )}
      </div>
      {savedResults.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-line-strong bg-card p-6 text-center">
          <Heart aria-hidden="true" size={28} className="mx-auto text-civic" />
          <p className="mt-2 font-bold">{t.saved.emptyTitle}</p>
          <p className="mt-1 text-ink-soft">{t.saved.emptyBody}</p>
          <button type="button" className="btn btn-outline mt-4" onClick={() => setMode('list')}>
            {t.saved.browse}
          </button>
        </div>
      ) : (
        renderGroups(savedGroups)
      )}
    </div>
  );

  const goTo = (target: ViewMode | 'chamber' | 'new') => {
    if (target === 'list' || target === 'week' || target === 'saved') {
      setMode(target);
      document.getElementById('events')?.scrollIntoView({ block: 'start' });
      return;
    }
    if (target === 'chamber') {
      document.getElementById('chamber-heading')?.closest('section')?.scrollIntoView({ block: 'start' });
      return;
    }
    const panel = document.getElementById('new-to-wheaton') as HTMLDetailsElement | null;
    if (panel) {
      panel.open = true;
      panel.scrollIntoView({ block: 'start' });
      panel.querySelector('summary')?.focus();
    }
  };

  const savedBadge = savedResults.length > 0 && (
    <span className="rounded-full bg-civic px-1.5 text-[0.7rem] leading-4 font-semibold text-on-civic">
      {savedResults.length}
    </span>
  );

  // Phones and tablets: app-style tab bar along the bottom of the screen.
  const tabBar = (
    <nav
      aria-label={t.tabs.label}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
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
          const current = target === view.view;
          return (
            <li key={target}>
              <button
                type="button"
                aria-current={current ? 'true' : undefined}
                onClick={() => goTo(target)}
                className={`relative flex min-h-12 w-full flex-col items-center justify-center text-[0.6875rem] leading-4 font-semibold ${
                  current ? 'text-civic' : 'text-ink-soft hover:text-ink'
                }`}
              >
                <Icon aria-hidden="true" size={20} strokeWidth={current ? 2.4 : 2} />
                {label}
                {target === 'saved' && savedResults.length > 0 && (
                  <span className="absolute top-0.5 left-1/2 ml-2">
                    <span className="sr-only">, </span>
                    {savedBadge}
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

  const detail = selected && (
    <EventDetail
      event={selected}
      onClose={closeEvent}
      saved={savedSet.has(selected.id)}
      onToggleSave={toggleSave}
      ended={selectedEnded}
      todayKey={todayKey}
    />
  );

  return (
    <LangProvider value={lang}>
    <section
      id="events"
      aria-labelledby="events-heading"
      className="explorer scroll-mt-2"
      // Day headings stick just below the phone search bar, which has no chips in the saved view.
      style={{ '--list-top': savedMode ? '3.2rem' : '5.8rem' } as CSSProperties}
    >
      <h2 id="events-heading" className="sr-only">
        {t.heading}
      </h2>

      {searchBar}
      {sidebar}
      {sheet}

      {/* Event details: the right-hand column on desktop, a panel that slides up on smaller screens. */}
      {selected && isDesktop && <div className="explorer-right">{detail}</div>}
      {selected && !isDesktop && (
        <DetailSheet eventId={selected.id} onClose={closeEvent}>
          {detail}
        </DetailSheet>
      )}

      <div className="explorer-main @container min-w-0">
        {/* Result summary */}
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p aria-live="polite" className="text-sm text-ink-soft">
            <strong className="font-bold text-ink">{shownCountFor}</strong>{' '}
            {t.count(shownCountFor, savedMode ? 'saved' : isDefault(filters) ? 'all' : 'match')}
            {!loaded && !loadError && <span>{t.loading}</span>}
            {loadError && <span className="text-warn">{t.offline(events.length)}</span>}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {shareMessage && (
              <span role="status" className="text-sm font-semibold text-ok">
                {shareMessage}
              </span>
            )}
            <div role="group" aria-label={t.showAs} className="segmented hidden lg:inline-flex">
              <button type="button" aria-pressed={view.view === 'list'} onClick={() => setMode('list')}>
                <List aria-hidden="true" size={16} className="mr-1 inline" />
                {t.views.list}
              </button>
              <button type="button" aria-pressed={weekMode} onClick={() => setMode('week')}>
                <CalendarDays aria-hidden="true" size={16} className="mr-1 inline" />
                {t.views.week}
              </button>
              <button type="button" aria-pressed={savedMode} onClick={() => setMode('saved')} className="inline-flex items-center gap-1.5">
                <Heart aria-hidden="true" size={16} className="inline" />
                {t.views.saved}
                {savedBadge}
              </button>
            </div>
            {!savedMode && (
              <button type="button" className="btn btn-sm btn-outline" onClick={share}>
                <Share2 aria-hidden="true" size={15} /> {t.share}
              </button>
            )}
          </div>
        </div>

        {weekMode ? (
          <div className="mt-2">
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
          </div>
        ) : savedMode ? (
          savedView
        ) : (
          listView
        )}
      </div>

      {/* Desktop only: the Chamber rail, which the details panel replaces while it is open. */}
      {rail && <div className={selected ? 'hidden' : 'explorer-right hidden lg:block'}>{rail}</div>}

      {/* Screen readers hear "Saved …" / "Removed …" when a heart is pressed. */}
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {tabBar}
    </section>
    </LangProvider>
  );
}

/** Phones and tablets: event details in a panel that slides up over the list. */
function DetailSheet({ eventId, onClose, children }: { eventId: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    document.getElementById('event-detail-title')?.focus();
  }, [eventId]);
  return (
    <dialog
      ref={ref}
      aria-labelledby="event-detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="sheet mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-xl overscroll-contain rounded-t-2xl bg-card p-0 pb-[env(safe-area-inset-bottom)] text-ink backdrop:bg-black/45 lg:hidden"
    >
      {children}
    </dialog>
  );
}

function SearchTip({ lang }: { lang: Lang }) {
  const [before, after] = UI[lang].explorer.tip;
  return (
    <>
      {before}
      <kbd className="rounded border border-line-strong bg-card px-1 font-mono">/</kbd>
      {after}
    </>
  );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1 text-xs font-semibold tracking-wider text-ink-soft uppercase">{label}</p>
      <div className="scroll-row">{children}</div>
    </div>
  );
}
