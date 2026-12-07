/**
 * "ctycms" sites (ctycms.com / ctykit.com): the CMS behind WheatonMD.org and
 * SilverSpringDowntown.com. Event listings link to detail pages at /do/<slug>,
 * and each detail page has a date list, a location box, and a description.
 */
import * as cheerio from 'cheerio';
import type { DateTime } from 'luxon';
import { parseHumanDate, parseTimeRange, resolveDayAndTime } from '../../lib/dates.ts';
import { absoluteUrl, cleanWhitespace } from '../../lib/text.ts';
import type { RawEvent, SourceContext } from '../types.ts';

/** Ranges up to this many days with a daily time become one event per day. */
const MAX_DAILY_EXPANSION_DAYS = 3;

/** Detail-page URLs from a listing page, in page order, without duplicates. */
export function parseCtyCmsListing(html: string, pageUrl: string): string[] {
  const $ = cheerio.load(html);
  const urls = new Set<string>();
  $('a[href^="/do/"], a[href*="/do/"]').each((_, el) => {
    const href = $(el).attr('href');
    const url = absoluteUrl(href, pageUrl);
    if (url && new URL(url).pathname.startsWith('/do/')) urls.add(url.replace(/[?#].*$/, ''));
  });
  return [...urls];
}

export interface CtyCmsDateEntry {
  dateText: string;
  timeText: string;
}

export interface CtyCmsDetail {
  title: string;
  dates: CtyCmsDateEntry[];
  venueName: string | null;
  address: string | null;
  descriptionHtml: string;
  website: string | null;
  imageUrl: string | null;
  tags: string[];
}

/** Split the location box ("Venue: 123 Street" or "Venue<br>123 Street"). */
export function splitLocation(lines: string[]): { venueName: string | null; address: string | null } {
  const clean = lines.map((l) => l.replace(/\s+/g, ' ').trim().replace(/,$/, '')).filter(Boolean);
  if (clean.length === 0) return { venueName: null, address: null };
  if (clean.length === 1) {
    const [only] = clean;
    const colon = /^([^:\d][^:]{1,80}):\s*(\d.+)$/.exec(only);
    if (colon) return { venueName: colon[1].trim(), address: colon[2].trim() };
    return /^\d/.test(only) ? { venueName: null, address: only } : { venueName: only, address: null };
  }
  const [first, ...rest] = clean;
  return /^\d/.test(first)
    ? { venueName: null, address: clean.join(', ') }
    : { venueName: first, address: rest.join(', ') };
}

export function parseCtyCmsDetail(html: string, pageUrl: string): CtyCmsDetail {
  const $ = cheerio.load(html);
  const scope = $('.split-left').first().length ? $('.split-left').first() : $('main').first();

  const title =
    scope
      .find('h1')
      .toArray()
      .map((h) => $(h).text().trim())
      .find(Boolean) ?? '';

  const dates: CtyCmsDateEntry[] = scope
    .find('ul.datelist li')
    .toArray()
    .map((li) => ({
      dateText: $(li).find('.dldate').text().trim(),
      timeText: $(li).find('.dltime').text().trim(),
    }))
    .filter((d) => d.dateText);

  // The location box follows the "Location" heading.
  let locationLines: string[] = [];
  const locationHeading = scope.find('h2.on-detail').filter((_, h) => /location/i.test($(h).text()));
  if (locationHeading.length) {
    const box = locationHeading.first().nextAll('.awesome-box').first().find('.awesome-box-link').first();
    const boxHtml = box.html() ?? '';
    locationLines = cheerio
      .load(`<div>${boxHtml.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n')}</div>`)('div')
      .text()
      .split('\n');
  }
  const { venueName, address } = splitLocation(locationLines);

  // The description is everything after the "Details" heading in this column.
  let descriptionHtml = '';
  const detailsHeading = scope.find('h2.on-detail').filter((_, h) => /details/i.test($(h).text()));
  if (detailsHeading.length) {
    descriptionHtml = detailsHeading
      .first()
      .nextAll()
      .toArray()
      .map((el) => $.html(el))
      .join('\n');
  }

  const websiteLink = scope
    .find('a.btn')
    .filter((_, a) => /visit web/i.test($(a).text()))
    .first()
    .attr('href');

  const imageSrc = $('#carousel-detail img').first().attr('src') ?? $('meta[property="og:image"]').attr('content');

  const tags = scope
    .find('.header-groups a')
    .toArray()
    .map((a) => $(a).text().trim())
    .filter(Boolean);

  return {
    title,
    dates,
    venueName,
    address,
    descriptionHtml: cleanWhitespace(descriptionHtml) ? descriptionHtml : '',
    website: absoluteUrl(websiteLink, pageUrl),
    imageUrl: absoluteUrl(imageSrc, pageUrl),
    tags,
  };
}

interface Occurrence {
  start: DateTime;
  end: DateTime | null;
  allDay: boolean;
  note: string | null;
}

/**
 * Turn one datelist entry into occurrences.
 * "Mon, Dec 7, 2026 - Tue, Dec 8, 2026" + "6pm - 9pm" → one event per day.
 * Longer ranges ("exhibit runs all month") → one all-day, multi-day event.
 */
export function expandDateEntry(entry: CtyCmsDateEntry): Occurrence[] {
  const halves = entry.dateText.split(/\s+[-–]\s+/);
  const first = parseHumanDate(halves[0]);
  if (!first) return [];
  const last = halves[1] ? parseHumanDate(halves[1]) : null;
  const range = parseTimeRange(entry.timeText);

  if (!last || last <= first) {
    const t = resolveDayAndTime(first, range);
    return [{ ...t, note: null }];
  }
  const spanDays = Math.round(last.diff(first, 'days').days);
  if (range && spanDays < MAX_DAILY_EXPANSION_DAYS) {
    return Array.from({ length: spanDays + 1 }, (_, i) => ({
      ...resolveDayAndTime(first.plus({ days: i }), range),
      note: null,
    }));
  }
  return [
    {
      start: first,
      end: last,
      allDay: true,
      note: entry.timeText ? `Hours: ${entry.timeText}` : null,
    },
  ];
}

export function ctyCmsToRawEvents(detail: CtyCmsDetail, url: string, ctx: Pick<SourceContext, 'now' | 'horizon'>): RawEvent[] {
  const today = ctx.now.startOf('day');
  const events: RawEvent[] = [];
  for (const entry of detail.dates) {
    for (const occ of expandDateEntry(entry)) {
      const lastMoment = occ.allDay ? (occ.end ?? occ.start).endOf('day') : (occ.end ?? occ.start);
      if (lastMoment < today || occ.start > ctx.horizon) continue;
      const description = [occ.note ? `<p>${occ.note}</p>` : '', detail.descriptionHtml].join('\n');
      events.push({
        title: detail.title,
        description,
        start: occ.start,
        end: occ.end,
        allDay: occ.allDay,
        venueName: detail.venueName,
        address: detail.address,
        url,
        categoryHints: detail.tags,
        imageUrl: detail.imageUrl,
      });
    }
  }
  return events;
}

export interface CtyCmsSiteOptions {
  /** Page that lists upcoming events, e.g. https://www.wheatonmd.org/events */
  listingUrls: string[];
  /** Stop after this many detail pages (politeness cap). */
  maxDetailPages?: number;
}

/** Fetch a ctycms site's listing page(s), then each event's detail page. */
export async function fetchCtyCmsSite(ctx: SourceContext, options: CtyCmsSiteOptions): Promise<RawEvent[]> {
  const detailUrls = new Set<string>();
  for (const listingUrl of options.listingUrls) {
    const html = await ctx.http.getText(listingUrl);
    for (const url of parseCtyCmsListing(html, listingUrl)) detailUrls.add(url);
  }
  const urls = [...detailUrls].slice(0, options.maxDetailPages ?? 120);
  ctx.log(`${detailUrls.size} event pages listed, reading ${urls.length}`);

  const events: RawEvent[] = [];
  let failures = 0;
  for (const url of urls) {
    try {
      const detail = parseCtyCmsDetail(await ctx.http.getText(url), url);
      events.push(...ctyCmsToRawEvents(detail, url, ctx));
    } catch (err) {
      failures += 1;
      ctx.log(`skipped ${url}: ${(err as Error).message}`);
    }
  }
  if (urls.length > 0 && failures === urls.length) {
    throw new Error(`all ${failures} event pages failed to load`);
  }
  return events;
}
