/**
 * Sync all event sources into data/events.json.
 *
 *   npm run sync                       # every enabled source
 *   npm run sync -- --only wk-chamber  # just one (others keep their data)
 *   npm run sync -- --dry-run          # fetch and report, write nothing
 *
 * Each source runs in isolation: if one fails (site down, layout changed),
 * its previous events are kept and the error is recorded in
 * data/sync-status.json. The other sources update normally.
 */
import { appendFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { DateTime } from 'luxon';
import type { EventsFile, GrepEvent, SourceStatus, SyncStatus } from '../src/lib/event.ts';
import { nowInZone, toIso } from './lib/dates.ts';
import { dedupeAcrossSources, dedupeById, dedupeRuns, dedupeSameSlot } from './lib/dedupe.ts';
import { createHttpClient } from './lib/http.ts';
import { normalizeEvent } from './lib/normalize.ts';
import {
  PATHS,
  archiveEvents,
  isPast,
  readEventsFile,
  readSyncStatus,
  sortEvents,
  writeJson,
} from './lib/store.ts';
import { SOURCES } from './sources/index.ts';
import type { RawEvent, SourceAdapter } from './sources/types.ts';

const DEFAULT_HORIZON_DAYS = 60;
const DEFAULT_TIMEOUT_MS = 3 * 60_000;
/** A source that had at least this many events and suddenly returns none is treated as broken. */
const SUSPICIOUS_DROP_THRESHOLD = 3;

const IN_ACTIONS = process.env.GITHUB_ACTIONS === 'true';

interface RunResult {
  adapter: SourceAdapter;
  events: GrepEvent[] | null;
  error: string | null;
  durationMs: number;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function runAdapter(
  adapter: SourceAdapter,
  now: DateTime,
  http: ReturnType<typeof createHttpClient>,
  seenAt: string,
): Promise<RunResult> {
  const started = Date.now();
  const horizon = now.plus({ days: adapter.horizonDays ?? DEFAULT_HORIZON_DAYS }).endOf('day');
  const log = (message: string) => console.log(`  [${adapter.id}] ${message}`);
  try {
    const raw: RawEvent[] = await withTimeout(
      adapter.fetchEvents({ now, horizon, http, log }),
      adapter.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      adapter.id,
    );
    const normalized = raw
      .map((r) => normalizeEvent(r, adapter, seenAt))
      .filter((e): e is GrepEvent => e !== null)
      .filter((e) => !isPast(e, now) && e.start_date <= toIso(horizon));
    return { adapter, events: dedupeRuns(dedupeSameSlot(dedupeById(normalized))), error: null, durationMs: Date.now() - started };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { adapter, events: null, error: message, durationMs: Date.now() - started };
  }
}

async function writeActionsSummary(status: SyncStatus, archived: number): Promise<void> {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  const rows = status.sources.map(
    (s) =>
      `| ${s.ok ? '✅' : s.enabled ? '⚠️' : '⏸️'} | ${s.name} | ${s.event_count} | ${s.duration_ms ?? '–'} | ${s.error ?? ''} |`,
  );
  const md = [
    `## Event sync ${status.last_synced_at}`,
    '',
    `**${status.total_events}** upcoming events · ${archived} moved to archive`,
    '',
    '| | Source | Events | ms | Error |',
    '|---|---|---:|---:|---|',
    ...rows,
    '',
  ].join('\n');
  await appendFile(file, md, 'utf8');
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      only: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
    },
  });
  const only = values.only ? new Set(values.only.split(',').map((s) => s.trim())) : null;
  if (only) {
    const unknown = [...only].filter((id) => !SOURCES.some((s) => s.id === id));
    if (unknown.length) throw new Error(`Unknown source id(s): ${unknown.join(', ')}`);
  }

  const now = nowInZone();
  const seenAt = toIso(now);
  const http = createHttpClient();
  const previous = await readEventsFile();
  const previousStatus = await readSyncStatus();
  const previousBySource = new Map<string, GrepEvent[]>();
  for (const event of previous.events) {
    previousBySource.set(event.source_id, [...(previousBySource.get(event.source_id) ?? []), event]);
  }

  const toRun = SOURCES.filter((s) => (s.enabled ?? true) && (!only || only.has(s.id)));
  console.log(`Syncing ${toRun.length} source(s) at ${seenAt}`);
  const results = await Promise.all(toRun.map((adapter) => runAdapter(adapter, now, http, seenAt)));
  const resultById = new Map(results.map((r) => [r.adapter.id, r]));

  const collected: GrepEvent[] = [];
  const statuses: SourceStatus[] = [];
  for (const adapter of SOURCES) {
    const enabled = adapter.enabled ?? true;
    const prevEvents = previousBySource.get(adapter.id) ?? [];
    const prevState = previousStatus.sources.find((s) => s.id === adapter.id);
    const result = resultById.get(adapter.id);
    const base = {
      id: adapter.id,
      name: adapter.name,
      homepage: adapter.homepage,
      is_chamber: adapter.isChamber ?? false,
      enabled,
    };

    if (!enabled) {
      statuses.push({
        ...base,
        ok: false,
        event_count: 0,
        error: 'Disabled',
        last_attempt_at: prevState?.last_attempt_at ?? null,
        last_success_at: prevState?.last_success_at ?? null,
        duration_ms: null,
      });
      continue;
    }

    if (!result) {
      // Not selected with --only: carry everything over unchanged.
      collected.push(...prevEvents);
      if (prevState) statuses.push({ ...prevState, ...base, event_count: prevEvents.length });
      continue;
    }

    let error = result.error;
    let events = result.events;
    if (events && events.length === 0 && prevEvents.length >= SUSPICIOUS_DROP_THRESHOLD) {
      error = `Returned no events (had ${prevEvents.length} before); the site may have changed, keeping previous events`;
      events = null;
    }

    if (events) {
      collected.push(...events);
      console.log(`✔ ${adapter.id}: ${events.length} events (${result.durationMs} ms)`);
    } else {
      collected.push(...prevEvents);
      console.log(`✖ ${adapter.id}: ${error} (kept ${prevEvents.length} previous events)`);
      if (IN_ACTIONS) console.log(`::warning title=Event source failed: ${adapter.id}::${error}`);
    }

    statuses.push({
      ...base,
      ok: events !== null,
      event_count: 0, // filled in after cross-source dedupe and archiving
      error: events ? null : error,
      last_attempt_at: seenAt,
      last_success_at: events ? seenAt : (prevState?.last_success_at ?? null),
      duration_ms: result.durationMs,
    });
  }

  const priority = new Map(SOURCES.map((s) => [s.id, s.priority]));
  const merged = dedupeAcrossSources(dedupeById(collected), (id) => priority.get(id) ?? 0);
  const past = merged.filter((e) => isPast(e, now));
  const upcoming = sortEvents(merged.filter((e) => !isPast(e, now)));

  for (const status of statuses) {
    status.event_count = upcoming.filter((e) => e.source_id === status.id).length;
  }
  const syncStatus: SyncStatus = {
    last_synced_at: seenAt,
    total_events: upcoming.length,
    sources: statuses,
  };
  const eventsFile: EventsFile = { generated_at: seenAt, events: upcoming };

  console.log(
    `\n${upcoming.length} upcoming events, ${past.length} to archive, ${http.requestCount} HTTP requests`,
  );
  if (values['dry-run']) {
    console.log('Dry run: nothing written.');
    return;
  }
  const archived = await archiveEvents(past);
  await writeJson(PATHS.events, eventsFile);
  await writeJson(PATHS.status, syncStatus);
  await writeActionsSummary(syncStatus, archived);

  const failures = results.filter((r) => r.error);
  if (results.length > 0 && failures.length === results.length) {
    console.error('Every source failed; check network access.');
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
