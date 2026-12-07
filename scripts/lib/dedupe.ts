import { CATEGORIES, type Category, type GrepEvent } from '../../src/lib/event.ts';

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

/** Title reduced to lowercase letters and digits, for cross-source matching. */
export function titleKey(title: string): string {
  return title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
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
      // Same source, same title and time but different id can't happen;
      // keep both defensively by giving the second its own key.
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
