/**
 * iCalendar (RFC 5545) writer for the subscription feeds and the per-event
 * "Add to calendar" files. No dependencies, so it runs at build time and in
 * tests alike.
 */
import { TIMEZONE, type GrepEvent } from './event';
import { addDays, endKey, startKey } from './time';

const CRLF = '\r\n';

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${TIMEZONE}`,
  `X-LIC-LOCATION:${TIMEZONE}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:-0500',
  'TZOFFSETTO:-0400',
  'TZNAME:EDT',
  'DTSTART:19700308T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:-0400',
  'TZOFFSETTO:-0500',
  'TZNAME:EST',
  'DTSTART:19701101T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

/** Escape a TEXT value: backslash, semicolon, comma, newline. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Fold a content line to at most 75 octets per line, never splitting a character. */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (currentBytes + bytes > limit) {
      out.push(current);
      current = '';
      currentBytes = 0;
      limit = 74; // continuation lines start with a space
    }
    current += char;
    currentBytes += bytes;
  }
  out.push(current);
  return out.join(`${CRLF} `);
}

/** "2026-12-07T13:30:00-05:00" → "20261207T133000" (local wall-clock). */
function localStamp(iso: string): string {
  return iso.slice(0, 19).replace(/[-:]/g, '');
}

/** Any ISO timestamp → "20261207T183000Z". */
function utcStamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export interface IcsOptions {
  /** Absolute site URL, used for UIDs. */
  siteUrl: string;
  calendarName?: string;
  calendarDescription?: string;
}

function uidHost(siteUrl: string): string {
  try {
    return new URL(siteUrl).host || 'getagreponwheaton';
  } catch {
    return 'getagreponwheaton';
  }
}

function eventLines(event: GrepEvent, opts: IcsOptions): string[] {
  const lines = ['BEGIN:VEVENT', `UID:${event.id}@${uidHost(opts.siteUrl)}`, `DTSTAMP:${utcStamp(event.last_seen_at)}`];
  const first = startKey(event);
  const last = endKey(event);
  const days = Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86_400_000) + 1;
  const compact = (key: string) => key.replace(/-/g, '');
  const hours = event.daily_hours;
  const closed = event.closed_dates ?? [];
  let note = '';
  if (event.all_day && days > 1 && hours) {
    // A run of days with daily hours: one entry per open day, at those hours.
    const clock = (hhmm: string) => `${hhmm.replace(':', '')}00`;
    lines.push(`DTSTART;TZID=${TIMEZONE}:${compact(first)}T${clock(hours.start)}`);
    if (hours.end) {
      const endDay = hours.end <= hours.start ? addDays(first, 1) : first;
      lines.push(`DTEND;TZID=${TIMEZONE}:${compact(endDay)}T${clock(hours.end)}`);
    }
    lines.push(`RRULE:FREQ=DAILY;COUNT=${days}`);
    if (closed.length) lines.push(`EXDATE;TZID=${TIMEZONE}:${closed.map((d) => `${compact(d)}T${clock(hours.start)}`).join(',')}`);
  } else if (event.all_day && days > 1 && closed.length) {
    // Closed on some days but no hours known: one all-day entry per open day.
    lines.push(`DTSTART;VALUE=DATE:${compact(first)}`);
    lines.push(`DTEND;VALUE=DATE:${compact(addDays(first, 1))}`);
    lines.push(`RRULE:FREQ=DAILY;COUNT=${days}`);
    lines.push(`EXDATE;VALUE=DATE:${closed.map(compact).join(',')}`);
  } else if (event.all_day) {
    lines.push(`DTSTART;VALUE=DATE:${compact(first)}`);
    lines.push(`DTEND;VALUE=DATE:${compact(addDays(last, 1))}`);
    if (days > 1) note = 'Days and times vary. Check the event page before you go.';
  } else {
    lines.push(`DTSTART;TZID=${TIMEZONE}:${localStamp(event.start_date)}`);
    if (event.end_date) lines.push(`DTEND;TZID=${TIMEZONE}:${localStamp(event.end_date)}`);
  }
  lines.push(`SUMMARY:${escapeText(event.title)}`);
  const location = [event.venue_name, event.address].filter(Boolean).join(', ');
  if (location) lines.push(`LOCATION:${escapeText(location)}`);
  const description = [note, event.description, `Source: ${event.source_name}`, event.source_url]
    .filter(Boolean)
    .join('\n\n');
  lines.push(`DESCRIPTION:${escapeText(description)}`);
  lines.push(`URL:${event.source_url}`);
  if (event.categories.length) lines.push(`CATEGORIES:${event.categories.map(escapeText).join(',')}`);
  lines.push('STATUS:CONFIRMED', 'TRANSP:OPAQUE', 'END:VEVENT');
  return lines;
}

export function buildCalendar(events: GrepEvent[], opts: IcsOptions): string {
  const header = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Get a GREP on WHEATON//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  if (opts.calendarName) header.push(`X-WR-CALNAME:${escapeText(opts.calendarName)}`);
  if (opts.calendarDescription) header.push(`X-WR-CALDESC:${escapeText(opts.calendarDescription)}`);
  header.push(`X-WR-TIMEZONE:${TIMEZONE}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H');

  const needsTimezone = events.some((e) => !e.all_day || e.daily_hours);
  const lines = [
    ...header,
    ...(needsTimezone ? VTIMEZONE : []),
    ...events.flatMap((e) => eventLines(e, opts)),
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join(CRLF) + CRLF;
}

export function buildEventIcs(event: GrepEvent, opts: IcsOptions): string {
  return buildCalendar([event], opts);
}
