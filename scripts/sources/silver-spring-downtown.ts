import { fetchCtyCmsSite } from './platforms/ctycms.ts';
import type { SourceAdapter } from './types.ts';

/**
 * Downtown Silver Spring's community calendar. Same CMS as WheatonMD.org,
 * so it reuses the ctycms parser.
 */
export const silverSpringDowntown: SourceAdapter = {
  id: 'silver-spring-downtown',
  name: 'Downtown Silver Spring',
  homepage: 'https://silverspringdowntown.com/events/calendar',
  defaultTown: 'Silver Spring',
  priority: 50,
  horizonDays: 45,
  timeoutMs: 8 * 60_000,
  fetchEvents: (ctx) =>
    fetchCtyCmsSite(ctx, {
      listingUrls: ['https://silverspringdowntown.com/events/calendar'],
      maxDetailPages: 120,
    }),
};
