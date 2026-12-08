/**
 * The normalized event schema shared by the ingestion scripts, the site, and
 * the feed generators. `data/events.json` is an `EventsFile`.
 */

export const TIMEZONE = 'America/New_York' as const;

export const TOWNS = ['Wheaton', 'Kensington', 'Silver Spring', 'Glenmont', 'Aspen Hill'] as const;
export type KnownTown = (typeof TOWNS)[number];
/** A known town, or 'Nearby' for anything else in the area. */
export type Town = KnownTown | 'Nearby';

export const CATEGORIES = [
  'Networking/Business',
  'Free',
  'Family & Kids',
  'Outdoors/Parks',
  'Arts & Culture',
  'Civic',
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface GrepEvent {
  /** Deterministic hash of source + title + start date. */
  id: string;
  title: string;
  /** Plain text, no HTML. */
  description: string;
  /**
   * ISO 8601 with offset, e.g. 2026-12-07T13:30:00-05:00.
   * For all-day events this is local midnight of the first day.
   */
  start_date: string;
  /**
   * ISO 8601 with offset, or null when the source gives no end.
   * For all-day events this is local midnight of the LAST day (inclusive).
   */
  end_date: string | null;
  all_day: boolean;
  /**
   * Multi-day all-day events only: the hours it is open each day, as local
   * "HH:MM" clock times, when the source gives them ("8am - 4pm" every day of
   * a course; "from 5 PM" for a light show). end is null when only the
   * opening time is known. Absent when unknown.
   */
  daily_hours?: { start: string; end: string | null };
  /** Multi-day all-day events only: days in the range (YYYY-MM-DD) when it is closed. */
  closed_dates?: string[];
  timezone: typeof TIMEZONE;
  venue_name: string | null;
  address: string | null;
  town: Town;
  /** Stable id of the adapter that produced this event, e.g. "wk-chamber". */
  source_id: string;
  source_name: string;
  /** Link to the original event page. */
  source_url: string;
  is_chamber_event: boolean;
  categories: Category[];
  is_free: boolean;
  image_url: string | null;
  /** ISO timestamp of the last sync that saw this event. */
  last_seen_at: string;
}

export interface EventsFile {
  generated_at: string;
  events: GrepEvent[];
}

export interface SourceStatus {
  id: string;
  name: string;
  homepage: string;
  is_chamber: boolean;
  enabled: boolean;
  /** Did the most recent run succeed? */
  ok: boolean;
  /** Events this source currently contributes to events.json. */
  event_count: number;
  error: string | null;
  last_attempt_at: string | null;
  last_success_at: string | null;
  duration_ms: number | null;
}

export interface SyncStatus {
  last_synced_at: string | null;
  total_events: number;
  sources: SourceStatus[];
}
