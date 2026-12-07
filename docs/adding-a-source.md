# Adding an event source

A source is one public calendar: a town, a library system, a venue, a civic
association. Each one is a small **adapter** file in `scripts/sources/` that
fetches the calendar and returns a list of raw events. The shared pipeline
handles everything else:

- times and time zones;
- turning HTML into text;
- working out the town and categories;
- detecting free events;
- ids, duplicates, archiving and error handling.

Adding a source usually means about 20–80 lines of adapter code, one saved
sample page and one test file.

## 0. Check that you may

Before writing code, open the site in a browser and check:

1. **`robots.txt`** (`https://example.org/robots.txt`).
   - The sync obeys it automatically, so a disallowed page just won't load.
   - Note any `Disallow` rule that covers the calendar, and any `Crawl-delay`.
     A delay of 10 seconds with 30 pages to read means a five-minute sync for
     that source.
2. **Terms of use.** Skip sites that forbid automated access or reuse of their listings.
3. **A better door.** Many calendars offer an iCal (`.ics`) feed, an RSS feed
   or a JSON API. These are lighter for the site and sturdier than reading
   HTML. Look for "Subscribe", "Export" or "iCal" links, and for
   `<script type="application/ld+json">` in the page source.

If a site blocks automated visitors (CAPTCHAs, 403 errors for bots), leave it
out. Don't work around the block.

## 1. Recognize the platform

Many local calendars run on the same few products. If yours does, the parser
is already written:

| Platform | How to recognize it | Parser |
| --- | --- | --- |
| **The Events Calendar** (WordPress) and any site with schema.org events | `application/ld+json` blocks with `"@type": "Event"` in the page source | `platforms/schema-org.ts`: `parseJsonLdEvents`, `schemaEventToRaw` |
| **MembershipWorks** (chambers, associations) | An embedded calendar loading from `membershipworks.com` with an org id | `platforms/membershipworks.ts`: `fetchMembershipWorks(ctx, orgId, pageUrl)` |
| **Communico** (libraries) | Calendar URLs like `*.libnet.info/events` | `platforms/communico.ts`: `fetchCommunico(ctx, { baseUrl, branches, days })` |
| **WheatonMD.org's city CMS** (ctycms) | Event pages with "Event Date" / "Location" blocks like `wheatonmd.org/events` | `platforms/ctycms.ts`: `fetchCtyCmsSite(ctx, { listingUrls })` |
| **Montgomery Parks** facility pages | `montgomeryparks.org/parks-and-trails/...` pages with an events list | `platforms/mncppc-parks.ts`: `fetchParksFacilities(ctx, facilities)` |

For example, the whole Downtown Wheaton adapter is:

```ts
export const wheatonUrbanDistrict: SourceAdapter = {
  id: 'wheaton-urban-district',
  name: 'Downtown Wheaton (WheatonMD.org)',
  homepage: 'https://www.wheatonmd.org/events',
  defaultTown: 'Wheaton',
  priority: 80,
  fetchEvents: (ctx) => fetchCtyCmsSite(ctx, { listingUrls: ['https://www.wheatonmd.org/events'] }),
};
```

If the platform is new but likely to come up again, put its parser in
`scripts/sources/platforms/` so the next source can reuse it.

## 2. Write the adapter

Create `scripts/sources/<your-id>.ts`. Here is a custom HTML adapter for a
made-up civic association. It uses cheerio and the shared date helpers:

```ts
import * as cheerio from 'cheerio';
import { parseHumanDate, parseTimeRange, resolveDayAndTime } from '../lib/dates.ts';
import { absoluteUrl, oneLine } from '../lib/text.ts';
import type { RawEvent, SourceAdapter, SourceContext } from './types.ts';

const CALENDAR_URL = 'https://example.org/calendar';

/** Pure function: HTML in, events out. This is what the test exercises. */
export function parseExampleCalendar(html: string, ctx: Pick<SourceContext, 'now' | 'horizon'>): RawEvent[] {
  const $ = cheerio.load(html);
  const events: RawEvent[] = [];
  $('.event-item').each((_, el) => {
    const item = $(el);
    const title = oneLine(item.find('.event-title').text());
    const day = parseHumanDate(item.find('.event-date').text()); // "Sat, Dec 12, 2026"
    const url = absoluteUrl(item.find('a').attr('href'), CALENDAR_URL);
    if (!title || !day || !url) return; // skip anything incomplete
    if (day < ctx.now.startOf('day') || day > ctx.horizon) return;

    const times = resolveDayAndTime(day, parseTimeRange(item.find('.event-time').text())); // "6 - 8pm"
    events.push({
      title,
      description: item.find('.event-summary').html(), // HTML is fine; it gets cleaned
      start: times.start,
      end: times.end,
      allDay: times.allDay,
      venueName: oneLine(item.find('.event-venue').text()) || null,
      url,
    });
  });
  return events;
}

export const exampleCivic: SourceAdapter = {
  id: 'example-civic',
  name: 'Example Civic Association',
  homepage: CALENDAR_URL,
  defaultTown: 'Glenmont',
  defaultCategories: ['Civic'],
  priority: 40,
  async fetchEvents(ctx) {
    const html = await ctx.http.getText(CALENDAR_URL);
    return parseExampleCalendar(html, ctx);
  },
};
```

Keep the parsing in a pure function, separate from fetching. Then the test can
feed it a saved page without touching the network.

### The adapter settings

| Field | Meaning |
| --- | --- |
| `id` | Short, lowercase, hyphenated, and permanent. It is part of every event id and of `?src=` links, so changing it later breaks saved links and calendar subscriptions. |
| `name` | Shown on every event card as "via …" and in the footer. Use the organization's own name. |
| `homepage` | The calendar page a person would visit. The footer links to it. |
| `priority` | When two sources list the same event (same title and start minute), the higher number is kept. Chamber is 100, Downtown Wheaton 80, Parks 70, libraries and Kensington 60, Downtown Silver Spring 50. A small neighborhood source might be 40. |
| `isChamber` | Only for the Chamber's own calendar. It marks events as Chamber events. |
| `defaultTown` | Used when an event's venue and address don't reveal the town. |
| `defaultCategories` | Added to every event from this source, e.g. `['Outdoors/Parks']` for a nature center. |
| `horizonDays` | Look-ahead window. The default is 60 days; the Chamber uses 180. Keep it short for busy sites. |
| `timeoutMs` | Give up after this long (default 3 minutes). Raise it for sites with a crawl delay. |
| `enabled` | Set to `false` to pause the source without deleting it. |

### What `fetchEvents` receives

`ctx` has:

- `ctx.now`: the current time, in Eastern.
- `ctx.horizon`: the latest start date to include.
- `ctx.log(message)`: progress messages, shown in the sync output.
- `ctx.http.getText(url)` and `ctx.http.getJson(url)`.

**Always use `ctx.http`, never `fetch` directly.** It does the polite part for you:

- checks `robots.txt` and throws `RobotsDisallowedError` for blocked pages;
- honors `Crawl-delay` and spaces requests to the same site at least one second apart;
- sends the project's User-Agent;
- retries on 429 and 5xx errors;
- times out stuck requests.

It also accepts `{ method: 'POST', body: new URLSearchParams(...) }` for form-style APIs.

### What to return: `RawEvent`

| Field | Rules |
| --- | --- |
| `title` | Required. Plain text. |
| `start` | Required. A Luxon `DateTime` **in America/New_York**. Use the helpers in `scripts/lib/dates.ts` (next section) rather than `new Date()`. |
| `end` | Optional. Leave it out when unknown, and don't guess. For all-day events, it is midnight of the **last** day (inclusive). |
| `allDay` | `true` when the source gives a date but no time. |
| `url` | Required. The event's own page if it has one, otherwise the calendar page. It must be `http(s)`. |
| `description` | HTML or text. It is cleaned and trimmed to 1,500 characters. |
| `venueName`, `address` | As the source shows them. These are used to work out the town. |
| `town` | Only when the source states the town outright. Otherwise leave it out and let the pipeline infer it. |
| `categoryHints` | The source's own tags or age groups, e.g. `['Kids', 'Music']`. These feed the categorizer. |
| `isFree` | `true` or `false` only when the source says so. Otherwise leave it out; the pipeline looks for "free" in the text. |
| `imageUrl` | Optional. |

Don't filter out canceled events or overly long spans yourself. The pipeline
drops titles that say "Canceled" or "Postponed", and anything spanning more
than 92 days.

### Date helpers (`scripts/lib/dates.ts`)

| Helper | Use it for |
| --- | --- |
| `fromWallClock('2026-12-12 18:00:00')` | Timestamps without a trustworthy offset. They are read as Eastern time. |
| `DateTime.fromISO(value, { zone: ZONE })` | Real ISO timestamps with a correct offset. |
| `parseHumanDate('Saturday, Dec 12, 2026')` | Dates written out for people. The weekday, ordinals and "Sept" are handled. |
| `parseTimeRange('6 - 8:30pm')` | Time ranges: `-`, `–`, "to", "noon", and an am/pm shared from the end. |
| `resolveDayAndTime(day, range)` | Combines the two. No range means all-day, and an end before the start rolls to the next day. |

Text helpers live in `scripts/lib/text.ts`: `htmlToText`, `oneLine`,
`absoluteUrl` and `decodeEntities`.

## 3. Save a sample page as a test fixture

Make a folder `tests/fixtures/<your-id>/` and save one real response into it.
In PowerShell, from the project folder (Windows 10 and later include `curl.exe`):

```powershell
New-Item -ItemType Directory -Force tests\fixtures\example-civic
```

```powershell
curl.exe -A "Mozilla/5.0 (compatible; GetAGrepOnWheaton/1.0; community events aggregator)" -o tests\fixtures\example-civic\calendar.html https://example.org/calendar
```

Then edit the saved file:

- Trim it down to the parts the parser needs. Delete navigation, footers,
  scripts and inline images, so the fixture is small and the test is easy to read.
- Remove personal details that don't belong in a public repository, such as
  private individuals' phone numbers or email addresses.
- Keep a few varied events: one with a time range, one all-day, one with odd
  formatting.

The tests pretend "now" is the moment in `tests/helpers.ts` (`FIXTURE_NOW`).
If your fixture's events fall outside that window, pass your own `now` to
`windowAround(...)`.

## 4. Write a test

Create `tests/sources/<your-id>.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { normalizeEvent } from '../../scripts/lib/normalize.ts';
import { exampleCivic, parseExampleCalendar } from '../../scripts/sources/example-civic.ts';
import { fixture, iso, windowAround } from '../helpers.ts';

describe('Example Civic Association', () => {
  const events = parseExampleCalendar(fixture('example-civic/calendar.html'), windowAround());

  it('finds every upcoming event', () => {
    expect(events).toHaveLength(4);
  });

  it('reads times in Eastern time', () => {
    const meeting = events.find((e) => e.title === 'Monthly Meeting')!;
    expect(iso(meeting.start)).toBe('2026-12-10T19:00:00-05:00');
    expect(iso(meeting.end)).toBe('2026-12-10T20:30:00-05:00');
  });

  it('normalizes into the site schema', () => {
    const event = normalizeEvent(events[0], exampleCivic, '2026-12-07T15:30:00-05:00')!;
    expect(event.town).toBe('Glenmont');
    expect(event.categories).toContain('Civic');
    expect(event.source_url).toMatch(/^https:\/\/example\.org\//);
  });
});
```

Run it:

```powershell
npm test
```

## 5. Register the source

Add the adapter to the list in `scripts/sources/index.ts`:

```ts
import { exampleCivic } from './example-civic.ts';

export const SOURCES: SourceAdapter[] = [
  wkChamber,
  // ...
  exampleCivic,
];
```

After its first real sync, it also shows up in the source filter chips and the
footer's source list, which are built from `data/sync-status.json`.

## 6. Try it for real

```powershell
npm run sync -- --only example-civic --dry-run
```

This fetches the live site, prints how many events were found and any errors,
and writes nothing. When the numbers look right, run it without `--dry-run`,
then look at the result:

```powershell
npm run sync -- --only example-civic
```

```powershell
npm run dev
```

At http://localhost:4321, check that:

- titles, times and towns look right;
- the "via" credit and "Event page" link point to the right place;
- events aren't duplicated with another source.

## When the categories or town come out wrong

- **Categories** come from keyword rules in `scripts/lib/categorize.ts`.
  - **Strong** words (e.g. "storytime", "hike", "concert") count anywhere,
    including in descriptions.
  - **Weak** words (e.g. "family", "park", "art") count only in titles and in
    the source's own tags, because descriptions mention them in passing.
  - If a source repeats boilerplate in every description (attendance or
    accessibility notes), strip it in the adapter. See `MCPL_BOILERPLATE` in
    `scripts/sources/mcpl.ts`.
  - Add a case to `tests/lib/classify.test.ts` for any rule you change.
- **Towns** come from `scripts/lib/towns.ts`, which tries venue names first,
  then ZIP codes, then the address, then the adapter's `defaultTown`. ZIP
  20906 is shared by Wheaton, Aspen Hill and Glenmont, so it is deliberately
  not mapped. Add venue keywords instead.

## When a source breaks later

Sites redesign. When one does, the sync keeps that source's last good events
and marks it stale in the footer. The GitHub Actions run summary shows a
warning. To fix it:

1. Save a fresh fixture next to the old one.
2. Update the parser until the tests pass with both fixtures.
3. Run `npm run sync -- --only <id>`.

If the site now blocks automated access, set `enabled: false` on the adapter
and leave it off.

## Checklist

- [ ] `robots.txt` and the terms allow it, and you're using the lightest option (feed, API or JSON-LD before HTML)
- [ ] Adapter in `scripts/sources/`, with parsing in a pure function
- [ ] All requests go through `ctx.http`
- [ ] Times are Eastern; all-day events are flagged; `url` is the event's own page
- [ ] Trimmed fixture in `tests/fixtures/<id>/` with no personal details
- [ ] Test in `tests/sources/`; `npm test` passes
- [ ] Registered in `scripts/sources/index.ts`
- [ ] `npm run sync -- --only <id> --dry-run` looks right
