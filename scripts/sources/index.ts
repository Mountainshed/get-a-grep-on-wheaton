/**
 * Every event source the sync knows about. To add one, write an adapter
 * (see docs/adding-a-source.md) and add it to this list. To pause one
 * without deleting it, set `enabled: false` on the adapter.
 */
import { kensington } from './kensington.ts';
import { mcpl } from './mcpl.ts';
import { montgomeryParks } from './montgomery-parks.ts';
import { silverSpringDowntown } from './silver-spring-downtown.ts';
import type { SourceAdapter } from './types.ts';
import { wheatonUrbanDistrict } from './wheaton-urban-district.ts';
import { wkChamber } from './wk-chamber.ts';

export const SOURCES: SourceAdapter[] = [
  wkChamber,
  wheatonUrbanDistrict,
  montgomeryParks,
  mcpl,
  kensington,
  silverSpringDowntown,
];
