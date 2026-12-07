import { describe, expect, it } from 'vitest';
import { normalizeEvent } from '../../scripts/lib/normalize.ts';
import {
  mwToRawEvent,
  type MwDetail,
  type MwListResponse,
} from '../../scripts/sources/platforms/membershipworks.ts';
import { wkChamber } from '../../scripts/sources/wk-chamber.ts';
import { fixtureJson, iso } from '../helpers.ts';

const BASE = 'https://www.wkchamber.org/members-calendar/';

describe('MembershipWorks (Chamber)', () => {
  const list = fixtureJson<MwListResponse>('wk-chamber/events-list.json');
  // fetchMembershipWorks merges each list entry with its detail record.
  const detail: MwDetail = {
    ...list.evt!.find((e) => e.eid === '6af3c4a6920f6bca5d026f53')!,
    ...fixtureJson<MwDetail>('wk-chamber/event-detail.json'),
  };

  it('parses a timed event with its address and link', () => {
    const raw = mwToRawEvent(detail, BASE);
    expect(raw.title).toBe('28th Annual Angels for Children Toy Drive Kick off Celebration.');
    expect(raw.allDay).toBe(false);
    expect(iso(raw.start)).toBe('2026-12-01T17:30:00-05:00');
    expect(iso(raw.end)).toBe('2026-12-01T20:00:00-05:00');
    expect(raw.venueName).toBe('District Bistro');
    expect(raw.address).toBe('11230 Grandview Avenue, Wheaton, MD 20902');
    expect(raw.url).toBe(
      `${BASE}#!event/2026/12/1/28th-annual-angels-for-children-toy-drive-kick-off-celebration`,
    );
    expect(raw.description).toContain('Angels for Children');
  });

  it('treats a date-only listing as an all-day, multi-day event', () => {
    const holiday = list.evt!.find((e) => e.ttl === 'Holiday on Duty')!;
    const raw = mwToRawEvent(holiday, BASE);
    expect(raw.allDay).toBe(true);
    expect(raw.start.toISODate()).toBe('2026-11-11');
    expect(raw.end?.toISODate()).toBe('2026-12-25');
  });

  it('normalizes into a featured Chamber event', () => {
    const event = normalizeEvent(mwToRawEvent(detail, BASE), wkChamber, '2026-12-07T15:30:00-05:00')!;
    expect(event.is_chamber_event).toBe(true);
    expect(event.source_name).toBe('Wheaton & Kensington Chamber of Commerce');
    expect(event.town).toBe('Wheaton');
    expect(event.categories).toContain('Networking/Business');
    expect(event.description).not.toMatch(/<[a-z]/i);
    expect(event.id).toMatch(/^[0-9a-f]{16}$/);
  });
});
