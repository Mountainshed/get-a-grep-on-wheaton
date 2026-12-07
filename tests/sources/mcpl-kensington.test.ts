import { describe, expect, it } from 'vitest';
import { normalizeEvent } from '../../scripts/lib/normalize.ts';
import { kensington } from '../../scripts/sources/kensington.ts';
import { MCPL_BOILERPLATE, MCPL_BRANCHES, mcpl } from '../../scripts/sources/mcpl.ts';
import { communicoToRaw, type CommunicoEvent } from '../../scripts/sources/platforms/communico.ts';
import { parseJsonLdEvents, schemaEventToRaw } from '../../scripts/sources/platforms/schema-org.ts';
import type { RawEvent } from '../../scripts/sources/types.ts';
import { fixture, fixtureJson, iso } from '../helpers.ts';

const SEEN = '2026-12-07T15:30:00-05:00';

describe('Communico (library)', () => {
  const data = fixtureJson<CommunicoEvent[]>('mcpl/eventcaldata.json');

  it('parses a Wheaton storytime', () => {
    const source = data.find((e) => e.title === 'Family Storytime at Wheaton Library - In-person')!;
    const raw = communicoToRaw(source, MCPL_BRANCHES)!;
    expect(iso(raw.start)).toBe('2026-12-07T13:30:00-05:00');
    expect(iso(raw.end)).toBe('2026-12-07T14:00:00-05:00');
    expect(raw.venueName).toBe('Wheaton Library');
    expect(raw.town).toBe('Wheaton');
    expect(raw.isFree).toBe(true);
    expect(raw.url).toBe('https://mcpl.libnet.info/event/16862621');

    const event = normalizeEvent(raw, mcpl, SEEN)!;
    expect(event.categories).toEqual(expect.arrayContaining(['Family & Kids', 'Free']));
    expect(event.address).toBe('11701 Georgia Ave, Silver Spring, MD 20902');
  });

  it('strips the attendance boilerplate so adult programs are not tagged as kids events', () => {
    const source = data.find((e) => e.title === 'Mah Jongg Mondays at Kensington')!;
    const raw = communicoToRaw(source, MCPL_BRANCHES, MCPL_BOILERPLATE)!;
    expect(raw.description).toContain('tile-based game');
    expect(raw.description).not.toMatch(/Library Program Attendance|Accommodation/);
    const event = normalizeEvent(raw, mcpl, SEEN)!;
    expect(event.categories).not.toContain('Family & Kids');
    expect(event.town).toBe('Kensington');
  });

  it('places each branch in its own town', () => {
    const towns = new Set(
      data.map((e) => communicoToRaw(e, MCPL_BRANCHES)?.town).filter(Boolean),
    );
    expect(towns).toEqual(new Set(['Wheaton', 'Kensington', 'Aspen Hill', 'Silver Spring']));
  });

  it('skips private and canceled events', () => {
    const base = data[0];
    expect(communicoToRaw({ ...base, private_event: '1' }, MCPL_BRANCHES)).toBeNull();
    expect(communicoToRaw({ ...base, changed: 'cancelled', changed_reason: 'Cancelled' }, MCPL_BRANCHES)).toBeNull();
  });
});

describe('schema.org JSON-LD (Kensington)', () => {
  const events = parseJsonLdEvents(fixture('kensington/month-2026-12.html'));
  const raws = events.map((e) => schemaEventToRaw(e)).filter((e): e is RawEvent => e !== null);

  it('finds every event in the page', () => {
    expect(events).toHaveLength(41);
    // One listing has no title; it is dropped.
    expect(raws).toHaveLength(40);
  });

  it('decodes titles and builds addresses', () => {
    const light = raws.find((r) => r.title === '6th Annual Light Up KTown')!;
    expect(iso(light.start)).toBe('2026-12-04T18:00:00-05:00');
    expect(light.venueName).toBe('Howard Avenue Park');
    expect(light.address).toBe('3701 Howard Avenue, Kensington, MD');
    expect(raws.some((r) => r.title === 'Kensington Farmers’ Market')).toBe(true);
  });

  it('trusts the wall-clock time when the offset is wrong', () => {
    // The site labels the 9 AM market "+00:00"; visitors see 9:00 AM.
    const market = raws.find((r) => r.title === 'Kensington Farmers’ Market')!;
    expect(iso(market.start)).toBe('2026-12-05T09:00:00-05:00');
  });

  it('drops postponed events during normalization', () => {
    const postponed = raws.filter((r) => /POSTPONED/.test(r.title));
    expect(postponed.length).toBeGreaterThan(0);
    expect(postponed.map((r) => normalizeEvent(r, kensington, SEEN))).toEqual(postponed.map(() => null));
  });

  it('normalizes into Kensington events', () => {
    const council = raws.find((r) => r.title === 'Town Council Meeting')!;
    const event = normalizeEvent(council, kensington, SEEN)!;
    expect(event.town).toBe('Kensington');
    expect(event.categories).toContain('Civic');
  });
});
