import { fetchCommunico, type CommunicoBranch } from './platforms/communico.ts';
import type { SourceAdapter } from './types.ts';

/**
 * Library branches to include, keyed by Communico location id.
 * Addresses are from montgomerycountymd.gov's library locations page.
 * To add a branch, find its id in the "loc_<id>" checkboxes on
 * https://mcpl.libnet.info/events and add it here.
 */
export const MCPL_BRANCHES: Record<string, CommunicoBranch> = {
  '1778': { name: 'Wheaton Library', town: 'Wheaton', address: '11701 Georgia Ave, Silver Spring, MD 20902' },
  '1766': { name: 'Kensington Park Library', town: 'Kensington', address: '4201 Knowles Avenue, Kensington, MD 20895' },
  '1747': { name: 'Aspen Hill Library', town: 'Aspen Hill', address: '4407 Aspen Hill Rd, Rockville, MD 20853' },
  '1776': {
    name: 'Silver Spring Library (Brig. Gen. Charles E. McGee)',
    town: 'Silver Spring',
    address: '900 Wayne Ave, Silver Spring, MD 20910',
  },
  '1768': { name: 'Long Branch Library', town: 'Silver Spring', address: '8800 Garland Avenue, Silver Spring, MD 20901' },
};

/** Paragraphs MCPL appends to every event description. */
export const MCPL_BOILERPLATE: RegExp[] = [
  /^Library Program Attendance\b/i,
  /^If you plan to attend with a group\b/i,
  /^Accommodation Requests?$/i,
  /^To request an accommodation\b/i,
  /^Don.t have a (library )?card\b/i,
  /^Questions about this program\?/i,
];

export const mcpl: SourceAdapter = {
  id: 'mcpl',
  name: 'Montgomery County Public Libraries',
  homepage: 'https://mcpl.libnet.info/events?l=wheaton%20library',
  defaultTown: 'Wheaton',
  priority: 60,
  // Library calendars are dense (daily storytimes at five branches), so look
  // a month ahead rather than the default two.
  horizonDays: 31,
  fetchEvents: (ctx) =>
    fetchCommunico(ctx, {
      baseUrl: 'https://mcpl.libnet.info',
      branches: MCPL_BRANCHES,
      days: 31,
      boilerplate: MCPL_BOILERPLATE,
    }),
};
