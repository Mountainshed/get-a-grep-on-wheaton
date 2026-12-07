import type { APIRoute } from 'astro';
import { getChamberEvents, siteUrl } from '../lib/data';
import { buildCalendar } from '../lib/ics';

/** Subscribable calendar of Wheaton & Kensington Chamber of Commerce events only. */
export const GET: APIRoute = ({ site }) =>
  new Response(
    buildCalendar(getChamberEvents(), {
      siteUrl: siteUrl(site),
      calendarName: 'Wheaton & Kensington Chamber events',
      calendarDescription: 'Wheaton & Kensington Chamber of Commerce events, from Get a GREP on WHEATON.',
    }),
    { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } },
  );
