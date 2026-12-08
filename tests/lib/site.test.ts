import { describe, expect, it } from 'vitest';
import type { GrepEvent } from '../../src/lib/event.ts';
import {
  DEFAULT_FILTERS,
  filterEvents,
  highlight,
  isPickActive,
  QUICK_PICKS,
  togglePick,
  parseFilters,
  serializeFilters,
  timeframeRange,
  tokenize,
} from '../../src/lib/filters.ts';
import { buildCalendar, escapeText, foldLine } from '../../src/lib/ics.ts';
import { buildRss } from '../../src/lib/rss.ts';
import { easternDateKey, endKey, formatTimestamp, formatWhen } from '../../src/lib/time.ts';

function event(overrides: Partial<GrepEvent>): GrepEvent {
  return {
    id: 'abc123',
    title: 'Jazz on the Plaza',
    description: 'Live jazz, food trucks; bring a chair.',
    start_date: '2026-12-12T18:00:00-05:00',
    end_date: '2026-12-12T20:30:00-05:00',
    all_day: false,
    timezone: 'America/New_York',
    venue_name: 'Marian Fryer Town Plaza',
    address: '2424 Reedie Dr, Wheaton, MD 20902',
    town: 'Wheaton',
    source_id: 'wheaton-urban-district',
    source_name: 'Downtown Wheaton',
    source_url: 'https://www.wheatonmd.org/do/jazz',
    is_chamber_event: false,
    categories: ['Free', 'Arts & Culture'],
    is_free: true,
    image_url: null,
    last_seen_at: '2026-12-07T15:30:00-05:00',
    ...overrides,
  };
}

// Monday, Dec 7, 2026, 3:30 PM Eastern
const NOW = new Date('2026-12-07T20:30:00Z');

describe('time formatting', () => {
  it('computes the Eastern date', () => {
    expect(easternDateKey(new Date('2026-12-08T03:00:00Z'))).toBe('2026-12-07'); // 10 PM Eastern
  });

  it('formats time ranges compactly', () => {
    expect(formatWhen(event({}))).toBe('6 – 8:30 PM');
    expect(formatWhen(event({ start_date: '2026-12-12T10:30:00-05:00', end_date: '2026-12-12T13:00:00-05:00' }))).toBe(
      '10:30 AM – 1 PM',
    );
    expect(formatWhen(event({ end_date: null }))).toBe('6 PM');
    expect(formatWhen(event({ all_day: true, start_date: '2026-12-12T00:00:00-05:00', end_date: null }))).toBe('All day');
  });

  it('treats a midnight end as the same day', () => {
    const late = event({ start_date: '2026-12-07T22:00:00-05:00', end_date: '2026-12-08T00:00:00-05:00' });
    expect(endKey(late)).toBe('2026-12-07');
    expect(formatWhen(late)).toBe('10 PM – 12 AM');
  });

  it('formats sync timestamps in Eastern time', () => {
    expect(formatTimestamp('2026-12-07T15:55:00-05:00')).toBe('Dec 7, 2026 at 3:55 PM');
  });
});

describe('filters', () => {
  const events = [
    event({ id: '1' }),
    event({ id: '2', title: 'Storytime', description: 'Stories and songs.', town: 'Kensington', categories: ['Free', 'Family & Kids'], start_date: '2026-12-07T16:00:00-05:00', end_date: '2026-12-07T17:00:00-05:00' }),
    event({ id: '3', title: 'Chamber Mixer', description: 'Meet local businesses.', is_chamber_event: true, categories: ['Networking/Business'], is_free: false, start_date: '2026-12-20T17:30:00-05:00', end_date: null }),
    event({ id: '4', title: 'Yesterday', start_date: '2026-12-06T10:00:00-05:00', end_date: '2026-12-06T11:00:00-05:00' }),
    event({ id: '5', title: 'Virtual Jazz Talk', start_date: '2026-12-13T19:00:00-05:00', end_date: null }),
  ];
  const ids = (state: Partial<typeof DEFAULT_FILTERS>) =>
    filterEvents(events, { ...DEFAULT_FILTERS, ...state }, NOW).map((e) => e.id);

  it('hides events that are over', () => {
    expect(ids({})).toEqual(['1', '2', '3', '5']);
  });

  it('matches every term, supports phrases and -exclusions', () => {
    expect(ids({ q: 'jazz' })).toEqual(['1', '5']);
    expect(ids({ q: 'jazz -virtual' })).toEqual(['1']);
    expect(ids({ q: '"town plaza"' })).toEqual(['1', '2', '3', '5']);
    expect(ids({ q: 'chamber of commerce' })).toEqual(['3']);
  });

  it('filters by Chamber, town, category (all must match) and timeframe', () => {
    expect(ids({ chamber: true })).toEqual(['3']);
    expect(ids({ towns: ['Kensington'] })).toEqual(['2']);
    expect(ids({ categories: ['Free', 'Family & Kids'] })).toEqual(['2']);
    expect(ids({ when: 'today' })).toEqual(['2']);
    expect(ids({ when: 'weekend' })).toEqual(['1', '5']);
  });

  it('finds what is happening now and tonight', () => {
    // NOW is Monday, Dec 7 at 3:30 PM Eastern.
    const today = [
      event({ id: 'afternoon', start_date: '2026-12-07T15:00:00-05:00', end_date: '2026-12-07T16:00:00-05:00' }),
      event({ id: 'evening', start_date: '2026-12-07T19:00:00-05:00', end_date: null }),
      event({ id: 'all-day', all_day: true, start_date: '2026-12-07T00:00:00-05:00', end_date: '2026-12-07T00:00:00-05:00' }),
      event({ id: 'long', start_date: '2026-12-07T14:00:00-05:00', end_date: '2026-12-07T20:00:00-05:00' }),
      event({ id: 'early', start_date: '2026-12-07T16:00:00-05:00', end_date: '2026-12-07T17:00:00-05:00' }),
      event({ id: 'tomorrow', start_date: '2026-12-08T19:00:00-05:00', end_date: null }),
    ];
    const pick = (when: 'now' | 'tonight') =>
      filterEvents(today, { ...DEFAULT_FILTERS, when }, NOW).map((e) => e.id);
    expect(pick('now')).toEqual(['afternoon', 'long']);
    expect(pick('tonight')).toEqual(['evening', 'long']);
    expect(parseFilters('?when=tonight').when).toBe('tonight');
  });

  it('toggles quick picks adding to the categories already chosen', () => {
    const kids = QUICK_PICKS.find((p) => p.id === 'kids')!;
    const tonight = QUICK_PICKS.find((p) => p.id === 'tonight')!;
    const start = { ...DEFAULT_FILTERS, towns: ['Wheaton' as const], categories: ['Outdoors/Parks' as const] };
    const on = togglePick(start, kids);
    expect(on.categories).toEqual(['Free', 'Family & Kids', 'Outdoors/Parks']);
    expect(on.towns).toEqual(['Wheaton']);
    expect(isPickActive(on, kids)).toBe(true);
    const both = togglePick(on, tonight);
    expect(both.when).toBe('tonight');
    expect(isPickActive(both, kids)).toBe(true);
    const off = togglePick(both, kids);
    expect(off.categories).toEqual(['Outdoors/Parks']);
    expect(off.when).toBe('tonight');
  });

  it('computes the weekend from any day', () => {
    expect(timeframeRange('weekend', '2026-12-07')).toEqual({ from: '2026-12-12', to: '2026-12-13' }); // Monday
    expect(timeframeRange('weekend', '2026-12-12')).toEqual({ from: '2026-12-12', to: '2026-12-13' }); // Saturday
    expect(timeframeRange('weekend', '2026-12-13')).toEqual({ from: '2026-12-13', to: '2026-12-13' }); // Sunday
  });

  it('round-trips through the URL', () => {
    const state = {
      q: 'jazz -virtual',
      chamber: true,
      towns: ['Wheaton', 'Silver Spring'] as const,
      categories: ['Free', 'Family & Kids'] as const,
      sources: ['mcpl'],
      when: 'weekend' as const,
    };
    const qs = serializeFilters({ ...state, towns: [...state.towns], categories: [...state.categories] });
    expect(qs).toBe('?q=jazz+-virtual&chamber=1&town=wheaton,silver-spring&cat=free,family&src=mcpl&when=weekend');
    expect(parseFilters(qs)).toEqual({ ...state, towns: [...state.towns], categories: [...state.categories] });
    expect(serializeFilters(DEFAULT_FILTERS)).toBe('');
    expect(parseFilters('?when=bogus&town=atlantis').when).toBe('all');
  });

  it('tokenizes and highlights', () => {
    expect(tokenize('Jazz "Town Plaza" -virtual')).toEqual({ include: ['jazz', 'town plaza'], exclude: ['virtual'] });
    expect(highlight('Jazz on the Plaza', ['jazz', 'plaza'])).toEqual([
      { text: 'Jazz', match: true },
      { text: ' on the ', match: false },
      { text: 'Plaza', match: true },
    ]);
  });
});

describe('iCalendar output', () => {
  it('escapes text and folds long lines at 75 octets', () => {
    expect(escapeText('a, b; c\\d\ne')).toBe('a\\, b\\; c\\\\d\\ne');
    const folded = foldLine(`DESCRIPTION:${'é'.repeat(60)}`);
    for (const line of folded.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, '')).toBe(`DESCRIPTION:${'é'.repeat(60)}`);
  });

  it('writes timed events with a timezone and all-day events with an exclusive end', () => {
    const ics = buildCalendar(
      [
        event({}),
        event({ id: 'allday', all_day: true, start_date: '2026-11-11T00:00:00-05:00', end_date: '2026-12-25T00:00:00-05:00' }),
      ],
      { siteUrl: 'https://grep.example', calendarName: 'Test' },
    );
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('BEGIN:VTIMEZONE');
    expect(ics).toContain('DTSTART;TZID=America/New_York:20261212T180000');
    expect(ics).toContain('DTEND;TZID=America/New_York:20261212T203000');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261111');
    expect(ics).toContain('DTEND;VALUE=DATE:20261226');
    expect(ics).toContain('UID:abc123@grep.example');
    expect(ics).toContain('SUMMARY:Jazz on the Plaza');
    expect(ics).toContain('LOCATION:Marian Fryer Town Plaza\\, 2424 Reedie Dr\\, Wheaton\\, MD 20902');
  });
});

describe('RSS output', () => {
  it('escapes XML and links each item to its source', () => {
    const rss = buildRss([event({ title: 'Rock & Roll <Live>' })], {
      siteUrl: 'https://grep.example/',
      title: 'Events',
      description: 'Test',
      generatedAt: '2026-12-07T15:30:00-05:00',
    });
    expect(rss).toContain('<title>Sat, Dec 12: Rock &amp; Roll &lt;Live&gt;</title>');
    expect(rss).toContain('<link>https://www.wheatonmd.org/do/jazz</link>');
    expect(rss).toContain('<atom:link href="https://grep.example/feed.xml"');
  });
});
