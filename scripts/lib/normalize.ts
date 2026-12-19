import { createHash } from 'node:crypto';
import type { DateTime } from 'luxon';
import { CATEGORIES, TIMEZONE, type Category, type GrepEvent } from '../../src/lib/event.ts';
import type { RawEvent, SourceAdapter } from '../sources/types.ts';
import { categorize, detectFree } from './categorize.ts';
import { ZONE, toIso } from './dates.ts';
import { decodeEntities, htmlToText, oneLine, truncate } from './text.ts';
import { inferTown } from './towns.ts';

export const MAX_DESCRIPTION_LENGTH = 1500;
/**
 * Listings longer than this are season-long programs or typos (one source
 * listed a concert ending in 2202), not events someone can plan around.
 */
export const MAX_SPAN_DAYS = 92;

const CANCELED = /\b(cancel+ed|postponed)\b/i;

/** Deterministic id: hash of source id + title + local start minute. */
export function eventId(sourceId: string, title: string, start: DateTime): string {
  const key = [
    sourceId,
    title.trim().toLowerCase().replace(/\s+/g, ' '),
    start.setZone(ZONE).toFormat("yyyy-MM-dd'T'HH:mm"),
  ].join('|');
  return createHash('sha256').update(key).digest('hex').slice(0, 16);
}

export function cleanTitle(title: string): string {
  return oneLine(decodeEntities(title))
    .replace(/^\*+\s*|\s*\*+$/g, '')
    .replace(/\s+([.,!?:;])$/, '$1');
}

/** "Crafty Little Naturalist: Crafty Little Naturalist: Pinecones" → "Crafty Little Naturalist: Pinecones". */
export function dropRepeatedPrefix(title: string): string {
  let current = title;
  for (;;) {
    const next = current.replace(/^([^:]+):\s*\1\s*:\s*/i, '$1: ');
    if (next === current) return current;
    current = next;
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function sortCategories(categories: Iterable<Category>): Category[] {
  const set = new Set(categories);
  return CATEGORIES.filter((c) => set.has(c));
}

type AdapterInfo = Pick<SourceAdapter, 'id' | 'name' | 'isChamber' | 'defaultTown' | 'defaultCategories'>;

/**
 * Turn an adapter's RawEvent into the published schema.
 * Returns null for events that should not be published (canceled, no title,
 * unusable date or link).
 */
export function normalizeEvent(raw: RawEvent, adapter: AdapterInfo, seenAt: string): GrepEvent | null {
  // The id comes from the title as posted, so tidying it further doesn't break saved events and shared links.
  const postedTitle = cleanTitle(raw.title ?? '');
  const title = dropRepeatedPrefix(postedTitle);
  if (!title || CANCELED.test(title)) return null;
  if (!raw.start?.isValid || !isHttpUrl(raw.url)) return null;

  const allDay = raw.allDay ?? false;
  const start = allDay ? raw.start.setZone(ZONE).startOf('day') : raw.start.setZone(ZONE);
  let end = raw.end?.isValid ? raw.end.setZone(ZONE) : null;
  if (end && allDay) end = end.startOf('day');
  // Drop ends that add nothing: before the start, or a one-day all-day event.
  if (end && (end < start || (allDay && end.hasSame(start, 'day')) || (!allDay && end.equals(start)))) {
    end = null;
  }
  if (end && end.diff(start, 'days').days > MAX_SPAN_DAYS) return null;

  // Daily hours and closed days only mean something for a range of days.
  const multiDay = allDay && end !== null;
  const clock = (t: { hour: number; minute: number }) =>
    `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
  const dailyHours =
    multiDay && raw.dailyHours
      ? { start: clock(raw.dailyHours.start), end: raw.dailyHours.end ? clock(raw.dailyHours.end) : null }
      : null;
  const firstDay = start.toFormat('yyyy-MM-dd');
  const lastDay = end ? end.toFormat('yyyy-MM-dd') : firstDay;
  const closedDates = multiDay
    ? [...new Set(raw.closedDates ?? [])].filter((d) => d >= firstDay && d <= lastDay).sort()
    : [];

  const description = truncate(htmlToText(raw.description), MAX_DESCRIPTION_LENGTH);
  const venueName = raw.venueName ? oneLine(decodeEntities(raw.venueName)) || null : null;
  const address = raw.address ? oneLine(decodeEntities(raw.address)).replace(/,\s*$/, '') || null : null;

  const isFree = raw.isFree ?? detectFree(`${title}\n${description}`) ?? false;
  const categories = categorize({
    title,
    description,
    hints: raw.categoryHints,
    venue: raw.venueName,
    defaults: adapter.defaultCategories,
  });
  if (isFree) categories.push('Free');

  return {
    id: eventId(adapter.id, postedTitle, start),
    title,
    description,
    start_date: toIso(start),
    end_date: end ? toIso(end) : null,
    all_day: allDay,
    ...(dailyHours ? { daily_hours: dailyHours } : {}),
    ...(closedDates.length ? { closed_dates: closedDates } : {}),
    timezone: TIMEZONE,
    venue_name: venueName,
    address,
    town: raw.town ?? inferTown({ venueName, address }, adapter.defaultTown),
    source_id: adapter.id,
    source_name: adapter.name,
    source_url: raw.url,
    is_chamber_event: adapter.isChamber ?? false,
    categories: sortCategories(categories),
    is_free: isFree,
    image_url: raw.imageUrl && isHttpUrl(raw.imageUrl) ? raw.imageUrl : null,
    last_seen_at: seenAt,
  };
}
