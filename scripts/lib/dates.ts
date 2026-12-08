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

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};
const MONTH_WORD = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?`;
const CLOCK_WORD = String.raw`(?:\d{1,2}(?::\d{2})?\s*[ap]\.?\s*m\.?|noon)`;

/** A month and day inside a run of dates: the year is the run's, or the next one if the run crosses New Year. */
function dayInRun(month: number, day: number, first: DateTime): DateTime | null {
  let dt = DateTime.fromObject({ year: first.year, month, day }, { zone: ZONE });
  if (!dt.isValid) return null;
  if (dt < first.startOf('day')) dt = dt.plus({ years: 1 });
  return dt;
}

const SHOWTIME = new RegExp(
  String.raw`\b${MONTH_WORD}\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+at\s+(${CLOCK_WORD}(?:\s*(?:,|&|\band\b)\s*(?:and\s+)?${CLOCK_WORD})*)`,
  'gi',
);

/**
 * Performance times written out in a description of a run of dates:
 * "Performances Dec 5 at 2 PM and 7 PM, Dec 6 at 1 PM, Dec 10 at 6 PM".
 * Only times inside the run (first to last day) count. Returns them sorted.
 */
export function parseShowtimes(text: string, first: DateTime, last: DateTime): DateTime[] {
  const found = new Map<number, DateTime>();
  for (const match of text.matchAll(SHOWTIME)) {
    const day = dayInRun(MONTH_INDEX[match[1].toLowerCase()], Number(match[2]), first);
    if (!day || day > last.endOf('day')) continue;
    for (const piece of match[3].split(/\s*(?:,|&|\band\b)\s*/i)) {
      const clock = piece.trim() ? parseClockTime(piece.replace(/\s+/g, ' ')) : null;
      if (clock) {
        const start = atTime(day, clock);
        found.set(start.toMillis(), start);
      }
    }
  }
  return [...found.values()].sort((a, b) => a.toMillis() - b.toMillis());
}

const CLOSED_LIST = new RegExp(
  String.raw`\bclosed(?:\s+on)?:?\s+((?:(?:and\s+)?(?:${MONTH_WORD}\s+)?\d{1,2}(?:\s*(?:-|–|to)\s*\d{1,2})?(?:\s*,\s*|\s+)?)+)`,
  'gi',
);

/**
 * Days a season is closed, from text like "Closed November 23-26, December
 * 24-25, and January 1." Days outside the season (first to last) are
 * dropped. Returns YYYY-MM-DD strings, sorted.
 */
export function parseClosedDates(text: string, first: DateTime, last: DateTime): string[] {
  const days = new Set<string>();
  for (const match of text.matchAll(CLOSED_LIST)) {
    let month: number | null = null;
    const part = new RegExp(String.raw`(?:${MONTH_WORD}\s+)?(\d{1,2})(?:\s*(?:-|–|to)\s*(\d{1,2}))?`, 'gi');
    for (const item of match[1].matchAll(part)) {
      if (item[1]) month = MONTH_INDEX[item[1].toLowerCase()];
      if (!month) continue;
      const from = Number(item[2]);
      const to = item[3] ? Number(item[3]) : from;
      for (let d = from; d <= to; d++) {
        const day = dayInRun(month, d, first);
        if (day && day <= last.endOf('day')) days.add(day.toFormat('yyyy-MM-dd'));
      }
    }
  }
  return [...days].sort();
}

/** The first "starting at 5 p.m." / "opens at 10am" / "beginning at noon" in a text. */
export function parseOpeningTime(text: string): ClockTime | null {
  const match = new RegExp(String.raw`\b(?:starting|beginning|opens?|from)\s+at\s+(${CLOCK_WORD})`, 'i').exec(text);
  return match ? parseClockTime(match[1].replace(/\s+/g, ' ')) : null;
}
