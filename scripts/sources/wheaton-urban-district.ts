import { fetchCtyCmsSite } from './platforms/ctycms.ts';
import type { SourceAdapter } from './types.ts';

/** Downtown Wheaton: the Wheaton Urban District's calendar on WheatonMD.org. */
export const wheatonUrbanDistrict: SourceAdapter = {
  id: 'wheaton-urban-district',
  name: 'Downtown Wheaton (WheatonMD.org)',
  homepage: 'https://www.wheatonmd.org/events',
  defaultTown: 'Wheaton',
  priority: 80,
  fetchEvents: (ctx) => fetchCtyCmsSite(ctx, { listingUrls: ['https://www.wheatonmd.org/events'] }),
};
