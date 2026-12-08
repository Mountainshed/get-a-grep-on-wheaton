import { describe, expect, it } from 'vitest';
import { serializeFilters, DEFAULT_FILTERS } from '../../src/lib/filters.ts';
import { DEFAULT_VIEW, eventsOnDay, parseView, shareableView, startCounts, weekDays, withView } from '../../src/lib/view.ts';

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

describe('saved events', () => {
  it('reads stored ids defensively', async () => {
    const { parseSaved } = await import('../../src/lib/saved.ts');
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved('not json')).toEqual([]);
    expect(parseSaved('{"a":1}')).toEqual([]);
    expect(parseSaved('["abc123", 42, "<script>", "abc123", "def456"]')).toEqual(['abc123', 'def456']);
  });

  it('toggles an id on and off', async () => {
    const { toggleSaved } = await import('../../src/lib/saved.ts');
    expect(toggleSaved(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleSaved(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('builds one calendar file from saved events', async () => {
    const { savedCalendar } = await import('../../src/lib/saved.ts');
    const ics = savedCalendar(
      [
        {
          id: 'abc123',
          title: 'Jazz on the Plaza',
          description: 'Live jazz.',
          start_date: '2026-12-12T18:00:00-05:00',
          end_date: '2026-12-12T20:30:00-05:00',
          all_day: false,
          venue_name: 'Marian Fryer Town Plaza',
          address: null,
          town: 'Wheaton',
          source_id: 'wheaton-urban-district',
          source_name: 'Downtown Wheaton',
          source_url: 'https://www.wheatonmd.org/do/jazz',
          is_chamber_event: false,
          categories: ['Free'],
          is_free: true,
          image_url: null,
        },
      ],
      'https://example.org',
      new Date('2026-12-07T20:30:00Z'),
    );
    expect(ics).toContain('X-WR-CALNAME:My saved Wheaton-area events');
    expect(ics).toContain('UID:abc123@example.org');
    expect(ics).toContain('DTSTART;TZID=America/New_York:20261212T180000');
    expect(ics).toContain('DTSTAMP:20261207T203000Z');
  });
});

describe('week-view links', () => {
  it('leave out a day that is today or past, and keep future days', () => {
    const week = (day: string) => withView('', shareableView({ view: 'week', event: null, day }, '2026-12-08'));
    expect(week('2026-12-01')).toBe('?view=week');
    expect(week('2026-12-08')).toBe('?view=week');
    expect(week('2026-12-12')).toBe('?view=week&day=2026-12-12');
  });
});
