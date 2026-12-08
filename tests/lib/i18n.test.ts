import { describe, expect, it } from 'vitest';
import type { GrepEvent } from '../../src/lib/event.ts';
import { CATEGORIES } from '../../src/lib/event.ts';
import {
  DEFAULT_FILTERS,
  QUICK_PICKS,
  SPANISH_SEARCH_TERMS,
  TIMEFRAMES,
  filterEvents,
  fold,
  highlightTerms,
  tokenize,
} from '../../src/lib/filters.ts';
import { newResidentResources } from '../../src/lib/resources.ts';
import { dateTile, formatDayLong, formatDayShort, formatTimestamp, formatWhen } from '../../src/lib/time.ts';
import { HOME_PATH, LANGS } from '../../src/i18n/lang.ts';
import { UI, townLabel } from '../../src/i18n/ui.ts';

/** Spanish times use no-break spaces ("6:30 p. m." never splits); compare them as plain spaces. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

function event(overrides: Partial<GrepEvent>): GrepEvent {
  return {
    id: 'x',
    title: 'Event',
    description: '',
    start_date: '2026-12-12T18:30:00-05:00',
    end_date: '2026-12-12T20:00:00-05:00',
    all_day: false,
    timezone: 'America/New_York',
    venue_name: null,
    address: null,
    town: 'Wheaton',
    categories: [],
    source_id: 'test',
    source_name: 'Test',
    source_url: 'https://example.com/e',
    is_chamber_event: false,
    last_seen_at: '2026-12-07T00:00:00Z',
    ...overrides,
  } as GrepEvent;
}

describe('Spanish dates and times', () => {
  it('formats days the Spanish way', () => {
    expect(formatDayShort('2026-12-12', 'es')).toBe('sáb, 12 dic');
    expect(formatDayLong('2026-12-12', 'es')).toBe('Sábado, 12 de diciembre');
    expect(dateTile('2026-12-12', 'es')).toEqual({ month: 'DIC', day: '12', weekday: 'SÁB' });
  });

  it('keeps date tiles to three letters', () => {
    expect(dateTile('2026-09-01', 'es').month).toBe('SEP');
    expect(dateTile('2026-09-01', 'en').month).toBe('SEP');
  });

  it('keeps "p. m." on one line with its time', () => {
    expect(formatWhen(event({}), 'es')).toBe('6:30 – 8:00\u00a0p.\u00a0m.');
  });

  it('writes times with a. m. / p. m. and always shows minutes', () => {
    expect(plain(formatWhen(event({}), 'es'))).toBe('6:30 – 8:00 p. m.');
    expect(
      plain(formatWhen(event({ start_date: '2026-12-12T10:00:00-05:00', end_date: '2026-12-12T14:00:00-05:00' }), 'es')),
    ).toBe('10:00 a. m. – 2:00 p. m.');
    expect(formatWhen(event({ all_day: true, end_date: null, start_date: '2026-12-12T00:00:00-05:00' }), 'es')).toBe(
      'Todo el día',
    );
  });

  it('leaves English output as it was', () => {
    expect(formatWhen(event({}))).toBe('6:30 – 8 PM');
    expect(formatDayLong('2026-12-12')).toBe('Saturday, December 12');
    expect(formatTimestamp('2026-12-07T23:30:00Z')).toBe('Dec 7, 2026 at 6:30 PM');
  });

  it('formats sync timestamps in Spanish (Eastern time)', () => {
    expect(plain(formatTimestamp('2026-12-07T23:30:00Z', 'es'))).toBe('7 dic 2026, 6:30 p. m.');
    expect(formatTimestamp(null, 'es')).toBe('nunca');
  });
});

describe('Spanish search words', () => {
  const events = [
    event({ id: 'a', title: 'Free Family Storytime', categories: ['Free', 'Family & Kids'] }),
    event({ id: 'b', title: 'Jazz Night at the Plaza' }),
    event({ id: 'c', title: 'City council budget meeting' }),
  ];
  const now = new Date('2026-12-07T12:00:00Z');
  const search = (q: string) => filterEvents(events, { ...DEFAULT_FILTERS, q }, now).map((e) => e.id);

  it('finds English listings from Spanish words, with or without accents', () => {
    expect(search('gratis')).toEqual(['a']);
    expect(search('niños')).toEqual(['a']);
    expect(search('ninos')).toEqual(['a']);
    expect(search('música')).toEqual(['b']);
    expect(search('reunión')).toEqual(['c']);
  });

  it('applies to exclusions too', () => {
    expect(search('-musica')).toEqual(['a', 'c']);
  });

  it('highlights the English words a Spanish search found', () => {
    expect(highlightTerms(tokenize('gratis jazz'))).toEqual(['gratis', 'free', 'jazz']);
  });

  it('keys every entry in folded form, so it can match', () => {
    for (const key of Object.keys(SPANISH_SEARCH_TERMS)) expect(fold(key)).toBe(key);
  });
});

describe('dictionary', () => {
  it('has a Spanish label for every filter option', () => {
    for (const lang of LANGS) {
      const ui = UI[lang];
      for (const c of CATEGORIES) expect(ui.categories[c]).toBeTruthy();
      for (const t of TIMEFRAMES) expect(ui.timeframes[t]).toBeTruthy();
      for (const pick of QUICK_PICKS) expect(ui.quickPicks[pick.id]).toBeTruthy();
    }
    expect(townLabel('Nearby', 'es')).toBe('Cerca');
    expect(townLabel('Silver Spring', 'es')).toBe('Silver Spring');
  });

  it('agrees in number', () => {
    expect(UI.es.explorer.count(1, 'match')).toBe('evento coincide');
    expect(UI.es.explorer.count(3, 'match')).toBe('eventos coinciden');
    expect(UI.es.explorer.count(2, 'saved')).toBe('eventos guardados');
    expect(UI.en.explorer.count(1, 'all')).toBe('event');
    expect(UI.es.explorer.showN(1)).toBe('Ver 1 evento');
  });

  it('translates the new-resident links but keeps the links themselves', () => {
    const en = newResidentResources('en');
    const es = newResidentResources('es');
    expect(es.map((g) => g.links.map((l) => l.url))).toEqual(en.map((g) => g.links.map((l) => l.url)));
    expect(es[0].heading).toBe('Centro de Wheaton');
    expect(es.flatMap((g) => g.links).every((l) => l.note && l.label)).toBe(true);
  });

  it('has a home page per language', () => {
    expect(HOME_PATH).toEqual({ en: '/', es: '/es/' });
  });
});
