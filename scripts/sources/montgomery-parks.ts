import { fetchParksFacilities, type ParksFacility } from './platforms/mncppc-parks.ts';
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
];

export const montgomeryParks: SourceAdapter = {
  id: 'montgomery-parks',
  name: 'Montgomery Parks',
  homepage: 'https://montgomeryparks.org/events/',
  defaultTown: 'Wheaton',
  defaultCategories: ['Outdoors/Parks'],
  priority: 70,
  timeoutMs: 5 * 60_000,
  fetchEvents: (ctx) => fetchParksFacilities(ctx, WHEATON_FACILITIES),
};
