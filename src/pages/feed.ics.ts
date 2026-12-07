import type { APIRoute } from 'astro';
import { getEvents, siteUrl } from '../lib/data';
import { buildCalendar } from '../lib/ics';

/** Subscribable calendar of every upcoming event. */
export const GET: APIRoute = ({ site }) =>
  new Response(
    buildCalendar(getEvents(), {
      siteUrl: siteUrl(site),
      calendarName: 'Wheaton-area events',
      calendarDescription:
        'Events in Wheaton, Kensington, Silver Spring, Glenmont and Aspen Hill, from Get a GREP on WHEATON.',
    }),
    { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } },
  );
