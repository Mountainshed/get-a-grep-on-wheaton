import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DateTime } from 'luxon';
import type { EventsFile, GrepEvent, SyncStatus } from '../../src/lib/event.ts';
import { ZONE } from './dates.ts';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const PATHS = {
  events: path.join(DATA_DIR, 'events.json'),
  status: path.join(DATA_DIR, 'sync-status.json'),
  archiveDir: path.join(DATA_DIR, 'archive'),
};

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw err;
  }
}

export async function writeJson(file: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export function sortEvents(events: GrepEvent[]): GrepEvent[] {
  return [...events].sort(
    (a, b) =>
      a.start_date.localeCompare(b.start_date) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id),
  );
}

/** The last moment the event is happening. */
export function eventEnd(event: GrepEvent): DateTime {
  const last = DateTime.fromISO(event.end_date ?? event.start_date, { zone: ZONE });
  return event.all_day ? last.endOf('day') : last;
}

/** Past = finished before today started (Eastern). Today's events stay listed. */
export function isPast(event: GrepEvent, now: DateTime): boolean {
  return eventEnd(event) < now.setZone(ZONE).startOf('day');
}

export async function readEventsFile(): Promise<EventsFile> {
  return readJson<EventsFile>(PATHS.events, { generated_at: '', events: [] });
}

export async function readSyncStatus(): Promise<SyncStatus> {
  return readJson<SyncStatus>(PATHS.status, { last_synced_at: null, total_events: 0, sources: [] });
}

/**
 * Move past events into data/archive/YYYY-MM.json (by start month), merging
 * with what is already archived. Returns how many events were archived.
 */
export async function archiveEvents(past: GrepEvent[]): Promise<number> {
  const byMonth = new Map<string, GrepEvent[]>();
  for (const event of past) {
    const month = event.start_date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), event]);
  }
  for (const [month, events] of byMonth) {
    const file = path.join(PATHS.archiveDir, `${month}.json`);
    const existing = await readJson<GrepEvent[]>(file, []);
    const merged = new Map(existing.map((e) => [e.id, e]));
    for (const event of events) merged.set(event.id, event);
    await writeJson(file, sortEvents([...merged.values()]));
  }
  return past.length;
}
