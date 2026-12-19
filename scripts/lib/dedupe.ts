import { CATEGORIES, type Category, type GrepEvent } from '../../src/lib/event.ts';
import { placeName } from '../../src/lib/place.ts';

function mergeCategories(a: Category[], b: Category[]): Category[] {
  const set = new Set([...a, ...b]);
  return CATEGORIES.filter((c) => set.has(c));
}

/** Same id = same event. Keep the first copy and merge categories. */
export function dedupeById(events: GrepEvent[]): GrepEvent[] {
  const byId = new Map<string, GrepEvent>();
  for (const event of events) {
    const existing = byId.get(event.id);
    if (!existing) {
      byId.set(event.id, event);
      continue;
    }
    byId.set(event.id, {
      ...existing,
      categories: mergeCategories(existing.categories, event.categories),
      is_free: existing.is_free || event.is_free,
      description: existing.description || event.description,
      venue_name: existing.venue_name ?? event.venue_name,
      address: existing.address ?? event.address,
      image_url: existing.image_url ?? event.image_url,
    });
  }
  return [...byId.values()];
}

/** Title reduced to lowercase letters and digits ("&" reads as "and"), for matching copies. */
export function titleKey(title: string): string {
  return title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * One event posted twice with small differences ("Yoga & Wine" and "Yoga and
 * Wine", "Ave" and "Avenue"): same start, same place and same title once both
 * are tidied up. Keeps the copy that says when it ends, then the one with the
 * longer description, and fills in anything it was missing.
 */
export function dedupeSameSlot(events: GrepEvent[]): GrepEvent[] {
  const bySlot = new Map<string, GrepEvent>();
  const score = (e: GrepEvent) => (e.end_date ? 1_000_000 : 0) + e.description.length;
  for (const event of events) {
    const place = titleKey(placeName(event.venue_name, event.town) ?? event.address ?? '');
    const key = [titleKey(event.title), event.start_date.slice(0, 16), event.all_day, place].join('|');
    const existing = bySlot.get(key);
    if (!existing) {
      bySlot.set(key, event);
      continue;
    }
    const [keep, lose] = score(event) > score(existing) ? [event, existing] : [existing, event];
    bySlot.set(key, {
      ...keep,
      categories: mergeCategories(keep.categories, lose.categories),
      is_chamber_event: keep.is_chamber_event || lose.is_chamber_event,
      is_free: keep.is_free || lose.is_free,
      description: keep.description || lose.description,
      address: keep.address ?? lose.address,
      image_url: keep.image_url ?? lose.image_url,
    });
  }
  return [...bySlot.values()];
}

/**
 * The same event listed by two sources (same title, same start minute) is
 * kept once: the higher-priority source wins, and it inherits the other
 * copy's categories, Chamber flag, and any details it was missing.
 */
export function dedupeAcrossSources(events: GrepEvent[], priorityOf: (sourceId: string) => number): GrepEvent[] {
  const byKey = new Map<string, GrepEvent>();
  for (const event of events) {
    const key = `${titleKey(event.title)}|${event.start_date.slice(0, 16)}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, event);
      continue;
    }
    if (existing.source_id === event.source_id) {
      // Same source, title and time but a different place (dedupeSameSlot
      // merges the rest): two events, so the second gets its own key.
      byKey.set(`${key}|${event.id}`, event);
      continue;
    }
    const [winner, loser] =
      priorityOf(event.source_id) > priorityOf(existing.source_id) ? [event, existing] : [existing, event];
    byKey.set(key, {
      ...winner,
      categories: mergeCategories(winner.categories, loser.categories),
      is_chamber_event: winner.is_chamber_event || loser.is_chamber_event,
      is_free: winner.is_free || loser.is_free,
      description: winner.description || loser.description,
      venue_name: winner.venue_name ?? loser.venue_name,
      address: winner.address ?? loser.address,
      image_url: winner.image_url ?? loser.image_url,
    });
  }
  return [...byKey.values()];
}

const MINOR_WORDS = new Set(['the', 'a', 'an', 'of', 'at', 'and', 'in', 'on', 'for', 'with', 'to', 'by']);

function titleWords(title: string): Set<string> {
  return new Set(
    titleKey(title)
      .split(' ')
      .filter((w) => w && !MINOR_WORDS.has(w)),
  );
}

function shared(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const w of a) if (b.has(w)) n += 1;
  return n;
}

function isRun(e: GrepEvent): boolean {
  return e.all_day && e.end_date !== null && e.end_date.slice(0, 10) !== e.start_date.slice(0, 10);
}

/**
 * One source listing the same run twice. Downtown Silver Spring, for one,
 * posts a production once as "Show (Company) at Theater" and again as "Show
 * at Theater", and a film series under two different titles.
 *
 * 1. Two runs from one source with the same first and last day, where one
 *    title's words are (nearly) all in the other: keep one, preferring the
 *    copy with daily hours, then the longer description.
 * 2. A run with no hours or closed days, when the same source also lists
 *    timed performances on two or more of its days under (nearly) the same
 *    title: keep the performances, drop the run.
 */
export function dedupeRuns(events: GrepEvent[]): GrepEvent[] {
  const words = new Map(events.map((e) => [e, titleWords(e.title)]));
  const dropped = new Set<GrepEvent>();
  const merged = new Map<GrepEvent, GrepEvent>();
  const runs = events.filter(isRun);

  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      const [a, b] = [runs[i], runs[j]];
      if (dropped.has(a) || dropped.has(b)) continue;
      if (a.source_id !== b.source_id) continue;
      if (a.start_date.slice(0, 10) !== b.start_date.slice(0, 10) || a.end_date !== b.end_date) continue;
      const wa = words.get(a)!;
      const wb = words.get(b)!;
      if (Math.min(wa.size, wb.size) === 0 || shared(wa, wb) / Math.min(wa.size, wb.size) < 0.8) continue;
      const score = (e: GrepEvent) => (e.daily_hours ? 1_000_000 : 0) + e.description.length;
      const [keep, lose] = score(b) > score(a) ? [b, a] : [a, b];
      dropped.add(lose);
      const base = merged.get(keep) ?? keep;
      merged.set(keep, { ...base, categories: mergeCategories(base.categories, lose.categories) });
    }
  }

  for (const run of runs) {
    if (dropped.has(run) || run.daily_hours || run.closed_dates?.length) continue;
    const first = run.start_date.slice(0, 10);
    const last = run.end_date!.slice(0, 10);
    const wr = words.get(run)!;
    const days = new Set(
      events
        .filter((e) => !e.all_day && e.source_id === run.source_id)
        .filter((e) => e.start_date.slice(0, 10) >= first && e.start_date.slice(0, 10) <= last)
        .filter((e) => {
          const we = words.get(e)!;
          const union = new Set([...wr, ...we]).size;
          return union > 0 && shared(wr, we) / union >= 0.6;
        })
        .map((e) => e.start_date.slice(0, 10)),
    );
    if (days.size >= 2) dropped.add(run);
  }

  return events.filter((e) => !dropped.has(e)).map((e) => merged.get(e) ?? e);
}
