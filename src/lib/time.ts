/**
 * Date helpers for the browser and the build, with no dependencies.
 *
 * Event timestamps are stored as Eastern-time ISO strings
 * ("2026-12-07T13:30:00-05:00"), so an event's local date and clock time can
 * be read straight from the string. Only "now" needs converting.
 */
import { LOCALES, type Lang } from '../i18n/lang';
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

/**
 * One date part ("sáb", "dic", "diciembre") in a language. Spanish short
 * forms come with or without a period depending on the browser; drop it.
 */
function part(date: Date, lang: Lang, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleString(LOCALES[lang], { timeZone: 'UTC', ...options }).replace(/\./g, '');
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Spanish keeps "p. m." together with a no-break space, and the time with it, so it never splits across lines.
const NBSP = '\u00a0';
const MERIDIEM: Record<Lang, [am: string, pm: string]> = { en: ['AM', 'PM'], es: [`a.${NBSP}m.`, `p.${NBSP}m.`] };
const MERIDIEM_GAP: Record<Lang, string> = { en: ' ', es: NBSP };

/** "Sat, Dec 12" / "sáb, 12 dic" */
export function formatDayShort(key: string, lang: Lang = 'en'): string {
  const date = keyToUtcDate(key);
  if (lang === 'en') return dayLabelFormat.format(date);
  return `${part(date, lang, { weekday: 'short' })}, ${date.getUTCDate()} ${part(date, lang, { month: 'short' })}`;
}

/** "Saturday, December 12" / "Sábado, 12 de diciembre" */
export function formatDayLong(key: string, lang: Lang = 'en'): string {
  const date = keyToUtcDate(key);
  if (lang === 'en') return longDayFormat.format(date);
  return capitalize(`${part(date, lang, { weekday: 'long' })}, ${date.getUTCDate()} de ${part(date, lang, { month: 'long' })}`);
}

/** Parts for a calendar-style date tile: "SAT / 12 / DEC", "SÁB / 12 / DIC". */
export function dateTile(key: string, lang: Lang = 'en'): { month: string; day: string; weekday: string } {
  const date = keyToUtcDate(key);
  return {
    // Three letters fit the tile in every language ("sept" becomes SEP).
    month: part(date, lang, { month: 'short' }).slice(0, 3).toUpperCase(),
    day: String(date.getUTCDate()),
    weekday: part(date, lang, { weekday: 'short' }).toUpperCase(),
  };
}

/** "1:30 PM" / "1:30 p. m." from an ISO string's local clock time. */
export function formatClock(iso: string, withMeridiem = true, lang: Lang = 'en'): string {
  const hour = Number(iso.slice(11, 13));
  const minute = iso.slice(14, 16);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  // Spanish writes the minutes even on the hour: "6:00 p. m.".
  const clock = minute === '00' && lang === 'en' ? `${h12}` : `${h12}:${minute}`;
  return withMeridiem ? `${clock}${MERIDIEM_GAP[lang]}${MERIDIEM[lang][hour < 12 ? 0 : 1]}` : clock;
}

const ALL_DAY: Record<Lang, string> = { en: 'All day', es: 'Todo el día' };

/**
 * Human time for a card: "1:30 – 2 PM", "10 PM – 12 AM", "All day",
 * "Dec 12 – Dec 19", or "6 PM" (and the Spanish equivalents).
 */
export function formatWhen(event: Pick<GrepEvent, 'start_date' | 'end_date' | 'all_day'>, lang: Lang = 'en'): string {
  const multiDay = endKey(event) !== startKey(event);
  if (event.all_day) {
    return multiDay ? `${formatDayShort(startKey(event), lang)} – ${formatDayShort(endKey(event), lang)}` : ALL_DAY[lang];
  }
  const start = formatClock(event.start_date, true, lang);
  if (!event.end_date) return start;
  const end = formatClock(event.end_date, true, lang);
  if (multiDay) return `${start} – ${formatDayShort(endKey(event), lang)}, ${end}`;
  const sameMeridiem = Number(event.start_date.slice(11, 13)) < 12 === Number(event.end_date.slice(11, 13)) < 12;
  return sameMeridiem ? `${formatClock(event.start_date, false, lang)} – ${end}` : `${start} – ${end}`;
}

const NEVER: Record<Lang, string> = { en: 'never', es: 'nunca' };

/** "Dec 7, 2026 at 4:02 PM" / "7 dic 2026, 4:02 p. m." for an ISO timestamp (any offset). */
export function formatTimestamp(iso: string | null | undefined, lang: Lang = 'en'): string {
  if (!iso) return NEVER[lang];
  const date = new Date(iso);
  if (lang === 'en') {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: TIMEZONE,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
      .format(date)
      .replace(/,(?= \d+:)/, ' at');
  }
  const p = Object.fromEntries(nowPartsFormat.formatToParts(date).map((x) => [x.type, x.value]));
  const local = `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  const month = part(keyToUtcDate(local.slice(0, 10)), lang, { month: 'short' });
  return `${Number(p.day)} ${month} ${p.year}, ${formatClock(local, true, lang)}`;
}
