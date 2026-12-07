import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ClientEvent } from '../lib/data';
import { CATEGORIES, type Category, type Town } from '../lib/event';
import {
  DEFAULT_FILTERS,
  TIMEFRAMES,
  TIMEFRAME_LABELS,
  TOWN_OPTIONS,
  filterEvents,
  isDefault,
  parseFilters,
  serializeFilters,
  tokenize,
  type FilterState,
} from '../lib/filters';
import { addDays, easternDateKey, formatDayLong, startKey } from '../lib/time';
import EventCard from './EventCard';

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

function groupByDay(events: ClientEvent[], todayKey: string): Group[] {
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
      const prefix = key === todayKey ? 'Today · ' : key === addDays(todayKey, 1) ? 'Tomorrow · ' : '';
      group = { key, label: `${prefix}${formatDayLong(key)}`, ongoing: false, events: [] };
      groups.set(key, group);
    }
    group.events.push(event);
  }
  const result = [...groups.values()];
  if (ongoing.length) {
    result.push({ key: 'ongoing', label: 'Ongoing: started earlier, still running', ongoing: true, events: ongoing });
  }
  return result;
}

export default function EventExplorer({ initialEvents, total, dataUrl, sources, renderedAt }: Props) {
  const [events, setEvents] = useState<ClientEvent[]>(initialEvents);
  const [loaded, setLoaded] = useState(initialEvents.length >= total);
  const [loadError, setLoadError] = useState(false);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [now, setNow] = useState(() => new Date(renderedAt));
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [shareMessage, setShareMessage] = useState('');
  const urlReady = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // After hydration: read filters from the URL, use the real clock, load all events.
  useEffect(() => {
    setFilters(parseFilters(window.location.search));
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

  // Keep the URL in step with the filters so any view can be shared.
  useEffect(() => {
    if (!urlReady.current) return;
    const qs = serializeFilters(filters);
    const url = `${window.location.pathname}${qs}${window.location.hash}`;
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(null, '', url);
    }
    setVisible(PAGE_SIZE);
  }, [filters]);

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
  const todayKey = easternDateKey(now);
  const groups = useMemo(() => groupByDay(results.slice(0, visible), todayKey), [results, visible, todayKey]);
  const terms = useMemo(() => tokenize(filters.q).include, [filters.q]);

  // Facet counts: how many results each option would give, holding the other filters fixed.
  const counts = useMemo(() => {
    const count = (patch: Partial<FilterState>) => filterEvents(events, { ...filters, ...patch }, now).length;
    return {
      chamber: count({ chamber: true }),
      towns: Object.fromEntries(TOWN_OPTIONS.map((t) => [t, count({ towns: [t] })])) as Record<Town, number>,
      categories: Object.fromEntries(
        CATEGORIES.map((c) => [c, count({ categories: toggle(filters.categories.filter((x) => x !== c), c) })]),
      ) as Record<Category, number>,
      sources: Object.fromEntries(sources.map((s) => [s.id, count({ sources: [s.id] })])) as Record<string, number>,
    };
  }, [events, filters, now, sources]);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Wheaton-area events', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareMessage('Link copied');
    } catch {
      setShareMessage('Copy the address bar to share');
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

  return (
    <section id="events" aria-labelledby="events-heading" className="scroll-mt-4">
      <h2 id="events-heading" className="sr-only">
        Events
      </h2>

      {/* GREP bar */}
      <form role="search" className="relative" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="grep" className="mb-1.5 block text-sm font-bold">
          Search events <span className="font-normal text-ink-soft">(titles, places, organizers, descriptions)</span>
        </label>
        <div className="flex items-stretch overflow-hidden rounded-lg border-2 border-ink bg-card focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-civic">
          <span aria-hidden="true" className="flex items-center bg-tile px-3 font-mono text-sm font-bold text-mark select-none">
            grep&nbsp;-i
          </span>
          <input
            ref={searchRef}
            id="grep"
            type="search"
            inputMode="search"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder='jazz, storytime, "town plaza", -virtual'
            value={filters.q}
            onChange={(e) => update({ q: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && filters.q) {
                e.preventDefault();
                update({ q: '' });
              }
            }}
            className="min-w-0 flex-1 bg-transparent px-3 py-3 font-mono text-base text-ink outline-none placeholder:text-ink-soft/70"
          />
          {filters.q && (
            <button type="button" onClick={() => update({ q: '' })} className="px-3 text-sm font-bold text-ink-soft hover:text-ink">
              Clear<span className="sr-only"> search</span>
            </button>
          )}
        </div>
        <p className="mt-1.5 text-xs text-ink-soft">
          Every word must match. Use quotes for a phrase and a minus sign to exclude a word. Press{' '}
          <kbd className="rounded border border-line-strong bg-card px-1 font-mono">/</kbd> to search from anywhere.
        </p>
      </form>

      {/* Filters */}
      <div className="mt-4 space-y-3" aria-label="Filters" role="group">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={filters.chamber}
            onClick={() => update({ chamber: !filters.chamber })}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border-2 px-4 text-sm font-extrabold ${
              filters.chamber
                ? 'border-chamber-strong bg-chamber-strong text-[#111418]'
                : 'border-chamber-strong bg-chamber-bg text-chamber hover:bg-chamber-hover'
            }`}
          >
            <span aria-hidden="true">★</span> Chamber of Commerce events
            <span className="chip-count">{counts.chamber}</span>
          </button>
          {!isDefault(filters) && (
            <button type="button" className="text-sm font-bold text-civic underline underline-offset-2" onClick={() => setFilters(DEFAULT_FILTERS)}>
              Clear all filters
            </button>
          )}
        </div>

        <FilterRow label="When">
          {TIMEFRAMES.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={filters.when === t} onClick={() => update({ when: t })}>
              {TIMEFRAME_LABELS[t]}
            </button>
          ))}
        </FilterRow>

        <FilterRow label="Town">
          {TOWN_OPTIONS.filter((t) => !hiddenTowns.includes(t)).map((t) => (
            <button
              key={t}
              type="button"
              className="chip"
              aria-pressed={filters.towns.includes(t)}
              onClick={() => update({ towns: toggle(filters.towns, t) })}
            >
              {t} <span className="chip-count">{counts.towns[t]}</span>
            </button>
          ))}
        </FilterRow>

        <FilterRow label="Category">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className="chip"
              aria-pressed={filters.categories.includes(c)}
              onClick={() => update({ categories: toggle(filters.categories, c) })}
            >
              {c} <span className="chip-count">{counts.categories[c]}</span>
            </button>
          ))}
        </FilterRow>

        <FilterRow label="Source">
          {sources.map((s) => (
            <button
              key={s.id}
              type="button"
              className="chip"
              aria-pressed={filters.sources.includes(s.id)}
              onClick={() => update({ sources: toggle(filters.sources, s.id) })}
            >
              {s.isChamber ? '★ ' : ''}
              {s.name} <span className="chip-count">{counts.sources[s.id]}</span>
            </button>
          ))}
        </FilterRow>
      </div>

      {/* Result summary */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
        <p aria-live="polite" className="font-mono text-sm">
          <strong className="text-base">{results.length}</strong> {results.length === 1 ? 'event' : 'events'}
          {!loaded && !loadError && <span className="text-ink-soft"> · loading all events…</span>}
          {loadError && <span className="text-warn"> · showing the first {events.length} only (offline?)</span>}
        </p>
        <div className="flex items-center gap-2">
          {shareMessage && (
            <span role="status" className="text-sm font-semibold text-ok">
              {shareMessage}
            </span>
          )}
          <button type="button" className="btn btn-outline" onClick={share}>
            Share this view
          </button>
        </div>
      </div>

      {/* Results */}
      {results.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-line-strong bg-card p-6 text-center">
          <p className="font-bold">No events match.</p>
          <p className="mt-1 text-ink-soft">Try removing a filter or searching for something broader.</p>
          {!isDefault(filters) && (
            <button type="button" className="btn btn-primary mt-4" onClick={() => setFilters(DEFAULT_FILTERS)}>
              Clear all filters
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-8">
          {groups.map((group) => (
            <section key={group.key} aria-labelledby={`day-${group.key}`}>
              <h3
                id={`day-${group.key}`}
                className="sticky top-0 z-10 -mx-1 mb-3 bg-paper/95 px-1 py-2 text-base font-extrabold tracking-tight backdrop-blur"
              >
                {group.label}
              </h3>
              <div className="space-y-3">
                {group.events.map((event) => (
                  <EventCard key={event.id} event={event} terms={terms} ongoing={group.ongoing} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {results.length > visible && (
        <div className="mt-6 text-center">
          <button type="button" className="btn btn-outline" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
            Show {Math.min(PAGE_SIZE, results.length - visible)} more ({results.length - visible} left)
          </button>
        </div>
      )}
    </section>
  );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="md:flex md:items-baseline md:gap-3">
      <p className="mb-1 text-xs font-extrabold tracking-wider text-ink-soft uppercase md:mb-0 md:w-20 md:shrink-0">{label}</p>
      <div className="scroll-row">{children}</div>
    </div>
  );
}
