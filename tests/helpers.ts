import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DateTime } from 'luxon';
import { ZONE, toIso } from '../scripts/lib/dates.ts';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');

export function fixture(relative: string): string {
  return readFileSync(path.join(FIXTURES, relative), 'utf8');
}

export function fixtureJson<T>(relative: string): T {
  return JSON.parse(fixture(relative)) as T;
}

/** The moment the fixtures were captured: Monday, December 7, 2026, 3:30 PM Eastern. */
export const FIXTURE_NOW = DateTime.fromISO('2026-12-07T15:30:00', { zone: ZONE });

export function windowAround(now = FIXTURE_NOW, days = 90) {
  return { now, horizon: now.plus({ days }).endOf('day') };
}

export function iso(dt: DateTime | null | undefined): string | null {
  return dt ? toIso(dt) : null;
}
