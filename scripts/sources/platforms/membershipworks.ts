/**
 * MembershipWorks (membershipworks.com): the events widget many chambers and
 * associations embed on their WordPress sites. Its public read API returns
 * JSON, so no HTML scraping is needed.
 *
 * List:   https://api.membershipworks.com/v2/events?sdp=<unix>&org=<org id>
 * Detail: https://api.membershipworks.com/v2/event?url=<event url>&org=<org id>
 *
 * The org id is the `data-org` attribute on the widget's `<div id="SFctr">`.
 */
import { DateTime } from 'luxon';
import { ZONE } from '../../lib/dates.ts';
import type { RawEvent, SourceContext } from '../types.ts';

const API = 'https://api.membershipworks.com/v2';

export interface MwListItem {
  eid: string;
  /** Title; may have HTML appended after a "<". */
  ttl: string;
  /** Start, unix seconds. */
  sdp: number;
  edp?: number;
  /** Human start, e.g. "Tue Dec 1 2026, 5:30pm EST" or "Wed Nov 11 2026" (all day). */
  szp: string;
  ezp?: string;
  /** Venue name. */
  adn?: string;
  /** Path such as "2026/12/1/some-event". */
  url: string;
  lgo?: { l?: string; s?: string };
}

export interface MwDetail extends MwListItem {
  /** HTML description. */
  dtl?: string;
  adr?: { ad1?: string; ad2?: string; cit?: string; sta?: string; zip?: string };
  /** External registration link. */
  erl?: string;
}

export interface MwListResponse {
  evt?: MwListItem[];
}

const HAS_TIME = /\d{1,2}(:\d{2})?\s*(am|pm)/i;

function formatAddress(adr: MwDetail['adr']): string | null {
  if (!adr) return null;
  const cityLine = [adr.cit, [adr.sta, adr.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const parts = [adr.ad1, adr.ad2, cityLine].filter((p) => p && p.trim());
  return parts.length ? parts.join(', ') : null;
}

/**
 * @param eventPageBase The page that hosts the widget, e.g.
 *   "https://www.wkchamber.org/members-calendar/". Event links are
 *   `${eventPageBase}#!event/${url}`.
 */
export function mwToRawEvent(item: MwDetail, eventPageBase: string): RawEvent {
  const allDay = !HAS_TIME.test(item.szp ?? '');
  let start = DateTime.fromSeconds(item.sdp, { zone: ZONE });
  let end = item.edp ? DateTime.fromSeconds(item.edp, { zone: ZONE }) : null;
  if (allDay) {
    start = start.startOf('day');
    end = end?.startOf('day') ?? null;
  }
  return {
    title: (item.ttl ?? '').split('<')[0],
    description: item.dtl ?? null,
    start,
    end,
    allDay,
    venueName: item.adn ?? null,
    address: formatAddress(item.adr),
    url: `${eventPageBase}#!event/${item.url}`,
    imageUrl: item.lgo?.l ?? null,
  };
}

/** Fetch every upcoming event for an org, with full details. */
export async function fetchMembershipWorks(
  ctx: SourceContext,
  orgId: string,
  eventPageBase: string,
): Promise<RawEvent[]> {
  const since = Math.floor(ctx.now.startOf('day').toSeconds());
  const list = await ctx.http.getJson<MwListResponse>(`${API}/events?sdp=${since}&org=${orgId}`);
  const items = (list.evt ?? []).filter((e) => DateTime.fromSeconds(e.sdp, { zone: ZONE }) <= ctx.horizon);
  ctx.log(`${items.length} events listed`);

  const events: RawEvent[] = [];
  for (const item of items) {
    let detail: MwDetail = item;
    try {
      const params = new URLSearchParams({ url: item.url, org: orgId });
      detail = { ...item, ...(await ctx.http.getJson<MwDetail>(`${API}/event?${params}`)) };
    } catch (err) {
      // The list entry alone is still a usable event.
      ctx.log(`detail failed for "${item.ttl}": ${(err as Error).message}`);
    }
    events.push(mwToRawEvent(detail, eventPageBase));
  }
  return events;
}
