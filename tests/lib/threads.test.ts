import { describe, expect, it } from 'vitest';
import { dayParts, initiallyOpen } from '../../src/lib/threads.ts';

const at = (time: string) => ({ start_date: `2026-12-22T${time}:00-05:00`, all_day: false });
const allDay = { start_date: '2026-12-22T00:00:00-05:00', all_day: true };

describe('parts of a day', () => {
  it('splits a busy day at noon and 5 PM, with all-day events last', () => {
    const parts = dayParts([at('00:30'), at('11:59'), at('12:00'), at('16:59'), at('17:00'), allDay]);
    expect(parts.map((p) => [p.key, p.events.length])).toEqual([
      ['morning', 2],
      ['afternoon', 2],
      ['evening', 1],
      ['allDay', 1],
    ]);
  });

  it('leaves out empty parts', () => {
    const parts = dayParts([at('09:00'), at('10:00'), at('10:30'), at('18:00'), at('19:00')]);
    expect(parts.map((p) => p.key)).toEqual(['morning', 'evening']);
  });

  it('keeps a quiet day, or one that is all morning, as a single list', () => {
    const quiet = [at('09:00'), at('13:00'), at('18:00'), allDay];
    expect(dayParts(quiet)).toEqual([{ key: null, events: quiet }]);
    const mornings = ['08:00', '09:00', '10:00', '10:30', '11:00', '11:30'].map(at);
    expect(dayParts(mornings)).toEqual([{ key: null, events: mornings }]);
  });
});

describe('days open at first', () => {
  const days = [7, 9, 6, 1].map((n, i) => ({ key: `d${i}`, events: Array(n).fill(0) }));

  it('opens days until enough events are showing', () => {
    expect([...initiallyOpen(days, 12)]).toEqual(['d0', 'd1']);
    expect([...initiallyOpen(days, Infinity)]).toEqual(['d0', 'd1', 'd2', 'd3']);
  });

  it('always opens the first day', () => {
    expect([...initiallyOpen(days, 0)]).toEqual(['d0']);
    expect([...initiallyOpen([], 12)]).toEqual([]);
  });
});
