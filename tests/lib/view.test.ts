import { describe, expect, it } from 'vitest';
import { serializeFilters, DEFAULT_FILTERS } from '../../src/lib/filters.ts';
import { DEFAULT_VIEW, eventsOnDay, parseView, startCounts, weekDays, withView } from '../../src/lib/view.ts';

const timed = (start: string, end: string | null = null) => ({ start_date: start, end_date: end, all_day: false });
const allDay = (start: string, end: string) => ({ start_date: start, end_date: end, all_day: true });

describe('view state in the URL', () => {
  it('round-trips the week view, a picked day and an open event', () => {
    const qs = withView(serializeFilters({ ...DEFAULT_FILTERS, q: 'jazz' }), {
      view: 'week',
      day: '2026-12-09',
      event: 'abc123',
    });
    expect(qs).toBe('?q=jazz&view=week&day=2026-12-09&event=abc123');
    expect(parseView(qs)).toEqual({ view: 'week', day: '2026-12-09', event: 'abc123' });
  });

  it('leaves the URL clean for the default list view', () => {
    expect(withView('', DEFAULT_VIEW)).toBe('');
    // A day only means something in the week view.
    expect(withView('', { view: 'list', day: '2026-12-09', event: null })).toBe('');
  });

  it('ignores malformed values', () => {
    expect(parseView('?view=month&event=<script>&day=tomorrow')).toEqual(DEFAULT_VIEW);
  });
});

describe('week view', () => {
  it('lists seven days across a month boundary', () => {
    expect(weekDays('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });

  it('separates events starting on a day from ones still running', () => {
    const storytime = timed('2026-12-09T10:30:00-05:00', '2026-12-09T11:00:00-05:00');
    const lights = allDay('2026-11-20T00:00:00-05:00', '2027-01-03T00:00:00-05:00');
    const lateShow = timed('2026-12-08T22:00:00-05:00', '2026-12-09T00:00:00-05:00'); // ends at midnight
    const nextDay = timed('2026-12-10T09:00:00-05:00');
    const { starting, running } = eventsOnDay([storytime, lights, lateShow, nextDay], '2026-12-09');
    expect(starting).toEqual([storytime]);
    expect(running).toEqual([lights]);
  });

  it('counts events by the day they start', () => {
    const days = weekDays('2026-12-07');
    const counts = startCounts(
      [timed('2026-12-07T10:00:00-05:00'), timed('2026-12-07T18:00:00-05:00'), timed('2026-12-20T10:00:00-05:00')],
      days,
    );
    expect(counts['2026-12-07']).toBe(2);
    expect(counts['2026-12-08']).toBe(0);
    expect(Object.keys(counts)).toEqual(days);
  });
});
