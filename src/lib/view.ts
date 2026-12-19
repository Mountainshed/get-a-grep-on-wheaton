/**
 * View state that rides along with the filters in the URL:
 *
 *   ?view=week            the week view instead of the list
 *   ?view=saved           the visitor's saved events (stored on their device)
 *   &event=<id>           an event open in the details panel
 *   &day=2026-12-09       the day picked in the week view
 */
import type { SearchableEvent } from './filters';
import { addDays, endKey, startKey } from './time';

export type ViewMode = 'list' | 'week' | 'saved';

export interface ViewState {
  view: ViewMode;
  event: string | null;
  day: string | null;
}

export const DEFAULT_VIEW: ViewState = { view: 'list', event: null, day: null };

const EVENT_ID = /^[a-z0-9_-]{1,80}$/i;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function parseView(search: string | URLSearchParams): ViewState {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const event = params.get('event');
  const day = params.get('day');
  return {
    view: params.get('view') === 'week' ? 'week' : params.get('view') === 'saved' ? 'saved' : 'list',
    event: event && EVENT_ID.test(event) ? event : null,
    day: day && DAY_KEY.test(day) ? day : null,
  };
}

/** Append the view state to a filter query string from serializeFilters. */
export function withView(filterQuery: string, state: ViewState): string {
  const params = new URLSearchParams(filterQuery);
  if (state.view === 'week') {
    params.set('view', 'week');
    if (state.day) params.set('day', state.day);
  }
  if (state.view === 'saved') params.set('view', 'saved');
  if (state.event) params.set('event', state.event);
  const qs = params.toString().replace(/%2C/g, ',');
  return qs ? `?${qs}` : '';
}

/**
 * The view as it goes into a link. A week-view day that is today or already
 * past is left out: with no day the week view shows this week, which stays
 * right whenever the link is opened. Future days are kept.
 */
export function shareableView(state: ViewState, todayKey: string): ViewState {
  return state.day && state.day <= todayKey ? { ...state, day: null } : state;
}

/** The seven date keys of a week view that starts on `first`. */
export function weekDays(first: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}

type DatedEvent = Pick<SearchableEvent, 'start_date' | 'end_date' | 'all_day' | 'closed_dates'>;

/**
 * Events on one day: those that start that day, and longer ones that began
 * earlier and are still running (exhibits, light shows, skating seasons).
 * A run's closed days (Garden of Lights on December 24) are left out.
 */
export function eventsOnDay<T extends DatedEvent>(events: T[], day: string): { starting: T[]; running: T[] } {
  const starting: T[] = [];
  const running: T[] = [];
  for (const e of events) {
    const start = startKey(e);
    if (start === day) starting.push(e);
    else if (start < day && endKey(e) >= day && !(e.closed_dates ?? []).includes(day)) running.push(e);
  }
  // Timed events first, then all-day ones and runs of days.
  return { starting: [...starting.filter((e) => !e.all_day), ...starting.filter((e) => e.all_day)], running };
}

/** How many events start on each of the given days. */
export function startCounts<T extends DatedEvent>(events: T[], days: string[]): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(days.map((d) => [d, 0]));
  for (const e of events) {
    const key = startKey(e);
    if (key in counts) counts[key] += 1;
  }
  return counts;
}
