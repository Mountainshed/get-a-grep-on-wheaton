/**
 * Search and filter logic for the event feed, plus the mapping between the
 * filter state and shareable URL query parameters.
 *
 *   ?q=jazz -virtual&chamber=1&town=wheaton,kensington&cat=free,family&src=mcpl&when=weekend
 */
import { CATEGORIES, type Category, type GrepEvent, type Town } from './event';
import { addDays, easternDateKey, endKey, endsAtMs, startKey, weekdayOf } from './time';

export const TIMEFRAMES = ['all', 'now', 'today', 'tonight', 'weekend', '30d'] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

export const TIMEFRAME_LABELS: Record<Timeframe, string> = {
  all: 'Anytime',
  now: 'Happening now',
  today: 'Today',
  tonight: 'Tonight',
  weekend: 'This weekend',
  '30d': 'Next 30 days',
};

export const TOWN_OPTIONS: Town[] = ['Wheaton', 'Kensington', 'Silver Spring', 'Glenmont', 'Aspen Hill', 'Nearby'];

const CATEGORY_SLUGS: Record<Category, string> = {
  'Networking/Business': 'business',
  Free: 'free',
  'Family & Kids': 'family',
  'Outdoors/Parks': 'outdoors',
  'Arts & Culture': 'arts',
  Civic: 'civic',
};

export function townSlug(town: Town): string {
  return town.toLowerCase().replace(/\s+/g, '-');
}

export interface FilterState {
  q: string;
  chamber: boolean;
  towns: Town[];
  categories: Category[];
  sources: string[];
  when: Timeframe;
}

export const DEFAULT_FILTERS: FilterState = {
  q: '',
  chamber: false,
  towns: [],
  categories: [],
  sources: [],
  when: 'all',
};

function listParam(params: URLSearchParams, key: string): string[] {
  return (params.get(key) ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function parseFilters(search: string | URLSearchParams): FilterState {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const townSlugs = new Set(listParam(params, 'town'));
  const catSlugs = new Set(listParam(params, 'cat'));
  const when = params.get('when') as Timeframe | null;
  return {
    q: (params.get('q') ?? '').slice(0, 200),
    chamber: params.get('chamber') === '1',
    towns: TOWN_OPTIONS.filter((t) => townSlugs.has(townSlug(t))),
    categories: CATEGORIES.filter((c) => catSlugs.has(CATEGORY_SLUGS[c])),
    sources: listParam(params, 'src'),
    when: when && TIMEFRAMES.includes(when) ? when : 'all',
  };
}

/** Query string for a filter state ("" when everything is at its default). */
export function serializeFilters(state: FilterState): string {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.chamber) params.set('chamber', '1');
  if (state.towns.length) params.set('town', state.towns.map(townSlug).join(','));
  if (state.categories.length) params.set('cat', state.categories.map((c) => CATEGORY_SLUGS[c]).join(','));
  if (state.sources.length) params.set('src', state.sources.join(','));
  if (state.when !== 'all') params.set('when', state.when);
  const qs = params.toString().replace(/%2C/g, ',');
  return qs ? `?${qs}` : '';
}

export function isDefault(state: FilterState): boolean {
  return serializeFilters(state) === '';
}

/** Lowercase, accent-free text for matching. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export interface QueryTokens {
  include: string[];
  exclude: string[];
}

/**
 * Split a search into terms. Supports "quoted phrases" and -exclusions
 * (like grep -v): `jazz -virtual "town plaza"`.
 */
export function tokenize(q: string): QueryTokens {
  const include: string[] = [];
  const exclude: string[] = [];
  for (const match of q.matchAll(/(-?)"([^"]+)"|(-?)(\S+)/g)) {
    const negative = (match[1] ?? match[3]) === '-';
    const term = fold((match[2] ?? match[4] ?? '').trim());
    if (!term || term === '-') continue;
    (negative ? exclude : include).push(term);
  }
  return { include, exclude };
}

const haystacks = new WeakMap<object, string>();

export function haystackOf(event: SearchableEvent): string {
  let text = haystacks.get(event);
  if (text === undefined) {
    text = fold(
      [
        event.title,
        event.description,
        event.venue_name,
        event.address,
        event.source_name,
        event.town,
        event.categories.join(' '),
        event.is_chamber_event ? 'chamber of commerce' : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
    haystacks.set(event, text);
  }
  return text;
}

export type SearchableEvent = Pick<
  GrepEvent,
  | 'title'
  | 'description'
  | 'venue_name'
  | 'address'
  | 'source_name'
  | 'source_id'
  | 'town'
  | 'categories'
  | 'is_chamber_event'
  | 'start_date'
  | 'end_date'
  | 'all_day'
>;

export function matchesQuery(event: SearchableEvent, tokens: QueryTokens): boolean {
  if (!tokens.include.length && !tokens.exclude.length) return true;
  const text = haystackOf(event);
  return tokens.include.every((t) => text.includes(t)) && !tokens.exclude.some((t) => text.includes(t));
}

/** Inclusive YYYY-MM-DD range for a timeframe, or null for "anytime". */
export function timeframeRange(when: Timeframe, todayKey: string): { from: string; to: string } | null {
  switch (when) {
    case 'today':
      return { from: todayKey, to: todayKey };
    case 'weekend': {
      const dow = weekdayOf(todayKey);
      if (dow === 0) return { from: todayKey, to: todayKey };
      const saturday = addDays(todayKey, 6 - dow);
      return { from: saturday, to: addDays(saturday, 1) };
    }
    case '30d':
      return { from: todayKey, to: addDays(todayKey, 30) };
    default:
      return null;
  }
}

/**
 * "Tonight": timed events today that start at 5 PM or later, or that are
 * still going at 6 PM. All-day listings (exhibits, seasons) have no hours,
 * so they are left out rather than guessed at.
 */
export function isTonight(event: Pick<GrepEvent, 'start_date' | 'end_date' | 'all_day'>, todayKey: string): boolean {
  if (event.all_day) return false;
  const start = startKey(event);
  if (start > todayKey) return false;
  if (start === todayKey && event.start_date.slice(11, 16) >= '17:00') return true;
  if (!event.end_date) return false;
  const endDay = event.end_date.slice(0, 10);
  return endDay > todayKey || (endDay === todayKey && event.end_date.slice(11, 16) > '18:00');
}

export function filterEvents<T extends SearchableEvent>(events: T[], state: FilterState, now: Date = new Date()): T[] {
  const nowMs = now.getTime();
  const todayKey = easternDateKey(now);
  const range = timeframeRange(state.when, todayKey);
  const tokens = tokenize(state.q);
  const towns = new Set(state.towns);
  const sources = new Set(state.sources);
  return events.filter((e) => {
    if (endsAtMs(e) < nowMs) return false;
    if (state.chamber && !e.is_chamber_event) return false;
    if (towns.size && !towns.has(e.town)) return false;
    if (state.categories.length && !state.categories.every((c) => e.categories.includes(c))) return false;
    if (sources.size && !sources.has(e.source_id)) return false;
    if (range && (startKey(e) > range.to || endKey(e) < range.from)) return false;
    // "Happening now": already started (events that have ended are dropped above).
    if (state.when === 'now' && Date.parse(e.start_date) > nowMs) return false;
    if (state.when === 'tonight' && !isTonight(e, todayKey)) return false;
    return matchesQuery(e, tokens);
  });
}

/** Split text into plain and highlighted runs for the search terms. */
export function highlight(text: string, terms: string[]): Array<{ text: string; match: boolean }> {
  const usable = terms.filter((t) => t.length >= 2);
  if (!usable.length) return [{ text, match: false }];
  const folded = fold(text);
  // fold() keeps string length for Latin text, so indexes line up.
  if (folded.length !== text.length) return [{ text, match: false }];
  const marks = new Array<boolean>(text.length).fill(false);
  for (const term of usable) {
    let i = folded.indexOf(term);
    while (i !== -1) {
      marks.fill(true, i, i + term.length);
      i = folded.indexOf(term, i + term.length);
    }
  }
  const runs: Array<{ text: string; match: boolean }> = [];
  for (let i = 0; i < text.length; i++) {
    const last = runs.at(-1);
    if (last && last.match === marks[i]) last.text += text[i];
    else runs.push({ text: text[i], match: marks[i] });
  }
  return runs;
}

/** One-tap presets shown above the results. */
export interface QuickPick {
  id: string;
  label: string;
  patch: Pick<Partial<FilterState>, 'when' | 'categories'>;
}

export const QUICK_PICKS: QuickPick[] = [
  { id: 'now', label: 'Happening now', patch: { when: 'now' } },
  { id: 'tonight', label: 'Tonight', patch: { when: 'tonight' } },
  { id: 'weekend', label: 'This weekend', patch: { when: 'weekend' } },
  { id: 'kids', label: 'Free for kids', patch: { categories: ['Free', 'Family & Kids'] } },
  { id: 'outdoors', label: 'Outdoors', patch: { categories: ['Outdoors/Parks'] } },
];

export function isPickActive(state: FilterState, pick: QuickPick): boolean {
  if (pick.patch.when && state.when !== pick.patch.when) return false;
  return (pick.patch.categories ?? []).every((c) => state.categories.includes(c));
}

/** Apply a quick pick, or undo it if it is already on. Other filters stay as they are. */
export function togglePick(state: FilterState, pick: QuickPick): FilterState {
  if (isPickActive(state, pick)) {
    const drop = new Set(pick.patch.categories ?? []);
    return {
      ...state,
      when: pick.patch.when ? 'all' : state.when,
      categories: state.categories.filter((c) => !drop.has(c)),
    };
  }
  return { ...state, ...pick.patch };
}
