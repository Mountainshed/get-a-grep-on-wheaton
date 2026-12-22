/**
 * The list as nested threads: days, then parts of a busy day, then events.
 */
import type { GrepEvent } from './event';

export type PartKey = 'morning' | 'afternoon' | 'evening' | 'allDay';

export interface DayPart<T> {
  /** Null when the day is too small to split: its events sit directly under it. */
  key: PartKey | null;
  events: T[];
}

/** Days with fewer events than this aren't split into parts. */
const SPLIT_FROM = 5;

function partOf(event: Pick<GrepEvent, 'start_date' | 'all_day'>): PartKey {
  if (event.all_day) return 'allDay';
  const clock = event.start_date.slice(11, 16);
  return clock < '12:00' ? 'morning' : clock < '17:00' ? 'afternoon' : 'evening';
}

/** Splits one day into morning, afternoon, evening and all day, leaving out empty parts. */
export function dayParts<T extends Pick<GrepEvent, 'start_date' | 'all_day'>>(events: T[]): DayPart<T>[] {
  const order: PartKey[] = ['morning', 'afternoon', 'evening', 'allDay'];
  const parts = order
    .map((key) => ({ key, events: events.filter((e) => partOf(e) === key) }))
    .filter((p) => p.events.length > 0);
  if (events.length < SPLIT_FROM || parts.length < 2) return [{ key: null, events }];
  return parts;
}

/**
 * Which days start open: from the first day on, until `enough` events are
 * showing. The first day always is; the rest start folded, as an overview.
 */
export function initiallyOpen(days: Array<{ key: string; events: unknown[] }>, enough: number): Set<string> {
  const open = new Set<string>();
  let showing = 0;
  for (const day of days) {
    if (open.size > 0 && showing >= enough) break;
    open.add(day.key);
    showing += day.events.length;
  }
  return open;
}
