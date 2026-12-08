import { describe, expect, it } from 'vitest';
import { normalizeEvent } from '../../scripts/lib/normalize.ts';
import { PARKS_SEASONS, WHEATON_FACILITIES, montgomeryParks } from '../../scripts/sources/montgomery-parks.ts';
import {
  parseFacilityEvents,
  parseParksDetail,
  parseSeasonDates,
  parksToRaw,
  seasonToRaw,
} from '../../scripts/sources/platforms/mncppc-parks.ts';
import { fixture, iso } from '../helpers.ts';

const brookside = WHEATON_FACILITIES.find((f) => f.name === 'Brookside Gardens')!;
const regional = WHEATON_FACILITIES.find((f) => f.name === 'Wheaton Regional Park')!;

describe('Montgomery Parks facility pages', () => {
  it('reads the upcoming-events list once (not the mobile duplicate)', () => {
    const listings = parseFacilityEvents(fixture('montgomery-parks/facility-brookside-gardens.html'), brookside.url);
    expect(listings).toHaveLength(5);
    expect(listings[0]).toEqual({
      url: 'https://montgomeryparks.org/events/tai-chi-at-brookside-gardens-12/',
      title: 'Tai Chi at Brookside Gardens',
      dateText: 'Wednesday, December 9, 2026',
      timeText: '9:15AM – 10:30AM',
      location: 'Brookside Gardens',
    });
  });

  it('reads the nature center\'s "Upcoming Programs" list too', () => {
    const listings = parseFacilityEvents(
      fixture('montgomery-parks/facility-brookside-nature-center.html'),
      'https://montgomeryparks.org/parks-and-trails/brookside-nature-center/',
    );
    expect(listings.length).toBeGreaterThanOrEqual(5);
    expect(listings.every((l) => l.url.startsWith('https://montgomeryparks.org/events/'))).toBe(true);
  });
});

describe('Montgomery Parks event pages', () => {
  const detail = parseParksDetail(fixture('montgomery-parks/event-detail.html'));

  it('reads categories, date and description', () => {
    expect(detail.categories).toEqual(['Free', 'Nature & Outdoors', 'Volunteer', 'Weed Warrior']);
    expect(detail.dateText).toBe('Monday, January 18, 2027');
    expect(detail.timeText).toBe('10:00AM - 12:00PM');
    expect(detail.descriptionHtml).toContain('invasive');
    expect(detail.locationText).toContain('Kemp Mill Rd');
  });

  it('builds a free outdoor event at the facility address', () => {
    const raw = parksToRaw(
      {
        url: 'https://montgomeryparks.org/events/weed-warrior-wheaton-regional-glenallan-and-kemp-mill-rd/',
        title: 'Weed Warrior Workday at Wheaton Regional/Glenallan Ave and Kemp Mill Rd- MLK Day of Service',
        dateText: 'Monday, January 18, 2027',
        timeText: '10:00AM - 12:00PM',
        location: 'Wheaton Regional Park',
      },
      detail,
      regional,
    )!;
    expect(iso(raw.start)).toBe('2027-01-18T10:00:00-05:00');
    expect(iso(raw.end)).toBe('2027-01-18T12:00:00-05:00');
    expect(raw.isFree).toBe(true);
    expect(raw.address).toBe('2000 Shorefield Road, Wheaton, MD 20902');

    const event = normalizeEvent(raw, montgomeryParks, '2026-12-07T15:30:00-05:00')!;
    expect(event.categories).toEqual(expect.arrayContaining(['Free', 'Outdoors/Parks', 'Civic']));
    expect(event.town).toBe('Wheaton');
  });
});

describe('Montgomery Parks seasonal pages', () => {
  it('reads the season from the Garden of Lights page', () => {
    const dates = parseSeasonDates(fixture('montgomery-parks/garden-of-lights.html'));
    expect(dates).toMatchObject({ start: 'November 20, 2026', end: 'January 3, 2027' });
  });

  it('turns the season into one all-day, ticketed, family event in Wheaton', () => {
    const season = PARKS_SEASONS.find((s) => s.title.startsWith('Garden of Lights'))!;
    const raw = seasonToRaw(season, { start: 'November 20, 2026', end: 'January 3, 2027' })!;
    const event = normalizeEvent(raw, montgomeryParks, '2026-12-07T15:30:00-05:00')!;
    expect(event.all_day).toBe(true);
    expect(event.start_date).toBe('2026-11-20T00:00:00-05:00');
    expect(event.end_date).toBe('2027-01-03T00:00:00-05:00');
    expect(event.town).toBe('Wheaton');
    expect(event.is_free).toBe(false);
    expect(event.categories).toEqual(expect.arrayContaining(['Outdoors/Parks', 'Family & Kids']));
  });

  it('returns null when the page has no season line', () => {
    expect(parseSeasonDates('<main><p>Check back soon for next year.</p></main>')).toBeNull();
  });
});

describe('Montgomery Parks venues', () => {
  it('treats "Rock Creek Regional Park – Trails" as the Rock Creek facility', () => {
    const rockCreek = WHEATON_FACILITIES.find((f) => f.name === 'Rock Creek Regional Park')!;
    const raw = parksToRaw(
      {
        url: 'https://montgomeryparks.org/events/weed-warrior-workday/',
        title: 'Weed Warrior Workday at Rock Creek Regional',
        dateText: 'Saturday, December 19, 2026',
        timeText: '10:00AM – 12:00PM',
        location: 'Rock Creek Regional Park – Trails',
      },
      null,
      rockCreek,
    )!;
    expect(raw.town).toBe('Nearby');
  });
});
