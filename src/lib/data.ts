/**
 * Build-time access to the synced data. Pages and feed endpoints import from
 * here; the browser never does (it fetches /events.json instead).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { EventsFile, GrepEvent, SyncStatus } from './event';
import { endsAtMs } from './time';

function readData<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), 'data', file), 'utf8')) as T;
  } catch {
    return fallback;
  }
}

let cache: { events: GrepEvent[]; generatedAt: string; status: SyncStatus } | null = null;

function load() {
  if (!cache) {
    const file = readData<EventsFile>('events.json', { generated_at: '', events: [] });
    const status = readData<SyncStatus>('sync-status.json', { last_synced_at: null, total_events: 0, sources: [] });
    const now = Date.now();
    cache = {
      // Builds can happen hours after a sync; leave out anything already over.
      events: file.events.filter((e) => endsAtMs(e) >= now),
      generatedAt: file.generated_at || new Date().toISOString(),
      status,
    };
  }
  return cache;
}

export function getEvents(): GrepEvent[] {
  return load().events;
}

export function getChamberEvents(): GrepEvent[] {
  return getEvents().filter((e) => e.is_chamber_event);
}

export function getSyncStatus(): SyncStatus {
  return load().status;
}

export function getGeneratedAt(): string {
  return load().generatedAt;
}

/** What the browser downloads: everything a card and the search need. */
export type ClientEvent = Omit<GrepEvent, 'last_seen_at' | 'timezone'>;

export const CLIENT_DESCRIPTION_LENGTH = 400;

export function toClientEvent(e: GrepEvent): ClientEvent {
  const { last_seen_at: _seen, timezone: _tz, ...rest } = e;
  const description =
    e.description.length > CLIENT_DESCRIPTION_LENGTH
      ? `${e.description.slice(0, CLIENT_DESCRIPTION_LENGTH).replace(/\s+\S*$/, '')}…`
      : e.description;
  return { ...rest, description };
}

export function siteUrl(site: URL | undefined): string {
  return (site?.toString() ?? 'http://localhost:4321/').replace(/\/$/, '');
}
