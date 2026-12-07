import { describe, expect, it } from 'vitest';
import {
  fromWallClock,
  parseClockTime,
  parseHumanDate,
  parseTimeRange,
  resolveDayAndTime,
} from '../../scripts/lib/dates.ts';
import { iso } from '../helpers.ts';

describe('parseClockTime', () => {
  it.each([
    ['10pm', { hour: 22, minute: 0 }],
    ['10:30 am', { hour: 10, minute: 30 }],
    ['12:00PM', { hour: 12, minute: 0 }],
    ['12am', { hour: 0, minute: 0 }],
    ['9:15AM', { hour: 9, minute: 15 }],
    ['noon', { hour: 12, minute: 0 }],
    ['17:45', { hour: 17, minute: 45 }],
  ])('%s', (input, expected) => {
    expect(parseClockTime(input)).toEqual(expected);
  });

  it('rejects junk', () => {
    expect(parseClockTime('soon')).toBeNull();
    expect(parseClockTime('13pm')).toBeNull();
  });
});

describe('parseTimeRange', () => {
  it('handles hyphens, en dashes and "to"', () => {
    expect(parseTimeRange('10pm - 12am')).toEqual({ start: { hour: 22, minute: 0 }, end: { hour: 0, minute: 0 } });
    expect(parseTimeRange('9:15AM – 10:30AM')).toEqual({
      start: { hour: 9, minute: 15 },
      end: { hour: 10, minute: 30 },
    });
    expect(parseTimeRange('10am to noon')?.end).toEqual({ hour: 12, minute: 0 });
  });

  it('handles a single time', () => {
    expect(parseTimeRange('5pm')).toEqual({ start: { hour: 17, minute: 0 }, end: null });
  });

  it('borrows am/pm from the end time', () => {
    expect(parseTimeRange('10 - 11:30am')?.start).toEqual({ hour: 10, minute: 0 });
    expect(parseTimeRange('11 - 1pm')?.start).toEqual({ hour: 11, minute: 0 });
  });

  it('returns null for all-day or empty text', () => {
    expect(parseTimeRange('')).toBeNull();
    expect(parseTimeRange('All Day')).toBeNull();
  });
});

describe('parseHumanDate', () => {
  it.each([
    ['Monday, Dec 7, 2026', '2026-12-07'],
    ['Mon, Dec 7, 2026', '2026-12-07'],
    ['Wednesday, December 9, 2026', '2026-12-09'],
    ['Sept 3, 2026', '2026-09-03'],
    ['Friday, Jan 1st, 2027', '2027-01-01'],
  ])('%s', (input, expected) => {
    expect(parseHumanDate(input)?.toISODate()).toBe(expected);
  });

  it('returns null for text without a year', () => {
    expect(parseHumanDate('Fri, Jan 1st')).toBeNull();
  });
});

describe('fromWallClock', () => {
  it('reads local time and ignores a stated offset', () => {
    expect(iso(fromWallClock('2026-12-05T09:00:00+00:00'))).toBe('2026-12-05T09:00:00-05:00');
    expect(iso(fromWallClock('2026-07-04 13:30:00'))).toBe('2026-07-04T13:30:00-04:00');
  });
});

describe('resolveDayAndTime', () => {
  it('rolls an end before the start into the next day', () => {
    const day = parseHumanDate('Monday, Dec 7, 2026')!;
    const r = resolveDayAndTime(day, parseTimeRange('10pm - 12am'));
    expect(iso(r.start)).toBe('2026-12-07T22:00:00-05:00');
    expect(iso(r.end)).toBe('2026-12-08T00:00:00-05:00');
    expect(r.allDay).toBe(false);
  });

  it('is all-day when there is no time', () => {
    const r = resolveDayAndTime(parseHumanDate('Dec 7, 2026')!, null);
    expect(r.allDay).toBe(true);
    expect(iso(r.start)).toBe('2026-12-07T00:00:00-05:00');
  });
});
