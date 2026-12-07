/**
 * Montgomery Parks (montgomeryparks.org, M-NCPPC).
 *
 * Each park/facility page has a server-rendered "Upcoming Events" (or
 * "Upcoming Programs") list, and each event has a detail page with its
 * description and category labels (including "Free").
 *
 * The site's main /events/ page loads its full list from
 * /wp-admin/admin-ajax.php, but robots.txt disallows /wp-admin/, so this
 * adapter uses only the facility and event pages, which are allowed.
 */
import * as cheerio from 'cheerio';
import { parseHumanDate, parseTimeRange, resolveDayAndTime } from '../../lib/dates.ts';
import { absoluteUrl, oneLine } from '../../lib/text.ts';
import type { Town } from '../../../src/lib/event.ts';
import type { RawEvent, SourceContext } from '../types.ts';

export interface ParksListing {
  url: string;
  title: string;
  dateText: string;
  timeText: string;
  location: string | null;
}

/** Events in a facility page's upcoming-events list (desktop/mobile copies merged). */
export function parseFacilityEvents(html: string, pageUrl: string): ParksListing[] {
  const $ = cheerio.load(html);
  const byUrl = new Map<string, ParksListing>();
  $('.event-list .article.event, .events-list-events .article.event').each((_, el) => {
    const link = $(el).find('h3 a').first();
    const url = absoluteUrl(link.attr('href'), pageUrl);
    if (!url) return;
    const listing: ParksListing = {
      url,
      title: oneLine(link.attr('title') || link.text()),
      dateText: oneLine($(el).find('.date').first().text()),
      timeText: oneLine($(el).find('.time').first().text()),
      location: oneLine($(el).find('a.location').first().text()) || null,
    };
    // Pages render the list twice (desktop and mobile); URL + date dedupes them.
    byUrl.set(`${url}|${listing.dateText}`, listing);
  });
  return [...byUrl.values()];
}

export interface ParksDetail {
  descriptionHtml: string;
  categories: string[];
  locationText: string | null;
  dateText: string | null;
  timeText: string | null;
  imageUrl: string | null;
}

export function parseParksDetail(html: string): ParksDetail {
  const $ = cheerio.load(html);
  const content = $('.single-events-main > .content').first();
  content.find('img').remove();
  const location = $('.single-events-info-bar .location .content').first().clone();
  location.find('strong').parent().remove();
  return {
    descriptionHtml: content.html()?.trim() ?? '',
    categories: $('.meta-cat-list .item')
      .toArray()
      .map((el) => oneLine($(el).text()))
      .filter(Boolean),
    locationText: oneLine(location.text()) || null,
    dateText: oneLine($('.single-events-info-bar .date').first().text()) || null,
    timeText: oneLine($('.single-events-info-bar .time').first().text()) || null,
    imageUrl: $('meta[property="og:image"]').attr('content') ?? null,
  };
}

export interface ParksFacility {
  name: string;
  url: string;
  address: string | null;
  town: Town;
}

export function parksToRaw(listing: ParksListing, detail: ParksDetail | null, facility: ParksFacility): RawEvent | null {
  const day = parseHumanDate(listing.dateText || detail?.dateText || '');
  if (!day) return null;
  const times = resolveDayAndTime(day, parseTimeRange(listing.timeText || detail?.timeText));
  const venueName = listing.location ?? facility.name;
  // "Rock Creek Regional Park – Trails" is still Rock Creek Regional Park.
  const atFacility = venueName.toLowerCase().startsWith(facility.name.toLowerCase());
  return {
    title: listing.title,
    description: detail?.descriptionHtml ?? null,
    ...times,
    venueName,
    address: atFacility ? facility.address : null,
    town: atFacility ? facility.town : null,
    url: listing.url,
    categoryHints: detail?.categories ?? [],
    isFree: detail ? detail.categories.some((c) => /^free$/i.test(c)) : null,
    imageUrl: detail?.imageUrl ?? null,
  };
}

/**
 * A seasonal attraction with its own page instead of event listings (e.g.
 * Garden of Lights). The page's season line ("November 20, 2026 to January
 * 3, 2027") becomes one all-day event spanning the season.
 */
export interface ParksSeason {
  title: string;
  url: string;
  /** Written for this site; the page's own text is long and changes yearly. */
  description: string;
  venueName: string;
  address: string | null;
  town: Town;
  categoryHints: string[];
  isFree: boolean;
}

const MONTH = '(January|February|March|April|May|June|July|August|September|October|November|December)';
const SEASON_RANGE = new RegExp(
  `${MONTH}\\s+(\\d{1,2}),\\s*(\\d{4}),?\\s+(?:to|through|–|-)\\s+(?:[A-Za-z]+,\\s+)?${MONTH}\\s+(\\d{1,2}),\\s*(\\d{4})`,
);

/** The first "Month D, YYYY to Month D, YYYY" range in the page text, or null. */
export function parseSeasonDates(html: string): { start: string; end: string } | null {
  const text = cheerio.load(html)('main, body').first().text().replace(/\s+/g, ' ');
  const m = SEASON_RANGE.exec(text);
  if (!m) return null;
  return { start: `${m[1]} ${m[2]}, ${m[3]}`, end: `${m[4]} ${m[5]}, ${m[6]}` };
}

export function seasonToRaw(season: ParksSeason, dates: { start: string; end: string }): RawEvent | null {
  const start = parseHumanDate(dates.start);
  const end = parseHumanDate(dates.end);
  if (!start || !end || end < start) return null;
  return {
    title: season.title,
    description: season.description,
    start,
    end,
    allDay: true,
    venueName: season.venueName,
    address: season.address,
    town: season.town,
    url: season.url,
    categoryHints: season.categoryHints,
    isFree: season.isFree,
  };
}

export async function fetchParksSeasons(ctx: SourceContext, seasons: ParksSeason[]): Promise<RawEvent[]> {
  const events: RawEvent[] = [];
  for (const season of seasons) {
    try {
      const dates = parseSeasonDates(await ctx.http.getText(season.url));
      const raw = dates ? seasonToRaw(season, dates) : null;
      if (raw && raw.end && raw.end >= ctx.now.startOf('day') && raw.start <= ctx.horizon) events.push(raw);
      ctx.log(`${season.title}: ${dates ? `${dates.start} to ${dates.end}` : 'no season dates found on the page'}`);
    } catch (err) {
      ctx.log(`season page failed (${season.title}): ${(err as Error).message}`);
    }
  }
  return events;
}

export async function fetchParksFacilities(ctx: SourceContext, facilities: ParksFacility[]): Promise<RawEvent[]> {
  const today = ctx.now.startOf('day');
  const seen = new Set<string>();
  const events: RawEvent[] = [];
  let facilityFailures = 0;

  for (const facility of facilities) {
    let listings: ParksListing[];
    try {
      listings = parseFacilityEvents(await ctx.http.getText(facility.url), facility.url);
    } catch (err) {
      facilityFailures += 1;
      ctx.log(`facility page failed (${facility.name}): ${(err as Error).message}`);
      continue;
    }
    ctx.log(`${facility.name}: ${listings.length} listed`);
    for (const listing of listings) {
      const key = `${listing.url}|${listing.dateText}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const day = parseHumanDate(listing.dateText);
      if (!day || day < today || day > ctx.horizon) continue;
      let detail: ParksDetail | null = null;
      try {
        detail = parseParksDetail(await ctx.http.getText(listing.url));
      } catch (err) {
        ctx.log(`detail failed for ${listing.url}: ${(err as Error).message}`);
      }
      const raw = parksToRaw(listing, detail, facility);
      if (raw) events.push(raw);
    }
  }
  if (facilityFailures === facilities.length) throw new Error('every facility page failed to load');
  return events;
}
