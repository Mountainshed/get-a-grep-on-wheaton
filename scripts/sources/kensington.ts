import { parseJsonLdEvents, schemaEventToRaw } from './platforms/schema-org.ts';
import type { RawEvent, SourceAdapter } from './types.ts';

/**
 * Town of Kensington (tok.md.gov), a WordPress site running The Events
 * Calendar. Its robots.txt disallows URLs with query strings and asks for a
 * 10-second crawl delay, so this reads the plain month pages
 * (/event/month/YYYY-MM/) and their schema.org JSON-LD. The HTTP client
 * applies the crawl delay automatically.
 */
export const kensington: SourceAdapter = {
  id: 'kensington',
  name: 'Town of Kensington',
  homepage: 'https://tok.md.gov/events/',
  defaultTown: 'Kensington',
  priority: 60,
  timeoutMs: 4 * 60_000,
  async fetchEvents(ctx) {
    const months = new Set<string>();
    for (let m = ctx.now.startOf('month'); m <= ctx.horizon; m = m.plus({ months: 1 })) {
      months.add(m.toFormat('yyyy-MM'));
    }
    const events: RawEvent[] = [];
    for (const month of months) {
      const html = await ctx.http.getText(`https://tok.md.gov/event/month/${month}/`);
      const found = parseJsonLdEvents(html)
        .map((e) => schemaEventToRaw(e, { trustWallClock: true }))
        .filter((e): e is RawEvent => e !== null);
      ctx.log(`${month}: ${found.length} events`);
      events.push(...found);
    }
    return events;
  },
};
