import { describe, expect, it } from 'vitest';
import { normalizeEvent } from '../../scripts/lib/normalize.ts';
import {
  ctyCmsToRawEvents,
  parseCtyCmsDetail,
  parseCtyCmsListing,
  splitLocation,
} from '../../scripts/sources/platforms/ctycms.ts';
import { wheatonUrbanDistrict } from '../../scripts/sources/wheaton-urban-district.ts';
import { fixture, iso, windowAround } from '../helpers.ts';

describe('ctycms listings', () => {
  it('finds WheatonMD event pages', () => {
    const urls = parseCtyCmsListing(fixture('ctycms/wheatonmd-events.html'), 'https://www.wheatonmd.org/events');
    expect(urls).toEqual([
      'https://www.wheatonmd.org/do/thats-house-true-school-jam-sessions',
      'https://www.wheatonmd.org/do/social-game-night-series',
    ]);
  });

  it('finds Silver Spring event cards', () => {
    const urls = parseCtyCmsListing(
      fixture('ctycms/silverspring-calendar.html'),
      'https://silverspringdowntown.com/events/calendar',
    );
    expect(urls.length).toBeGreaterThan(50);
    expect(urls).toContain('https://silverspringdowntown.com/do/adobe-after-effects');
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe('ctycms detail pages', () => {
  const url = 'https://www.wheatonmd.org/do/thats-house-true-school-jam-sessions';

  it('parses a single late-night event', () => {
    const detail = parseCtyCmsDetail(fixture('ctycms/wheatonmd-detail-single.html'), url);
    expect(detail.title).toBe("That's House True School Jam Sessions");
    expect(detail.dates).toEqual([{ dateText: 'Monday, Dec 7, 2026', timeText: '10pm - 12am' }]);
    expect(detail.venueName).toBe('Urban Artistry Dance Academy');
    expect(detail.address).toBe('11301 Georgia Avenue, 2nd Floor');
    expect(detail.website).toBe('https://www.instagram.com/thats_house/');

    const [raw] = ctyCmsToRawEvents(detail, url, windowAround());
    expect(iso(raw.start)).toBe('2026-12-07T22:00:00-05:00');
    expect(iso(raw.end)).toBe('2026-12-08T00:00:00-05:00');

    const event = normalizeEvent(raw, wheatonUrbanDistrict, '2026-12-07T15:30:00-05:00')!;
    expect(event.town).toBe('Wheaton');
    expect(event.is_free).toBe(true); // "Free and open to all."
    expect(event.description).toContain('True School Jam Sessions');
  });

  it('turns a date series into one event per date', () => {
    const seriesUrl = 'https://www.wheatonmd.org/do/social-game-night-series';
    const detail = parseCtyCmsDetail(fixture('ctycms/wheatonmd-detail-series.html'), seriesUrl);
    expect(detail.venueName).toBeNull();
    expect(detail.address).toBe('11300 Fern St, Wheaton, MD 20902');
    const raws = ctyCmsToRawEvents(detail, seriesUrl, windowAround());
    expect(raws.map((r) => iso(r.start))).toEqual(['2027-01-01T17:00:00-05:00', '2027-02-05T17:00:00-05:00']);
    expect(raws.every((r) => r.end === null)).toBe(true);
  });

  it('expands a short date range with daily hours', () => {
    const ssUrl = 'https://silverspringdowntown.com/do/adobe-after-effects';
    const detail = parseCtyCmsDetail(fixture('ctycms/silverspring-detail-range.html'), ssUrl);
    expect(detail.title).toBe('Adobe After Effects');
    expect(detail.venueName).toBe('Docs in Progress');
    expect(detail.address).toBe('8560 Second Ave');
    const raws = ctyCmsToRawEvents(detail, ssUrl, windowAround());
    expect(raws.map((r) => [iso(r.start), iso(r.end)])).toEqual([
      ['2026-12-07T18:00:00-05:00', '2026-12-07T21:00:00-05:00'],
      ['2026-12-08T18:00:00-05:00', '2026-12-08T21:00:00-05:00'],
    ]);
  });

  it('drops occurrences outside the window', () => {
    const seriesUrl = 'https://www.wheatonmd.org/do/social-game-night-series';
    const detail = parseCtyCmsDetail(fixture('ctycms/wheatonmd-detail-series.html'), seriesUrl);
    const { now } = windowAround();
    const raws = ctyCmsToRawEvents(detail, seriesUrl, { now, horizon: now.plus({ days: 30 }) });
    expect(raws).toHaveLength(1);
  });
});

describe('splitLocation', () => {
  it.each([
    [['Urban Artistry Dance Academy: 11301 Georgia Avenue, 2nd Floor,'], 'Urban Artistry Dance Academy', '11301 Georgia Avenue, 2nd Floor'],
    [['Docs in Progress', '8560 Second Ave'], 'Docs in Progress', '8560 Second Ave'],
    [['11300 Fern St, Wheaton, MD 20902'], null, '11300 Fern St, Wheaton, MD 20902'],
    [['Marian Fryer Town Plaza'], 'Marian Fryer Town Plaza', null],
  ])('%j', (lines, venue, address) => {
    expect(splitLocation(lines)).toEqual({ venueName: venue, address });
  });
});
