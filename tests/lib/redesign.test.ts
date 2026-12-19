/** The December 2026 redesign: tidier data, reading order, and the highlight cards. */
import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { dedupeAcrossSources, dedupeSameSlot } from '../../scripts/lib/dedupe.ts';
import { cleanTitle, dropRepeatedPrefix, eventId, normalizeEvent } from '../../scripts/lib/normalize.ts';
import { inferTown } from '../../scripts/lib/towns.ts';
import type { GrepEvent } from '../../src/lib/event.ts';
import { featuredTime, groupEvents, pickHighlights } from '../../src/lib/highlights.ts';
import { placeName } from '../../src/lib/place.ts';
import { formatSyncShort } from '../../src/lib/time.ts';
import { eventsOnDay } from '../../src/lib/view.ts';

function event(overrides: Partial<GrepEvent>): GrepEvent {
  return {
    id: 'x',
    title: 'Something',
    description: '',
    start_date: '2026-12-19T10:30:00-05:00',
    end_date: null,
    all_day: false,
    timezone: 'America/New_York',
    venue_name: 'Wheaton Library',
    address: null,
    town: 'Wheaton',
    source_id: 'mcpl',
    source_name: 'Libraries',
    source_url: 'https://example.org/e',
    is_chamber_event: false,
    categories: [],
    is_free: false,
    image_url: null,
    last_seen_at: '2026-12-18T20:55:00-05:00',
    ...overrides,
  };
}
const ids = (events: Array<{ id: string }>) => events.map((e) => e.id);

describe('one event posted twice', () => {
  const ampersand = event({
    id: 'a',
    title: '108 Sun Salutations: Yoga & Wine Tasting at The Urban Winery',
    venue_name: 'The Urban Winery, 2315 Stewart Ave, Silver Spring, MD 20910',
    town: 'Silver Spring',
    categories: ['Outdoors/Parks'],
  });
  const spelledOut = event({
    id: 'b',
    title: '108 Sun Salutations: Yoga and Wine Tasting at The Urban Winery',
    venue_name: 'The Urban Winery, 2315 Stewart Avenue, Silver Spring, MD 20910',
    town: 'Silver Spring',
    end_date: '2026-12-19T12:30:00-05:00',
    categories: ['Arts & Culture'],
  });

  it('is kept once, as the copy that says when it ends, with both sets of categories', () => {
    for (const order of [
      [ampersand, spelledOut],
      [spelledOut, ampersand],
    ]) {
      const [only, ...rest] = dedupeSameSlot(order);
      expect(rest).toEqual([]);
      expect(only.id).toBe('b');
      expect(only.categories).toEqual(['Outdoors/Parks', 'Arts & Culture']);
    }
  });

  it('stays two when the place or the time differs', () => {
    const elsewhere = { ...spelledOut, id: 'c', venue_name: 'Locavino' };
    const later = { ...spelledOut, id: 'd', start_date: '2026-12-19T14:30:00-05:00' };
    expect(dedupeSameSlot([ampersand, elsewhere, later])).toHaveLength(3);
    expect(dedupeAcrossSources([ampersand, elsewhere], () => 0)).toHaveLength(2);
  });
});

describe('titles', () => {
  it('drops a repeated prefix, however often it repeats', () => {
    expect(dropRepeatedPrefix('Crafty Little Naturalist: Crafty Little Naturalist: Pinecones')).toBe(
      'Crafty Little Naturalist: Pinecones',
    );
    expect(dropRepeatedPrefix('Yoga: yoga: Yoga: Beginners')).toBe('Yoga: Beginners');
    expect(dropRepeatedPrefix('Storytime: Winter: Snow')).toBe('Storytime: Winter: Snow');
  });

  it('keeps the id of the title as posted, so saved events and links still work', () => {
    const posted = 'Crafty Little Naturalist: Crafty Little Naturalist: Pinecones';
    const start = DateTime.fromISO('2026-12-20T10:00:00', { zone: 'America/New_York' });
    const result = normalizeEvent(
      { title: posted, start, url: 'https://example.org/e' },
      { id: 'parks', name: 'Parks' },
      '2026-12-18T20:55:00-05:00',
    );
    expect(result?.title).toBe('Crafty Little Naturalist: Pinecones');
    expect(result?.id).toBe(eventId('parks', cleanTitle(posted), start));
  });
});

describe('places', () => {
  it.each([
    ['The Urban Winery, 2315 Stewart Ave, Silver Spring, MD 20910', 'Silver Spring', 'The Urban Winery'],
    ['Takoma Bev Co - 6917 Laurel Ave, Takoma Park, MD 20912', 'Nearby', 'Takoma Bev Co'],
    ['Church of the Ascension 633 Sligo Avenue, Silver Spring, MD 20910', 'Silver Spring', 'Church of the Ascension'],
    ['VFW Post 350, 6420 Orchard Ave, Takoma Park, MD 20912', 'Nearby', 'VFW Post 350'],
    ['Wheaton Library', 'Wheaton', 'Wheaton Library'],
    ['Flinn Park, Kensington', 'Kensington', 'Flinn Park'],
    ['Silver Spring Library (Brig. Gen. Charles E. McGee)', 'Silver Spring', 'Silver Spring Library (Brig. Gen. Charles E. McGee)'],
  ])('shortens %s', (venue, town, expected) => {
    expect(placeName(venue, town)).toBe(expected);
  });

  it('is nothing when there is only an address', () => {
    expect(placeName('2315 Stewart Ave, Silver Spring, MD 20910', 'Silver Spring')).toBeNull();
    expect(placeName(null, 'Wheaton')).toBeNull();
  });

  it('does not put Takoma Park in Silver Spring', () => {
    expect(inferTown({ venueName: 'VFW Post 350, 6420 Orchard Ave, Takoma Park, MD 20912' }, 'Silver Spring')).toBe('Nearby');
    expect(inferTown({ venueName: 'Quarry House Tavern' }, 'Silver Spring')).toBe('Silver Spring');
  });
});

describe('reading order', () => {
  const run = event({ id: 'run', all_day: true, start_date: '2026-12-19T00:00:00-05:00', end_date: '2026-12-24T00:00:00-05:00' });
  const older = event({ ...run, id: 'older', start_date: '2026-11-20T00:00:00-05:00' });
  const allDay = event({ id: 'all-day', all_day: true, start_date: '2026-12-19T00:00:00-05:00' });
  const morning = event({ id: 'morning' });
  const tomorrow = event({ id: 'tomorrow', start_date: '2026-12-20T09:00:00-05:00' });
  const nextRun = event({ ...run, id: 'next-run', start_date: '2026-12-20T00:00:00-05:00' });

  it('puts timed events first, and runs already open in their own group', () => {
    const { days, ongoing } = groupEvents([older, run, allDay, morning, nextRun, tomorrow], '2026-12-19');
    expect(ids(ongoing)).toEqual(['older', 'run']);
    expect(days.map((d) => [d.key, ids(d.events)])).toEqual([
      ['2026-12-19', ['morning', 'all-day']],
      ['2026-12-20', ['tomorrow', 'next-run']],
    ]);
  });

  it('puts timed events first in the week view too', () => {
    expect(ids(eventsOnDay([allDay, run, morning], '2026-12-19').starting)).toEqual(['morning', 'all-day', 'run']);
  });
});

describe('highlight cards', () => {
  const now = new Date('2026-12-19T08:00:00-05:00');
  const chamber = event({ id: 'chamber', is_chamber_event: true, start_date: '2026-12-22T18:00:00-05:00' });
  const lights = event({
    id: 'lights',
    all_day: true,
    start_date: '2026-11-20T00:00:00-05:00',
    end_date: '2027-01-03T00:00:00-05:00',
    daily_hours: { start: '17:00', end: null },
  });
  const films = event({ ...lights, id: 'films', town: 'Silver Spring', daily_hours: undefined });
  const weekly = event({ id: 'class', title: 'English Conversation Group', is_free: true });
  const market = event({ id: 'market', title: 'Kensington Farmers’ Market', town: 'Kensington', start_date: '2026-12-19T09:00:00-05:00' });

  it('picks the next Chamber event, the best-known run, and a crowd event over a weekly class', () => {
    const picks = pickHighlights([films, lights, weekly, market, chamber], now);
    expect(picks.chamber?.id).toBe('chamber');
    expect(picks.ongoing?.id).toBe('lights');
    expect(picks.featured?.id).toBe('market');
    expect(featuredTime(picks.featured!, now)).toBe('morning');
  });

  it('features tomorrow once nothing is left today, and skips a run on its closed day', () => {
    const tomorrow = event({ id: 'tomorrow', start_date: '2026-12-20T19:00:00-05:00' });
    const closed = { ...lights, closed_dates: ['2026-12-19'] };
    const picks = pickHighlights([closed, market, tomorrow], new Date('2026-12-19T22:00:00-05:00'));
    expect(picks.ongoing).toBeNull();
    expect(picks.featured?.id).toBe('tomorrow');
    expect(featuredTime(picks.featured!, now)).toBe('later');
  });

  it('copes with nothing to show', () => {
    expect(pickHighlights([], now)).toEqual({ chamber: null, ongoing: null, featured: null });
  });
});

describe('last sync in the header', () => {
  it('adds the date once it was not today', () => {
    const iso = '2026-12-18T20:55:12-05:00';
    expect(formatSyncShort(iso, new Date('2026-12-18T22:00:00-05:00'))).toBe('8:55 PM');
    expect(formatSyncShort(iso, new Date('2026-12-19T07:00:00-05:00'))).toBe('Dec 18, 8:55 PM');
    expect(formatSyncShort(iso, new Date('2026-12-19T07:00:00-05:00'), 'es').replace(/\s/g, ' ')).toBe('18 dic, 8:55 p. m.');
  });
});
