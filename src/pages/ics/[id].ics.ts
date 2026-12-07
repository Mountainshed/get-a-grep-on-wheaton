import type { APIRoute, GetStaticPaths } from 'astro';
import { getEvents, siteUrl } from '../../lib/data';
import type { GrepEvent } from '../../lib/event';
import { buildEventIcs } from '../../lib/ics';

/**
 * One .ics file per event at /ics/<id>.ics. Real URLs (rather than files
 * generated in the browser) are what iOS Safari needs to offer
 * "Add to Calendar".
 */
export const getStaticPaths = (() =>
  getEvents().map((event) => ({ params: { id: event.id }, props: { event } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props, site }) => {
  const { event } = props as { event: GrepEvent };
  return new Response(buildEventIcs(event, { siteUrl: siteUrl(site) }), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
};
