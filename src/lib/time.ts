/**
 * Date helpers for the browser and the build, with no dependencies.
 *
 * Event timestamps are stored as Eastern-time ISO strings
 * ("2026-12-07T13:30:00-05:00"), so an event's local date and clock time can
 * be read straight from the string. Only "now" needs converting.
 */
import { TIMEZONE, type GrepEvent } from './event';

const nowPartsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Today's date in Eastern time as YYYY-MM-DD. */
export function easternDateKey(date: Date = new Date()): string {
  const parts = Object.fromEntries(nowPartsFormat.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Add days to a YYYY-MM-DD key. */
export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function startKey(event: Pick<GrepEvent, 'start_date'>): string {
  return event.start_date.slice(0, 10);
}

/** The last local date the event is happening on. */
export function endKey(event: Pick<GrepEvent, 'start_date' | 'end_date' | 'all_day'>): string {
  if (!event.end_date) return startKey(event);
  let key = event.end_date.slice(0, 10);
  // An event ending exactly at midnight ("10pm - 12am") doesn't occupy the next day.
  if (!event.all_day && event.end_date.slice(11, 16) === '00:00') key = addDays(key, -1);
  return key < startKey(event) ? startKey(event) : key;
}

/** Epoch ms after which the event is over. Events without an end last two hours. */
export function endsAtMs(event: Pick<GrepEvent, 'start_date' | 'end_date' | 'all_day'>): number {
  if (event.all_day) {
    return Date.parse(`${addDays(endKey(event), 1)}T00:00:00${event.start_date.slice(19)}`);
  }
  if (event.end_date) return Date.parse(event.end_date);
  return Date.parse(event.start_date) + 2 * 60 * 60 * 1000;
}

const dayLabelFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});
const longDayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

function keyToUtcDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** "Sat, Dec 12" */
export function formatDayShort(key: string): string {
  return dayLabelFormat.format(keyToUtcDate(key));
}

/** "Saturday, December 12" */
export function formatDayLong(key: string): string {
  return longDayFormat.format(keyToUtcDate(key));
}

/** Parts for a calendar-style date tile. */
export function dateTile(key: string): { month: string; day: string; weekday: string } {
  const date = keyToUtcDate(key);
  return {
    month: date.toLocaleString('en-US', { timeZone: 'UTC', month: 'short' }).toUpperCase(),
    day: String(date.getUTCDate()),
    weekday: date.toLocaleString('en-US', { timeZone: 'UTC', weekday: 'short' }).toUpperCase(),
  };
}

/** "1:30 PM" from an ISO string's local clock time. */
export function formatClock(iso: string, withMeridiem = true): string {
  const hour = Number(iso.slice(11, 13));
  const minute = iso.slice(14, 16);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const clock = minute === '00' ? `${h12}` : `${h12}:${minute}`;
  return withMeridiem ? `${clock} ${hour < 12 ? 'AM' : 'PM'}` : clock;
}

/**
 * Human time for a card: "1:30 – 2 PM", "10 PM – 12 AM", "All day",
 * "Through Dec 25", or "6 PM".
 */
export function formatWhen(event: Pick<GrepEvent, 'start_date' | 'end_date' | 'all_day'>): string {
  const multiDay = endKey(event) !== startKey(event);
  if (event.all_day) {
    return multiDay ? `${formatDayShort(startKey(event))} – ${formatDayShort(endKey(event))}` : 'All day';
  }
  const start = formatClock(event.start_date);
  if (!event.end_date) return start;
  if (multiDay) return `${start} – ${formatDayShort(endKey(event))}, ${formatClock(event.end_date)}`;
  const sameMeridiem = Number(event.start_date.slice(11, 13)) < 12 === Number(event.end_date.slice(11, 13)) < 12;
  return sameMeridiem
    ? `${formatClock(event.start_date, false)} – ${formatClock(event.end_date)}`
    : `${start} – ${formatClock(event.end_date)}`;
}

/** "Dec 7, 2026 at 4:02 PM" for an ISO timestamp (any offset). */
export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'never';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
    .format(new Date(iso))
    .replace(/,(?= \d+:)/, ' at');
}
