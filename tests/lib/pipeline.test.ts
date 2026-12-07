import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import type { GrepEvent } from '../../src/lib/event.ts';
import { ZONE } from '../../scripts/lib/dates.ts';
import { dedupeAcrossSources, dedupeById } from '../../scripts/lib/dedupe.ts';
import { eventId, normalizeEvent } from '../../scripts/lib/normalize.ts';
import { isPast } from '../../scripts/lib/store.ts';
import { htmlToText } from '../../scripts/lib/text.ts';
import { FIXTURE_NOW } from '../helpers.ts';

function event(overrides: Partial<GrepEvent>): GrepEvent {
  return {
    id: 'x',
    title: 'Holiday Market',
    description: '',
    start_date: '2026-12-12T10:00:00-05:00',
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

describe('eventId', () => {
  it('is deterministic and depends on source, title and start', () => {
    const start = DateTime.fromISO('2026-12-12T10:00', { zone: ZONE });
    const a = eventId('src', 'Holiday Market', start);
    expect(eventId('src', '  holiday   market ', start)).toBe(a);
    expect(eventId('other', 'Holiday Market', start)).not.toBe(a);
    expect(eventId('src', 'Holiday Market', start.plus({ hours: 1 }))).not.toBe(a);
  });
});

describe('normalizeEvent', () => {
  const adapter = { id: 'src', name: 'Source', defaultTown: 'Wheaton' as const };
  const start = DateTime.fromISO('2026-12-12T10:00', { zone: ZONE });

  it('drops canceled events and unusable links', () => {
    expect(normalizeEvent({ title: '**CANCELED** Yoga', start, url: 'https://x.org' }, adapter, '')).toBeNull();
    expect(normalizeEvent({ title: 'Yoga', start, url: 'javascript:alert(1)' }, adapter, '')).toBeNull();
  });

  it('removes an end that adds nothing', () => {
    const e = normalizeEvent({ title: 'Fair', start, end: start, url: 'https://x.org' }, adapter, '')!;
    expect(e.end_date).toBeNull();
  });
});

describe('dedupe', () => {
  it('merges same-id duplicates', () => {
    const merged = dedupeById([
      event({ id: '1', categories: ['Civic'] }),
      event({ id: '1', categories: ['Free'], is_free: true }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].categories).toEqual(['Free', 'Civic']);
    expect(merged[0].is_free).toBe(true);
  });

  it('keeps the higher-priority source when two list the same event', () => {
    const priority = (id: string) => ({ chamber: 100, district: 80 })[id] ?? 0;
    const merged = dedupeAcrossSources(
      [
        event({ id: '1', source_id: 'district', title: 'Holiday Market!', address: '2425 Reedie Dr' }),
        event({ id: '2', source_id: 'chamber', is_chamber_event: true, title: 'holiday market' }),
        event({ id: '3', source_id: 'district', title: 'Other Thing' }),
      ],
      priority,
    );
    expect(merged).toHaveLength(2);
    const market = merged.find((e) => e.title.toLowerCase().startsWith('holiday'))!;
    expect(market.source_id).toBe('chamber');
    expect(market.is_chamber_event).toBe(true);
    expect(market.address).toBe('2425 Reedie Dr'); // filled in from the other copy
  });
});

describe('isPast', () => {
  it("keeps today's events and multi-day events still running", () => {
    expect(isPast(event({ start_date: '2026-12-07T09:00:00-05:00' }), FIXTURE_NOW)).toBe(false);
    expect(isPast(event({ start_date: '2026-12-06T09:00:00-05:00' }), FIXTURE_NOW)).toBe(true);
    expect(
      isPast(
        event({ start_date: '2026-11-11T00:00:00-05:00', end_date: '2026-12-25T00:00:00-05:00', all_day: true }),
        FIXTURE_NOW,
      ),
    ).toBe(false);
  });
});

describe('htmlToText', () => {
  it('keeps paragraph breaks and decodes entities', () => {
    expect(htmlToText('<p>One &amp; two</p><p>Three<br>Four</p>')).toBe('One & two\n\nThree\nFour');
  });

  it('handles double-encoded HTML', () => {
    expect(htmlToText('&lt;p&gt;Details are [&amp;hellip;]&lt;/p&gt;')).toBe('Details are […]');
  });
});
