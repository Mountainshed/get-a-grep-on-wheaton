/**
 * Saved events: a list of event ids kept in this browser's localStorage.
 * Nothing leaves the device; there are no accounts.
 */
import type { ClientEvent } from './data';
import { TIMEZONE } from './event';
import { buildCalendar } from './ics';

export const SAVED_KEY = 'saved-events';
const MAX_SAVED = 500;
const EVENT_ID = /^[a-z0-9_-]{1,80}$/i;

/** Read the stored value defensively: anything malformed becomes an empty list. */
export function parseSaved(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const ids = value.filter((v): v is string => typeof v === 'string' && EVENT_ID.test(v));
    return [...new Set(ids)].slice(-MAX_SAVED);
  } catch {
    return [];
  }
}

export function loadSaved(): string[] {
  try {
    return parseSaved(localStorage.getItem(SAVED_KEY));
  } catch {
    return []; // storage blocked (private mode, settings)
  }
}

export function storeSaved(ids: string[]): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(ids.slice(-MAX_SAVED)));
  } catch {
    // Storage full or blocked: the list still works until the page closes.
  }
}

export function toggleSaved(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/** One .ics file holding every saved event, for "Add all to calendar". */
export function savedCalendar(
  events: ClientEvent[],
  siteUrl: string,
  now = new Date(),
  calendarName = 'My saved Wheaton-area events',
): string {
  const stamp = now.toISOString();
  return buildCalendar(
    events.map((e) => ({ ...e, timezone: TIMEZONE, last_seen_at: stamp })),
    { siteUrl, calendarName },
  );
}
