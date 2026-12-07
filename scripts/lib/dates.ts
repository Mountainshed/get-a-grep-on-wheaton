import { DateTime } from 'luxon';
import { TIMEZONE } from '../../src/lib/event.ts';

export const ZONE = TIMEZONE;

export interface ClockTime {
  hour: number;
  minute: number;
}

export function nowInZone(): DateTime {
  return DateTime.now().setZone(ZONE);
}

/** ISO string with offset and no milliseconds, e.g. 2026-12-07T13:30:00-05:00. */
export function toIso(dt: DateTime): string {
  const iso = dt.setZone(ZONE).startOf('second').toISO({ suppressMilliseconds: true });
  if (!iso) throw new Error('Invalid DateTime');
  return iso;
}

/**
 * Interpret a wall-clock timestamp (no offset, or an offset we don't trust)
 * as Eastern time. Accepts "2026-12-07 13:30:00", "2026-12-07T13:30", or
 * "2026-12-07T13:30:00-05:00" (offset ignored).
 */
export function fromWallClock(value: string): DateTime | null {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(value.trim());
  if (!match) return null;
  const [, date, hh, mm, ss] = match;
  const dt = DateTime.fromISO(`${date}T${hh ?? '00'}:${mm ?? '00'}:${ss ?? '00'}`, { zone: ZONE });
  return dt.isValid ? dt : null;
}

/** "10pm", "10:30 am", "10:00AM", "noon", "midnight" → {hour, minute}. */
export function parseClockTime(text: string): ClockTime | null {
  const t = text.trim().toLowerCase().replace(/\./g, '');
  if (t === 'noon') return { hour: 12, minute: 0 };
  if (t === 'midnight') return { hour: 0, minute: 0 };
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/.exec(t);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3];
  if (hour > 23 || minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    const pm = meridiem.startsWith('p');
    if (hour === 12) hour = pm ? 12 : 0;
    else if (pm) hour += 12;
  }
  return { hour, minute };
}

export interface TimeRange {
  start: ClockTime;
  end: ClockTime | null;
}

/**
 * Parse "10pm - 12am", "9:15AM – 10:30AM", "5pm", "10am to noon".
 * Returns null for empty strings or things like "All Day".
 * If only the end has am/pm ("10 - 11:30am"), the start borrows it.
 */
export function parseTimeRange(text: string | null | undefined): TimeRange | null {
  if (!text) return null;
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || /all[ -]?day/i.test(cleaned)) return null;
  const parts = cleaned.split(/\s*(?:-|–|—|\bto\b)\s*/i).filter(Boolean);
  if (parts.length === 0) return null;
  const endText = parts[1] ?? null;
  let startText = parts[0];
  let borrowed = false;
  if (endText && !/[ap]\.?m?\.?$/i.test(startText) && /[ap]\.?m\.?$/i.test(endText)) {
    startText += endText.replace(/\./g, '').trim().slice(-2);
    borrowed = true;
  }
  const start = parseClockTime(startText);
  if (!start) return null;
  const end = endText ? parseClockTime(endText) : null;
  // "11 - 1pm" means 11am to 1pm, not 11pm to 1pm.
  if (borrowed && end && start.hour >= 12 && start.hour * 60 + start.minute > end.hour * 60 + end.minute) {
    start.hour -= 12;
  }
  return { start, end };
}

const MONTH_FORMATS = ['LLL d, yyyy', 'LLLL d, yyyy', 'LLL d yyyy', 'LLLL d yyyy'];

/**
 * Parse a human date like "Monday, Dec 7, 2026", "Wed, December 9, 2026" or
 * "Sept 3, 2026" into local midnight. The weekday, if present, is ignored.
 */
export function parseHumanDate(text: string): DateTime | null {
  const cleaned = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[A-Za-z]+,\s*/, '') // drop a leading weekday
    .replace(/(\d)(st|nd|rd|th)\b/i, '$1')
    .replace(/\bSept\b/i, 'Sep');
  for (const format of MONTH_FORMATS) {
    const dt = DateTime.fromFormat(cleaned, format, { zone: ZONE, locale: 'en-US' });
    if (dt.isValid) return dt.startOf('day');
  }
  return null;
}

/** Set the clock time on a date (local midnight). */
export function atTime(day: DateTime, time: ClockTime): DateTime {
  return day.set({ hour: time.hour, minute: time.minute, second: 0, millisecond: 0 });
}

export interface ResolvedTimes {
  start: DateTime;
  end: DateTime | null;
  allDay: boolean;
}

/**
 * Combine a day with an optional time range. An end earlier than the start
 * (e.g. "10pm - 12am") rolls over to the next day.
 */
export function resolveDayAndTime(day: DateTime, range: TimeRange | null): ResolvedTimes {
  if (!range) return { start: day.startOf('day'), end: null, allDay: true };
  const start = atTime(day, range.start);
  let end = range.end ? atTime(day, range.end) : null;
  if (end && end <= start) end = end.plus({ days: 1 });
  return { start, end, allDay: false };
}
