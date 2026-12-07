/**
 * Communico (libnet.info): the events system used by Montgomery County Public
 * Libraries and many other library systems. The public events page loads its
 * data from a JSON endpoint:
 *
 *   https://<site>.libnet.info/eeventcaldata?event_type=0&req=<url-encoded JSON>
 *
 * where the JSON is {"private":false,"date":"YYYY-MM-DD","days":N,
 * "locations":["<branch id>",...],"ages":[],"types":[]}.
 */
import { fromWallClock } from '../../lib/dates.ts';
import { htmlToText } from '../../lib/text.ts';
import type { Town } from '../../../src/lib/event.ts';
import type { RawEvent, SourceContext } from '../types.ts';

export interface CommunicoEvent {
  id: string;
  title: string;
  sub_title?: string | null;
  description?: string | null;
  long_description?: string | null;
  raw_start_time: string;
  raw_end_time?: string | null;
  location?: string | null;
  library?: string | null;
  location_id?: string | null;
  url: string;
  private_event?: string | null;
  changed?: string | null;
  changed_reason?: string | null;
  registration_cost?: string | null;
  event_type?: string | null;
  tagsArray?: string[];
  agesArray?: string[];
  search_tagsArray?: string[];
}

export interface CommunicoBranch {
  name: string;
  town: Town;
  address: string;
}

/**
 * Drop paragraphs that every event repeats (attendance rules, accommodation
 * requests…). Besides being noise, they mention "children" on every adult
 * program and would skew categories.
 */
export function stripBoilerplate(html: string, patterns: RegExp[]): string {
  if (!patterns.length) return html;
  return htmlToText(html)
    .split(/\n{2,}/)
    .filter((paragraph) => !patterns.some((p) => p.test(paragraph)))
    .join('\n\n');
}

export function communicoToRaw(
  e: CommunicoEvent,
  branches: Record<string, CommunicoBranch>,
  boilerplate: RegExp[] = [],
): RawEvent | null {
  if (e.private_event === '1') return null;
  if (/cancel/i.test(`${e.changed ?? ''} ${e.changed_reason ?? ''}`)) return null;
  const start = fromWallClock(e.raw_start_time);
  if (!start) return null;
  let end = e.raw_end_time ? fromWallClock(e.raw_end_time) : null;

  const allDay = start.hour === 0 && start.minute === 0 && end !== null && end.hour === 23 && end.minute >= 59;
  if (allDay && end) end = end.startOf('day');

  const branch = e.location_id ? branches[e.location_id] : undefined;
  const online = /virtual|online/i.test(e.event_type ?? '');
  const cost = Number.parseFloat(e.registration_cost ?? '0');

  const description = e.long_description || e.description || '';
  return {
    title: e.title,
    description: description ? stripBoilerplate(description, boilerplate) : null,
    start,
    end,
    allDay,
    venueName: online ? 'Online' : (branch?.name ?? e.library ?? e.location ?? null),
    address: online ? null : (branch?.address ?? null),
    town: branch?.town ?? null,
    url: e.url,
    categoryHints: [...(e.tagsArray ?? []), ...(e.agesArray ?? []), ...(e.search_tagsArray ?? [])],
    isFree: Number.isFinite(cost) ? cost === 0 : null,
  };
}

export interface CommunicoOptions {
  /** e.g. https://mcpl.libnet.info */
  baseUrl: string;
  branches: Record<string, CommunicoBranch>;
  /** How many days ahead to request. */
  days: number;
  /** Paragraphs matching any of these are removed from descriptions. */
  boilerplate?: RegExp[];
}

export async function fetchCommunico(ctx: SourceContext, options: CommunicoOptions): Promise<RawEvent[]> {
  const req = {
    private: false,
    date: ctx.now.toISODate(),
    days: options.days,
    locations: Object.keys(options.branches),
    ages: [],
    types: [],
  };
  const url = `${options.baseUrl}/eeventcaldata?event_type=0&req=${encodeURIComponent(JSON.stringify(req))}`;
  const data = await ctx.http.getJson<CommunicoEvent[]>(url);
  if (!Array.isArray(data)) throw new Error('Unexpected response: not a list of events');
  ctx.log(`${data.length} events returned`);
  return data
    .filter((e) => !e.location_id || e.location_id in options.branches)
    .map((e) => communicoToRaw(e, options.branches, options.boilerplate))
    .filter((e): e is RawEvent => e !== null);
}
