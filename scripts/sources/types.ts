import type { DateTime } from 'luxon';
import type { Category, Town } from '../../src/lib/event.ts';
import type { ClockTime } from '../lib/dates.ts';
import type { HttpClient } from '../lib/http.ts';

/**
 * What a source adapter produces. The pipeline turns these into GrepEvents:
 * it strips HTML, works out the town and categories, and assigns ids.
 */
export interface RawEvent {
  title: string;
  /** May contain HTML. */
  description?: string | null;
  /** Eastern time. For all-day events, local midnight of the first day. */
  start: DateTime;
  /** For all-day events, local midnight of the LAST day (inclusive). */
  end?: DateTime | null;
  allDay?: boolean;
  /** Multi-day all-day events: the hours it is open each day, when known. */
  dailyHours?: { start: ClockTime; end: ClockTime | null } | null;
  /** Multi-day all-day events: days (YYYY-MM-DD) in the range when it is closed. */
  closedDates?: string[];
  venueName?: string | null;
  address?: string | null;
  /** Set only when the source states the town outright. */
  town?: Town | null;
  /** Link to the original event page. */
  url: string;
  /** The source's own labels: categories, tags, age groups. */
  categoryHints?: string[];
  /** true/false when the source says; null or undefined when unknown. */
  isFree?: boolean | null;
  imageUrl?: string | null;
}

export interface SourceContext {
  /** Current time in America/New_York. */
  now: DateTime;
  /** Events starting after this are ignored. */
  horizon: DateTime;
  http: HttpClient;
  log: (message: string) => void;
}

export interface SourceAdapter {
  /** Stable, URL-safe id. Changing it changes every event id from this source. */
  id: string;
  /** Shown on event cards as the source attribution. */
  name: string;
  /** The page a resident would visit to see this calendar. */
  homepage: string;
  isChamber?: boolean;
  /** Set to false to skip this source without deleting it. */
  enabled?: boolean;
  /** Town to use when an event's venue and address don't say. */
  defaultTown?: Town;
  /** Categories every event from this source gets. */
  defaultCategories?: Category[];
  /**
   * When two sources list the same event (same title and start time), the
   * higher priority copy is kept.
   */
  priority: number;
  /** Override the default look-ahead window (days) for this source. */
  horizonDays?: number;
  /** Give up on this source after this long. Defaults to 3 minutes. */
  timeoutMs?: number;
  fetchEvents(ctx: SourceContext): Promise<RawEvent[]>;
}
