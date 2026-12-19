/**
 * The three highlight cards above the list: the Chamber's next event, the
 * best-known run still going (a light show, a skating season), and one event
 * coming up today. Picked by rule, so they stay current without anyone
 * choosing them.
 */
import type { GrepEvent, Town } from './event';
import { easternClock, easternDateKey, endKey, endsAtMs, isMultiDay, isOpenOn, startKey } from './time';

type HighlightEvent = Pick<
  GrepEvent,
  | 'id'
  | 'title'
  | 'start_date'
  | 'end_date'
  | 'all_day'
  | 'daily_hours'
  | 'closed_dates'
  | 'town'
  | 'venue_name'
  | 'is_free'
  | 'is_chamber_event'
>;

export interface Highlights<T> {
  chamber: T | null;
  ongoing: T | null;
  featured: T | null;
}

/** When the featured event starts, for its label. */
export type FeaturedTime = 'morning' | 'afternoon' | 'tonight' | 'later';

/** The kind of event anyone might drop in on, ahead of a weekly class or meeting. */
const CROWD_DRAW = /\b(markets?|marketplace|festival|fest|fair|concert|parade|celebration|open house|live music|show)\b/i;

const TOWN_WEIGHT: Partial<Record<Town, number>> = { Wheaton: 3, Kensington: 2, Glenmont: 2 };

/** Highest score first; earlier in the list wins a tie. */
function best<T>(events: T[], score: (event: T) => number): T | null {
  let top: T | null = null;
  let topScore = -Infinity;
  for (const event of events) {
    const s = score(event);
    if (s > topScore) [top, topScore] = [event, s];
  }
  return top;
}

export function pickHighlights<T extends HighlightEvent>(events: T[], now: Date): Highlights<T> {
  const today = easternDateKey(now);
  const upcoming = events
    .filter((e) => endsAtMs(e) >= now.getTime())
    .sort((a, b) => Date.parse(a.start_date) - Date.parse(b.start_date));
  const others = upcoming.filter((e) => !e.is_chamber_event);

  const runs = others.filter((e) => isMultiDay(e) && isOpenOn(e, today));
  const ongoing = best(runs, (e) => (TOWN_WEIGHT[e.town] ?? 0) + (e.daily_hours ? 2 : 0) + (e.venue_name ? 1 : 0));

  // One event from the next day that still has any to come.
  const timed = others.filter((e) => !e.all_day && startKey(e) >= today);
  const notStarted = timed.filter((e) => Date.parse(e.start_date) > now.getTime());
  const pool = notStarted.length ? notStarted : timed;
  const day = pool.length ? startKey(pool[0]) : null;
  const featured = best(
    pool.filter((e) => startKey(e) === day),
    (e) =>
      (CROWD_DRAW.test(e.title) ? 4 : 0) + (TOWN_WEIGHT[e.town] ?? 0) + (e.is_free ? 1 : 0) + (e.venue_name ? 1 : 0),
  );

  return { chamber: upcoming.find((e) => e.is_chamber_event) ?? null, ongoing, featured };
}

export function featuredTime(event: Pick<GrepEvent, 'start_date'>, now: Date): FeaturedTime {
  if (startKey(event) !== easternDateKey(now)) return 'later';
  const clock = easternClock(new Date(event.start_date));
  return clock < '12:00' ? 'morning' : clock < '17:00' ? 'afternoon' : 'tonight';
}

export interface DayGroup<T> {
  key: string;
  events: T[];
}

/**
 * The list, in reading order: one group per day with timed events first and
 * all-day ones after them, and separately the runs of days already open
 * (exhibits, seasons), so they never push today's timed events down.
 */
export function groupEvents<T extends Pick<GrepEvent, 'start_date' | 'end_date' | 'all_day'>>(
  events: T[],
  todayKey: string,
): { days: DayGroup<T>[]; ongoing: T[] } {
  const ongoing: T[] = [];
  const byDay = new Map<string, T[]>();
  for (const event of events) {
    const key = startKey(event);
    if (key < todayKey || (key === todayKey && endKey(event) > todayKey && event.all_day)) ongoing.push(event);
    else byDay.set(key, [...(byDay.get(key) ?? []), event]);
  }
  const days = [...byDay].map(([key, list]) => ({
    key,
    events: [...list.filter((e) => !e.all_day), ...list.filter((e) => e.all_day)],
  }));
  return { days, ongoing };
}
