/**
 * schema.org Event data embedded as JSON-LD. Many calendars publish it for
 * search engines, including The Events Calendar (WordPress "Tribe") plugin
 * used by tok.md.gov. Reading it is far sturdier than parsing page layout.
 */
import * as cheerio from 'cheerio';
import { DateTime } from 'luxon';
import { ZONE, fromWallClock } from '../../lib/dates.ts';
import { decodeEntities } from '../../lib/text.ts';
import type { RawEvent } from '../types.ts';

export interface SchemaPlace {
  '@type'?: string;
  name?: string;
  address?:
    | string
    | {
        streetAddress?: string;
        addressLocality?: string;
        addressRegion?: string;
        postalCode?: string;
      };
}

export interface SchemaEvent {
  '@type'?: string | string[];
  name?: string;
  description?: string;
  url?: string;
  startDate?: string;
  endDate?: string;
  eventStatus?: string;
  image?: string | string[] | { url?: string };
  location?: SchemaPlace | SchemaPlace[];
  offers?: { price?: string | number } | Array<{ price?: string | number }>;
  isAccessibleForFree?: boolean;
}

function isEvent(node: unknown): node is SchemaEvent {
  if (!node || typeof node !== 'object') return false;
  const type = (node as SchemaEvent)['@type'];
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => typeof t === 'string' && /Event$/.test(t));
}

/** Every schema.org Event in the page's JSON-LD blocks (arrays and @graph included). */
export function parseJsonLdEvents(html: string): SchemaEvent[] {
  const $ = cheerio.load(html);
  const events: SchemaEvent[] = [];
  const visit = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (node && typeof node === 'object') {
      if (isEvent(node)) events.push(node);
      const graph = (node as { '@graph'?: unknown })['@graph'];
      if (graph) visit(graph);
    }
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      visit(JSON.parse($(el).text()));
    } catch {
      // One broken block shouldn't hide the others.
    }
  });
  return events;
}

function placeAddress(place: SchemaPlace | undefined): string | null {
  const a = place?.address;
  if (!a) return null;
  if (typeof a === 'string') return a;
  const cityLine = [a.addressLocality, [a.addressRegion, a.postalCode].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  const parts = [a.streetAddress, cityLine].filter((p) => p && p.trim());
  return parts.length ? parts.join(', ') : null;
}

function imageUrl(image: SchemaEvent['image']): string | null {
  if (!image) return null;
  if (typeof image === 'string') return image;
  if (Array.isArray(image)) return image.find((i) => typeof i === 'string') ?? null;
  return image.url ?? null;
}

function freeFromOffers(e: SchemaEvent): boolean | null {
  if (typeof e.isAccessibleForFree === 'boolean') return e.isAccessibleForFree;
  const offers = Array.isArray(e.offers) ? e.offers : e.offers ? [e.offers] : [];
  const prices = offers.map((o) => Number(o.price)).filter((n) => Number.isFinite(n));
  if (prices.length === 0) return null;
  return prices.every((p) => p === 0);
}

export interface SchemaToRawOptions {
  /**
   * Read times as Eastern wall-clock and ignore the stated offset. The Events
   * Calendar sometimes labels local times "+00:00"; the wall-clock time is
   * what the site shows visitors, so it is the one to trust.
   */
  trustWallClock?: boolean;
}

export function schemaEventToRaw(e: SchemaEvent, options: SchemaToRawOptions = {}): RawEvent | null {
  if (!e.name || !e.startDate || !e.url) return null;
  if (/EventCancel+ed|EventPostponed/i.test(e.eventStatus ?? '')) return null;
  const trustWallClock = options.trustWallClock ?? true;
  const parse = (v: string | undefined): DateTime | null => {
    if (!v) return null;
    if (trustWallClock || /^\d{4}-\d{2}-\d{2}$/.test(v.trim())) return fromWallClock(v);
    const dt = DateTime.fromISO(v, { setZone: true });
    return dt.isValid ? dt.setZone(ZONE) : null;
  };
  const start = parse(e.startDate);
  if (!start) return null;
  let end = parse(e.endDate);

  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(e.startDate.trim());
  const midnightToLate =
    start.hour === 0 && start.minute === 0 && end !== null && end.hour === 23 && end.minute >= 59;
  const allDay = dateOnly || midnightToLate;
  if (allDay && end) end = end.startOf('day');

  const place = Array.isArray(e.location) ? e.location[0] : e.location;
  return {
    title: decodeEntities(e.name),
    description: e.description ? decodeEntities(e.description) : null,
    start,
    end,
    allDay,
    venueName: place?.name ? decodeEntities(place.name) : null,
    address: placeAddress(place),
    url: e.url,
    isFree: freeFromOffers(e),
    imageUrl: imageUrl(e.image),
  };
}
