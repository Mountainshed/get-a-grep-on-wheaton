import type { APIRoute } from 'astro';
import { getEvents, getGeneratedAt, siteUrl } from '../lib/data';
import { buildRss } from '../lib/rss';

export const GET: APIRoute = ({ site }) =>
  new Response(
    buildRss(getEvents(), {
      siteUrl: siteUrl(site),
      title: 'Get a GREP on WHEATON: upcoming events',
      description: 'Events in Wheaton, Kensington, Silver Spring, Glenmont and Aspen Hill, updated twice a day.',
      generatedAt: getGeneratedAt(),
    }),
    { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } },
  );
