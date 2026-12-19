/**
 * Regression tests for the December 2026 QA audit (docs/qa-audit-prompt.md).
 * Each block names the finding it guards.
 */
import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import type { GrepEvent } from '../../src/lib/event.ts';
import { ZONE, parseClosedDates, parseOpeningTime, parseShowtimes } from '../../scripts/lib/dates.ts';
import { dedupeRuns } from '../../scripts/lib/dedupe.ts';
import { ageHints } from '../../scripts/sources/platforms/mncppc-parks.ts';
import { DEFAULT_FILTERS, MAX_QUERY_LENGTH, filterEvents, matchSnippet, parseFilters } from '../../src/lib/filters.ts';
import { buildEventIcs } from '../../src/lib/ics.ts';
import {
  formatClosedDates,
  formatDailyHours,
  formatWhen,
  isOpenAt,
  isOpenBetween,
  isOpenOn,
} from '../../src/lib/time.ts';
import { eventsOnDay } from '../../src/lib/view.ts';
import { mapUrl } from '../../src/components/EventDetail.tsx';
import { UI } from '../../src/i18n/ui.ts';

const plain = (text: string) => text.replace(/ /g, ' ');

function event(overrides: Partial<GrepEvent>): GrepEvent {
  return {
    id: 'x',
    title: 'Something',
    description: '',
    start_date: '2026-12-07T10:00:00-05:00',
    end_date: null,
    all_day: false,
    timezone: 'America/New_York',
    venue_name: null,
    address: null,
    town: 'Wheaton',
    source_id: 'a',
    source_name: 'A',
    source_url: 'https://example.org/a',
    is_chamber_event: false,
    categories: [],
    is_free: false,
    image_url: null,
    last_seen_at: '2026-12-07T15:30:00-05:00',
    ...overrides,
  };
}

/** Garden of Lights: nightly from 5 PM, closed Dec 24 and 25. */
const lights = event({
  id: 'lights',
  title: 'Garden of Lights',
  all_day: true,
  start_date: '2026-11-20T00:00:00-05:00',
  end_date: '2027-01-03T00:00:00-05:00',
  daily_hours: { start: '17:00', end: null },
  closed_dates: ['2026-12-24', '2026-12-25'],
});

/** A class that meets 8 AM to 4 PM every day of its run. */
const culinary = event({
  id: 'culinary',
  title: 'Culinary Boot Camp',
  all_day: true,
  start_date: '2026-12-01T00:00:00-05:00',
  end_date: '2026-12-20T00:00:00-05:00',
  daily_hours: { start: '08:00', end: '16:00' },
});

/** A run with no hours at all. */
const exhibit = event({
  id: 'exhibit',
  title: 'Winter Exhibit',
  all_day: true,
  start_date: '2026-12-01T00:00:00-05:00',
  end_date: '2026-12-31T00:00:00-05:00',
});

const eastern = (wall: string) => DateTime.fromISO(wall, { zone: ZONE }).toJSDate();

describe('QA-001: runs keep their daily hours and closed days', () => {
  it('knows which days a run is closed', () => {
    expect(isOpenOn(lights, '2026-12-23')).toBe(true);
    expect(isOpenOn(lights, '2026-12-24')).toBe(false);
    expect(isOpenOn(lights, '2027-01-04')).toBe(false);
    expect(isOpenBetween(lights, '2026-12-24', '2026-12-25')).toBe(false);
    expect(isOpenBetween(lights, '2026-12-24', '2026-12-26')).toBe(true);
  });

  it('is open now only during its hours', () => {
    expect(isOpenAt(culinary, eastern('2026-12-07T15:30'))).toBe(true);
    expect(isOpenAt(culinary, eastern('2026-12-07T21:00'))).toBe(false);
    expect(isOpenAt(culinary, eastern('2026-12-07T07:59'))).toBe(false);
    // Only the opening time is known: open for three hours after it.
    expect(isOpenAt(lights, eastern('2026-12-07T18:00'))).toBe(true);
    expect(isOpenAt(lights, eastern('2026-12-07T20:30'))).toBe(false);
    expect(isOpenAt(lights, eastern('2026-12-24T18:00'))).toBe(false);
    // No hours: never "happening now".
    expect(isOpenAt(exhibit, eastern('2026-12-07T15:30'))).toBe(false);
  });

  it('applies the hours to Happening now, Tonight and date ranges', () => {
    const all = [lights, culinary, exhibit];
    const ids = (when: 'now' | 'tonight', at: string) =>
      filterEvents(all, { ...DEFAULT_FILTERS, when }, eastern(at)).map((e) => e.id);
    expect(ids('now', '2026-12-07T15:30')).toEqual(['culinary']);
    expect(ids('now', '2026-12-07T21:30')).toEqual([]);
    expect(ids('tonight', '2026-12-07T15:30')).toEqual(['lights']);
    const today = (at: string) => filterEvents(all, { ...DEFAULT_FILTERS, when: 'today' }, eastern(at)).map((e) => e.id);
    expect(today('2026-12-23T12:00')).toEqual(['lights', 'exhibit']);
    // Garden of Lights is closed on Christmas Eve.
    expect(today('2026-12-24T12:00')).toEqual(['exhibit']);
  });

  it('leaves a run out of the week view on its closed days', () => {
    expect(eventsOnDay([lights], '2026-12-23').running).toHaveLength(1);
    expect(eventsOnDay([lights], '2026-12-24').running).toHaveLength(0);
  });

  it('describes the hours and closed days', () => {
    expect(formatDailyHours(culinary)).toBe('8 AM – 4 PM daily');
    expect(formatDailyHours({ daily_hours: { start: '12:00', end: '22:00' } })).toBe('12 – 10 PM daily');
    expect(formatDailyHours(lights)).toBe('from 5 PM daily');
    expect(plain(formatDailyHours(lights, 'es')!)).toBe('desde las 5:00 p. m. a diario');
    expect(formatDailyHours(exhibit)).toBeNull();
    const closed = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-12-24', '2026-12-25', '2027-01-01'];
    expect(formatClosedDates(closed)).toBe('Nov 23–26, Dec 24–25, Jan 1');
    expect(formatWhen(culinary)).toContain('8 AM – 4 PM daily');
  });

  it('writes one calendar entry per open day', () => {
    const ics = buildEventIcs(lights, { siteUrl: 'https://example.org' });
    expect(ics).toContain('DTSTART;TZID=America/New_York:20261120T170000');
    expect(ics).toContain('RRULE:FREQ=DAILY;COUNT=45');
    expect(ics).toContain('EXDATE;TZID=America/New_York:20261224T170000,20261225T170000');

    const noHours = buildEventIcs({ ...lights, daily_hours: undefined }, { siteUrl: 'https://example.org' });
    expect(noHours).toContain('DTSTART;VALUE=DATE:20261120');
    expect(noHours).toContain('EXDATE;VALUE=DATE:20261224,20261225');

    const unknown = buildEventIcs(exhibit, { siteUrl: 'https://example.org' });
    expect(unknown).toContain('Days and times vary');
    expect(unknown).not.toContain('RRULE');
  });

  describe('reading the source text', () => {
    const first = DateTime.fromISO('2026-11-20', { zone: ZONE });
    const last = DateTime.fromISO('2027-01-03', { zone: ZONE });

    it('finds performance times inside the run', () => {
      const shows = parseShowtimes(
        'Performances Dec 5 at 2 PM and 7 PM, December 6th at 1 p.m., Jan 2 at 6:30pm. Feb 1 at 3 PM is a benefit.',
        first,
        last,
      );
      expect(shows.map((s) => s.toFormat("yyyy-MM-dd'T'HH:mm"))).toEqual([
        '2026-12-05T14:00',
        '2026-12-05T19:00',
        '2026-12-06T13:00',
        '2027-01-02T18:30',
      ]);
    });

    it('finds closed days, across the new year', () => {
      expect(parseClosedDates('Closed November 23-26, December 24-25, and January 1.', first, last)).toEqual([
        '2026-11-23',
        '2026-11-24',
        '2026-11-25',
        '2026-11-26',
        '2026-12-24',
        '2026-12-25',
        '2027-01-01',
      ]);
      expect(parseClosedDates('The garden is closed on Dec 24 and 25.', first, last)).toEqual([
        '2026-12-24',
        '2026-12-25',
      ]);
      expect(parseClosedDates('Open every night.', first, last)).toEqual([]);
    });

    it('finds the opening time', () => {
      expect(parseOpeningTime('Open nightly starting at 5 p.m.')).toEqual({ hour: 17, minute: 0 });
      expect(parseOpeningTime('The doors open at 10am.')).toEqual({ hour: 10, minute: 0 });
      expect(parseOpeningTime('A fun night out.')).toBeNull();
    });
  });
});

describe('QA-007: one source listing the same run twice', () => {
  const run = (overrides: Partial<GrepEvent>) =>
    event({ all_day: true, start_date: '2026-12-01T00:00:00-05:00', end_date: '2026-12-20T00:00:00-05:00', ...overrides });

  it('keeps one of two runs whose titles match', () => {
    const kept = dedupeRuns([
      run({ id: 'long', title: 'The Real Housewives (Live Players) at the Fillmore', description: 'Longer description here.', categories: ['Arts & Culture'] }),
      run({ id: 'short', title: 'The Real Housewives at the Fillmore', categories: ['Free'] }),
    ]);
    expect(kept.map((e) => e.id)).toEqual(['long']);
    expect(kept[0].categories).toEqual(expect.arrayContaining(['Arts & Culture', 'Free']));
  });

  it('drops a run when the same source lists its performances', () => {
    const kept = dedupeRuns([
      run({ id: 'run', title: 'A Christmas Carol' }),
      event({ id: 'show-1', title: 'A Christmas Carol', start_date: '2026-12-05T19:00:00-05:00' }),
      event({ id: 'show-2', title: 'A Christmas Carol', start_date: '2026-12-06T14:00:00-05:00' }),
    ]);
    expect(kept.map((e) => e.id)).toEqual(['show-1', 'show-2']);
  });

  it('keeps runs from other sources and runs with hours', () => {
    const shows = [
      event({ id: 'show-1', title: 'Skating', start_date: '2026-12-05T19:00:00-05:00' }),
      event({ id: 'show-2', title: 'Skating', start_date: '2026-12-06T14:00:00-05:00' }),
    ];
    expect(dedupeRuns([run({ id: 'other', title: 'Skating', source_id: 'b' }), ...shows])).toHaveLength(3);
    expect(dedupeRuns([run({ id: 'hours', title: 'Skating', daily_hours: { start: '12:00', end: '22:00' } }), ...shows])).toHaveLength(3);
  });
});

describe('QA-009: age ranges', () => {
  it.each([
    ['Ages 3 to 5', ['Kids']],
    ['Ages 13-17', ['Teens']],
    ['Ages 10 - 15', ['Kids', 'Teens']],
    ['Ages 18 and up', ['Adults']],
    ['Ages 5+', []],
    ['All ages', []],
    [null, []],
  ])('%s', (text, expected) => {
    expect(ageHints(text)).toEqual(expected);
  });
});

describe('QA-004: search length', () => {
  it('caps the query at the same length the input allows', () => {
    expect(parseFilters(`?q=${'a'.repeat(MAX_QUERY_LENGTH + 50)}`).q).toHaveLength(MAX_QUERY_LENGTH);
  });
});

describe('QA-008: map links', () => {
  it('searches the county, not "Nearby, MD", when only a venue is known', () => {
    const url = mapUrl({ address: null, venue_name: 'Brookside Gardens', town: 'Nearby' })!;
    expect(decodeURIComponent(url)).toContain('Brookside Gardens, Montgomery County, MD');
    expect(mapUrl({ address: null, venue_name: null, town: 'Wheaton' })).toBeNull();
  });
});

describe('QA-011: plurals', () => {
  it('agrees with the count in both languages', () => {
    expect(UI.en.explorer.count(1, 'match')).toBe('event matches');
    expect(UI.en.explorer.count(2, 'match')).toBe('events match');
    expect(UI.en.explorer.tabBadge(1)).toBe(' event');
    expect(UI.en.explorer.tabBadge(3)).toBe(' events');
    expect(UI.es.explorer.tabBadge(1)).toBe(' evento');
    expect(UI.es.explorer.activeSuffix(1)).toBe(' filtro activo');
    expect(UI.es.explorer.activeSuffix(2)).toBe(' filtros activos');
  });
});

describe('search results show why they matched', () => {
  const description = 'A gentle class for every level, held in the garden.\nInstructor: Tanory Ateek. Bring a mat.';
  it('quotes the description only when the title and place do not have the word', () => {
    expect(matchSnippet(description, 'Yoga · Wheaton', ['instructor'])).toBe('…held in the garden. Instructor: Tanory Ateek. Bring a mat.');
    expect(matchSnippet(description, 'Yoga · Wheaton', ['yoga'])).toBeNull();
    expect(matchSnippet(description, 'Yoga · Wheaton', ['skating'])).toBeNull();
    expect(matchSnippet(description, 'Yoga · Wheaton', [])).toBeNull();
  });
});
