import { fetchParksFacilities, fetchParksSeasons, type ParksFacility, type ParksSeason } from './platforms/mncppc-parks.ts';
import type { SourceAdapter } from './types.ts';

/** Wheaton-area parks and facilities. Addresses are from each facility's own page. */
export const WHEATON_FACILITIES: ParksFacility[] = [
  {
    name: 'Wheaton Regional Park',
    url: 'https://montgomeryparks.org/parks-and-trails/wheaton-regional-park/',
    address: '2000 Shorefield Road, Wheaton, MD 20902',
    town: 'Wheaton',
  },
  {
    name: 'Brookside Gardens',
    url: 'https://montgomeryparks.org/parks-and-trails/brookside-gardens/',
    address: '1800 Glenallan Avenue, Wheaton, MD 20902',
    town: 'Wheaton',
  },
  {
    name: 'Brookside Nature Center',
    url: 'https://montgomeryparks.org/parks-and-trails/brookside-nature-center/',
    address: '1400 Glenallan Avenue, Wheaton, MD 20902',
    town: 'Wheaton',
  },
  {
    name: 'Wheaton Ice Arena',
    url: 'https://montgomeryparks.org/parks-and-trails/wheaton-ice-arena/',
    address: '11717 Orebaugh Avenue, Wheaton, MD 20902',
    town: 'Wheaton',
  },
  {
    name: 'Wheaton Sports Pavilion',
    url: 'https://montgomeryparks.org/parks-and-trails/wheaton-regional-park/wheaton-sports-pavilion/',
    address: '11751 Orebaugh Avenue, Wheaton, MD 20902',
    town: 'Wheaton',
  },
  {
    name: 'Wheaton Indoor Tennis',
    url: 'https://montgomeryparks.org/parks-and-trails/wheaton-indoor-tennis/',
    address: null,
    town: 'Wheaton',
  },
  // Special-event pages list things the main pages may not (Garden of Lights,
  // ice shows). Events listed on both pages are fetched once.
  {
    name: 'Brookside Gardens',
    url: 'https://montgomeryparks.org/parks-and-trails/brookside-gardens/special-events/',
    address: '1800 Glenallan Avenue, Wheaton, MD 20902',
    town: 'Wheaton',
  },
  {
    name: 'Wheaton Ice Arena',
    url: 'https://montgomeryparks.org/parks-and-trails/wheaton-ice-arena/special-events/',
    address: '11717 Orebaugh Avenue, Wheaton, MD 20902',
    town: 'Wheaton',
  },
  // Added December 2026: every park page in the five towns was checked, and
  // these are the ones that list events. (Glenmont's parks list none.)
  {
    name: 'Wheaton Claridge Park',
    url: 'https://montgomeryparks.org/parks-and-trails/wheaton-claridge-park/',
    address: null,
    town: 'Wheaton',
  },
  {
    name: 'Woodside Park',
    url: 'https://montgomeryparks.org/parks-and-trails/woodside-park/',
    address: null,
    town: 'Silver Spring',
  },
  {
    name: 'Sligo Avenue Neighborhood Park',
    url: 'https://montgomeryparks.org/parks-and-trails/sligo-avenue-neighborhood-park/',
    address: null,
    town: 'Silver Spring',
  },
  {
    name: 'Sligo Creek Stream Valley Park',
    url: 'https://montgomeryparks.org/parks-and-trails/sligo-creek-stream-valley-park/',
    address: null,
    town: 'Silver Spring',
  },
  // Rock Creek Regional Park borders Aspen Hill but has Rockville addresses,
  // so its events are labeled "Nearby".
  {
    name: 'Meadowside Nature Center',
    url: 'https://montgomeryparks.org/parks-and-trails/rock-creek-regional-park/meadowside-nature-center/',
    address: '5100 Meadowside Lane, Rockville, MD 20855',
    town: 'Nearby',
  },
  {
    name: 'Rock Creek Regional Park',
    url: 'https://montgomeryparks.org/parks-and-trails/rock-creek-regional-park/',
    address: null,
    town: 'Nearby',
  },
];

/** Seasonal attractions that have a page with season dates but no event listings. */
export const PARKS_SEASONS: ParksSeason[] = [
  {
    title: 'Garden of Lights at Brookside Gardens',
    url: 'https://montgomeryparks.org/parks-and-trails/brookside-gardens/special-events/garden-of-lights/',
    description:
      "Brookside Gardens' annual winter light show: an evening walk through the gardens lit up for the season. Timed-entry tickets; closed on some dates. See the event page for tickets, hours and closures.",
    venueName: 'Brookside Gardens',
    address: '1800 Glenallan Avenue, Wheaton, MD 20902',
    town: 'Wheaton',
    categoryHints: ['Nature & Outdoors', 'Family', 'Holiday lights'],
    isFree: false,
  },
];

export const montgomeryParks: SourceAdapter = {
  id: 'montgomery-parks',
  name: 'Montgomery Parks',
  homepage: 'https://montgomeryparks.org/events/',
  defaultTown: 'Wheaton',
  defaultCategories: ['Outdoors/Parks'],
  priority: 70,
  timeoutMs: 5 * 60_000,
  fetchEvents: async (ctx) => [
    ...(await fetchParksFacilities(ctx, WHEATON_FACILITIES)),
    ...(await fetchParksSeasons(ctx, PARKS_SEASONS)),
  ],
};
