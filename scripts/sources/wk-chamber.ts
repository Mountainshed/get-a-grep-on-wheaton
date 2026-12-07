import { fetchMembershipWorks } from './platforms/membershipworks.ts';
import type { SourceAdapter } from './types.ts';

/**
 * Wheaton & Kensington Chamber of Commerce.
 * wkchamber.org's "Calendar of Events" page embeds a MembershipWorks widget
 * (data-org="33028"), so the events come from MembershipWorks' public API.
 */
export const wkChamber: SourceAdapter = {
  id: 'wk-chamber',
  name: 'Wheaton & Kensington Chamber of Commerce',
  homepage: 'https://www.wkchamber.org/members-calendar/',
  isChamber: true,
  defaultTown: 'Wheaton',
  defaultCategories: ['Networking/Business'],
  priority: 100,
  horizonDays: 180,
  fetchEvents: (ctx) => fetchMembershipWorks(ctx, '33028', 'https://www.wkchamber.org/members-calendar/'),
};
