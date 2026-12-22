# Get a GREP on WHEATON

A free, auto-updating events portal for Wheaton, Maryland and the towns around it:
Kensington, Glenmont, Silver Spring and Aspen Hill. It collects public event
calendars into one searchable page, puts Wheaton & Kensington Chamber of
Commerce events first, and can be installed on a phone like an app.

- **One list, many sources.** Chamber, Downtown Wheaton, Montgomery Parks,
  five nearby public libraries, the Town of Kensington and Downtown Silver Spring.
- **GREP search.** Type to filter instantly. Use `"exact phrase"` and `-exclude`
  (for example `holiday -virtual`). Press <kbd>/</kbd> anywhere to jump to the search box.
- **Filters.** One-tap pills for the common ones (Today, Wheaton, Free), and an
  *All Filters* panel with every timeframe, town, category and source, each
  showing how many events it would leave.
- **En español.** The whole site is also in Spanish at `/es/`. Event details stay
  as the organizers posted them (in English), and Spanish search words such as
  `gratis`, `niños` or `música` also find their English matches.
- **Shareable links.** Every search and filter is saved in the URL, so you can
  send someone exactly what you are looking at.
- **Calendars and feeds.** An "Add to calendar" (.ics) file for every event, plus
  subscribable feeds for all events (`/feed.ics`), Chamber events only
  (`/chamber.ics`) and RSS (`/feed.xml`).
- **Always credited.** Every event links back to its original page and names
  its source, and the footer shows when each source last updated.
- **Updates itself.** A GitHub Actions workflow re-collects events at 6 AM and
  6 PM Eastern and commits them. The host rebuilds the site from that commit.
- **Costs nothing to run.** It is a static site, so it fits the free tiers of
  Vercel or Cloudflare Pages, and GitHub Actions does the scheduled work.

---

## Run it on Windows

### 1. Install the tools (once)

You need Node.js 24 (or 22.23.4 and up) and Git. In PowerShell:

```powershell
winget install OpenJS.NodeJS.LTS
```

```powershell
winget install Git.Git
```

Close and reopen PowerShell so it picks up the new programs, then check them:

```powershell
node -v; npm -v; git --version
```

If PowerShell says running scripts is disabled when you use `npm`, allow
locally created scripts for your account:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

### 2. Install the project

From the project folder:

```powershell
npm ci
```

### 3. Start the site

```powershell
npm run dev
```

Open <http://localhost:4321>. The site shows the events already saved in
`data/events.json`.

### 4. Pull fresh events (optional)

```powershell
npm run sync
```

This contacts every source and takes about two minutes, mostly because some
sites ask visitors to wait between requests. Refresh the browser afterwards.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with live reload at http://localhost:4321 |
| `npm run sync` | Fetch events from every source into `data/` |
| `npm run sync -- --only mcpl,kensington` | Fetch only these sources; the others keep their saved events |
| `npm run sync -- --dry-run` | Fetch and report without writing any files |
| `npm test` | Run the tests (offline, against saved sample pages) |
| `npm run check` | Type-check the whole project |
| `npm run test:a11y` | Build the site and check it for accessibility problems with axe (WCAG 2.2 AA) in a real browser. Locally, add `PW_CHANNEL=chrome` (or `msedge`) to use an installed browser. CI runs this on every push |
| `npm run build` | Build the static site into `dist/` |
| `npm run preview` | Serve the built `dist/` folder at http://localhost:4321 |
| `npm run icons` | Regenerate the app icons in `public/` |

---

## How it works

```
 event sources                   scripts/fetch-events.ts            astro build
 (Chamber, parks,     ─────▶     fetch, clean up, tag,      ─────▶   dist/
  libraries, towns)              remove duplicates                    index.html
                                        │                             events.json
                                        ▼                             feed.ics, chamber.ics
                                 data/events.json                     feed.xml
                                 data/sync-status.json                ics/<id>.ics
                                 data/archive/YYYY-MM.json            sw.js
```

1. **Collect.** Each source has an adapter in `scripts/sources/` that reads its
   calendar and returns raw events.
2. **Normalize.** The pipeline (`scripts/lib/`):
   - converts times to Eastern;
   - strips HTML;
   - works out the town from the venue, ZIP code or address;
   - tags categories from keywords and the source's own labels;
   - spots free events;
   - tidies titles that repeat their own prefix ("Storytime: Storytime: Snow");
   - keeps a run of days (a light show, a skating season) as one event, with
     its daily hours and closed days when the source gives them. A run whose
     description lists performance times ("Dec 5 at 2 PM and 7 PM") becomes
     one event per performance instead;
   - gives each event a stable id.
3. **Merge.** Events listed by two sources are kept once, and the
   higher-priority source wins: the Chamber first, then Downtown Wheaton, and so on.
   One source posting an event twice (same start, place and title, reading "&"
   as "and") is merged into one copy. A source that lists the same run twice, or lists both a run and its
   individual performances, is cut down to one copy (the performances win).
   Past events move to `data/archive/`.
4. **Fail safely.** If a source is down or its page layout changes, its
   previously saved events are kept, the error is recorded in
   `data/sync-status.json`, and the footer shows a "stale" warning for that
   source. The other sources update normally. A source that suddenly returns
   nothing after returning several events counts as failed too.
5. **Build.** Astro turns the data into static files. The page shows the first
   40 events immediately and loads the rest from `/events.json`; search and
   filters run in the browser.

### Sources

| Source | Covers | How it's read |
| --- | --- | --- |
| Wheaton & Kensington Chamber of Commerce | Chamber events (spotlighted, highest priority) | The MembershipWorks calendar the Chamber's site embeds |
| Downtown Wheaton (WheatonMD.org) | Wheaton Urban District events | The site's event pages |
| Montgomery Parks | Wheaton Regional Park, Brookside Gardens, Brookside Nature Center, Wheaton Ice Arena, Sports Pavilion, Indoor Tennis | Each facility's public events list and event pages |
| Montgomery County Public Libraries | Wheaton, Kensington Park, Aspen Hill, Silver Spring and Long Branch branches | The library calendar's event data |
| Town of Kensington | Town events | Month pages' schema.org event data |
| Downtown Silver Spring | Downtown Silver Spring events | The site's calendar and event pages |

### Event fields

Every event in `data/events.json` has:

| Field | Example / meaning |
| --- | --- |
| `id` | Stable 16-character hash of source + title + start time |
| `title`, `description` | Plain text |
| `start_date`, `end_date` | ISO 8601 with offset, e.g. `2026-12-12T10:00:00-05:00`. `end_date` may be `null` |
| `all_day` | All-day events start at local midnight; `end_date` is the last day |
| `daily_hours` | Optional, runs of days only: `{ "start": "17:00", "end": null }`. `end` is `null` when only the opening time is known |
| `closed_dates` | Optional, runs of days only: days inside the run when it's closed, e.g. `["2026-12-24", "2026-12-25"]` |
| `timezone` | Always `America/New_York` |
| `venue_name`, `address` | As listed by the source |
| `town` | Wheaton, Kensington, Silver Spring, Glenmont, Aspen Hill or Nearby |
| `source_id`, `source_name`, `source_url` | Where it came from; `source_url` is the event's own page |
| `is_chamber_event` | `true` for Chamber events |
| `categories` | Any of Networking/Business, Free, Family & Kids, Outdoors/Parks, Arts & Culture, Civic |
| `is_free` | `true`, `false`, or `null` when the source doesn't say |
| `image_url` | Optional |
| `last_seen_at` | When the sync last saw this event |

### Shareable URLs

Filters are stored in the address bar, so any view can be bookmarked or shared:

| Parameter | Values |
| --- | --- |
| `q` | Search text, e.g. `q=jazz -virtual` |
| `chamber` | `1` for Chamber events only |
| `town` | `wheaton`, `kensington`, `silver-spring`, `glenmont`, `aspen-hill`, `nearby` (comma-separated) |
| `cat` | `business`, `free`, `family`, `outdoors`, `arts`, `civic` (comma-separated; all must match) |
| `src` | Source ids, e.g. `wk-chamber,mcpl` |
| `when` | `now`, `today`, `tonight`, `weekend`, `30d` (ignored by the week view; see below) |
| `view` | `week` for the week view, `saved` for the visitor's saved events (the list is the default) |
| `day` | A future day picked in the week view, e.g. `2026-12-12`. Left out for today and past days, so the link means "this week" |
| `event` | An event id, opened in the details panel |

Example: `/?when=weekend&town=wheaton,kensington&cat=free`.

Opening an event and switching between List, Week and Saved add a browser history entry, so Back closes the event or returns to the previous view. Filters, search and the week view's day update the current entry instead.

The same parameters work on the Spanish page: `/es/?when=weekend&cat=free`.

**What the time filters include.** *Happening now* is timed events that have
started and not ended, plus runs of days that are open at this hour by their
daily hours (when only the opening time is known, a run counts as open for
three hours after it). *Tonight* is timed events today that start at 5 PM or
later or are still going at 6 PM, plus runs whose hours reach the evening.
All-day listings without hours are left out of both, since there is no telling
whether they're open. Every date filter skips a run's closed days.

**What the numbers count.** The number beside each filter option is how many
events would match if you picked that option, with your other filters as they
are. Options within one group (two towns, two sources) add together, so their
numbers can add up to more than the events showing for one of them. In the
week view, the numbers ignore the time filter, and each day's number counts the
events that start that day; runs of days are listed below it under *Also
running this day*.

### Layout and colors

Everything sits in one centered column (1040px at most): the search box, one row
of filters, up to three highlight cards, then a thread for each day. Event details,
*All Filters* and *New to Wheaton?* open in a panel, from the right on wide
screens and from the bottom on phones. Phones also get a tab bar along the bottom.

- **Threads.** The list is nested like a discussion thread: days, then morning,
  afternoon and evening (on days with five or more events), then events. Any
  heading, or the line beside its events, folds that branch. The first couple of
  days start open and the rest folded, and the arrows in a day's heading go to
  the previous or next day. The rules are in `src/lib/threads.ts`.
- **Order.** Each day lists timed events first. Runs of days that are already
  open (exhibits, skating) are in their own *Ongoing* thread below today.
- **Highlights** (`src/lib/highlights.ts`) are picked by rule: the next Chamber
  event, the best-known run open today, and one event coming up, favoring
  markets, festivals and shows in Wheaton and Kensington. They hide while
  searching or filtering.
- **Colors** are Wheaton's red, gold, white and black plus neutral grays, defined
  once per theme at the top of `src/styles/global.css`. Event times are gold on
  dark and red on light.

`tests/a11y/layout.pw.ts` checks how many events fit on common screens.

### Install as an app

The site is a Progressive Web App:

- **Phones:** use **Add to Home Screen** (iPhone Safari) or **Install app** (Android Chrome).
- **Offline:** a service worker keeps the latest events available without a connection.
- **Shortcuts:** the home-screen icon offers Chamber events, This weekend and Free events.
- **Spanish:** installing from `/es/` gives a Spanish app (`public/es/manifest.webmanifest`).

### Languages

English is at `/` and Spanish at `/es/`. Every piece of the site's own text is in
`src/i18n/ui.ts`, one dictionary per language; the "New to Wheaton?" links are
translated in `src/lib/resources.ts` and dates and times in `src/lib/time.ts`.

- Spanish uses *usted*, as county services do.
- Event titles and descriptions are not translated. On the Spanish page they are
  marked `lang="en"`, so screen readers pronounce them correctly and browser
  translation can still translate them.
- Search understands common Spanish words (`SPANISH_SEARCH_TERMS` in
  `src/lib/filters.ts`): `gratis` finds "free", `biblioteca` finds "library".
- The header links to the other language and keeps the current search and filters.
  Visitors whose device prefers Spanish see an offer of the Spanish page on the
  English one; nobody is redirected.
- To add a language: add it to `src/i18n/lang.ts`, add its dictionary to
  `src/i18n/ui.ts` (TypeScript lists anything missing), add its text to
  `src/lib/resources.ts`, and add `src/pages/<code>/index.astro` and a manifest.

---

## Deploy it for free

### 1. Put the project on GitHub

Create an empty repository on GitHub (no README), then from the project folder:

```powershell
git add -A
```

```powershell
git commit -m "Initial commit"
```

```powershell
git remote add origin https://github.com/YOUR-NAME/get-a-grep-on-wheaton.git
```

```powershell
git push -u origin main
```

Two workflows come with it:

- **CI** (`.github/workflows/ci.yml`) runs the tests, the type check and a
  build on every push and pull request.
- **Update events** (`.github/workflows/update-events.yml`) syncs events twice a day.

### 2a. Host on Vercel

1. In Vercel, choose **Add New → Project** and import the repository. Vercel
   detects Astro, so you can keep the default **Build Command** (`npm run build`)
   and **Output Directory** (`dist`).
2. Optional: under **Environment Variables**, set `SITE_URL` to your custom
   domain (for example `https://grepwheaton.org`). Without it the site uses the
   project's production `*.vercel.app` address in feed links.
3. Deploy. Each data commit from the workflow triggers a new deployment.

### 2b. Or host on Cloudflare Pages

1. In Cloudflare, go to **Workers & Pages → Create → Pages → Connect to Git**
   and pick the repository.
2. Choose framework preset **Astro**, build command `npm run build`, output
   directory `dist`.
3. Add environment variables:
   - `NODE_VERSION` = `24`
   - `SITE_URL` = your site's address, for example `https://grep-wheaton.pages.dev`
     or your custom domain. **Set this on Cloudflare.** Without it, feed links
     point at each deployment's one-off preview address.
4. Save and deploy.

### 3. Optional: identify the sync to site owners

In GitHub, open **Settings → Secrets and variables → Actions → Variables** and
add a repository variable `SITE_URL` with your public address. The sync puts it
in its User-Agent (`GetAGrepOnWheaton/1.0; +https://…`), so the sites it reads
know who is visiting and where their events appear.

---

## Automatic updates

`.github/workflows/update-events.yml` runs at **6:00 AM and 6:00 PM Eastern**
every day. It runs `npm ci`, then the tests, then `npm run sync`, and commits
`data/` if anything changed. The commit makes Vercel or Cloudflare rebuild the
site, and the page's "Last synced" stamp updates.

- **Time zones.** GitHub's schedule uses UTC, so the workflow lists both the
  daylight-saving and the standard-time schedule. A small first job skips
  whichever one doesn't match today, which keeps runs at 6 and 6 local time all
  year. GitHub can start scheduled runs a few minutes late at busy times.
- **Run it now.** Go to **Actions → Update events → Run workflow**.
  Optionally list source ids to sync only those. Or, with the GitHub CLI:

  ```powershell
  gh workflow run update-events.yml
  ```

- **When a source breaks.** The run still succeeds and other sources update.
  The failing source gets a warning in the run summary and a stale notice in the
  site footer, and keeps its last good events. The run fails only if every
  source fails, or if the tests fail; nothing is committed in either case.
- **Inactive repositories.** GitHub pauses scheduled workflows in public
  repositories with no activity for 60 days. If that happens, re-enable the
  workflow from the Actions tab.

## Being a good neighbor

The sync reads other organizations' public calendars, so it is built to be polite:

- It follows each site's `robots.txt`, including `Crawl-delay`. Pages a site
  asks bots not to visit are skipped. For example, Montgomery Parks blocks its
  search endpoints, so only facility event pages are read. The Town of
  Kensington blocks URLs with query strings, so plain month pages are used.
- It makes one request at a time per site, at least one second apart, and backs
  off when a server is busy (HTTP 429 or 5xx).
- It identifies itself with a descriptive User-Agent.
- It runs twice a day, not continuously. A full sync makes about 125 requests
  in total.
- Every event credits and links to the original page, and descriptions are
  trimmed.
- If a site blocks automated access, set `enabled: false` on its adapter
  instead of working around the block.

This project is not affiliated with any of the organizations whose events it lists.

## Adding a source

See **[docs/adding-a-source.md](docs/adding-a-source.md)**. It covers:

- writing an adapter;
- reusing the built-in parsers (MembershipWorks, schema.org JSON-LD, Communico
  libraries, Montgomery Parks, and the city-site CMS used by WheatonMD.org);
- saving sample pages as test fixtures;
- registering the source.

## Project layout

```
.github/workflows/    update-events.yml (twice-daily sync), ci.yml
data/                 events.json, sync-status.json, archive/   ← written by the sync
docs/                 adding-a-source.md
public/               manifest.webmanifest, es/manifest.webmanifest,
                      favicon.svg, icons/
scripts/
  fetch-events.ts     the sync entry point
  generate-icons.ts
  lib/                http (polite client), robots, dates, text, towns,
                      categorize, normalize, dedupe, store
  sources/            one adapter per source, index.ts registry
    platforms/        reusable parsers for common calendar software
src/
  components/         HomePage (the page, in any language), EventExplorer
                      (search & filters), HighlightStrip, Thread, EventCard,
                      EventDetail, WeekView, NewResidentPanel, SiteFooter
  i18n/               languages, the English and Spanish dictionaries
  layouts/            BaseLayout.astro
  lib/                shared by pages and tests: event types, filters,
                      highlights, threads, time formatting, ics and rss builders, resources
  pages/              index.astro, es/index.astro, 404.astro, events.json, feed.ics,
                      chamber.ics, feed.xml, ics/[id].ics, sw.js
  styles/global.css   Tailwind theme
tests/                vitest tests and fixtures/ (saved sample pages)
```

## Troubleshooting

- **The site shows no events.** Run `npm run sync`, or check that
  `data/events.json` has events whose dates haven't passed.
- **A source shows "stale" in the footer.** Look at its `error` in
  `data/sync-status.json`. The site may have changed its layout. Save a fresh
  sample page into `tests/fixtures/`, update the parser until `npm test` passes,
  then run `npm run sync -- --only <source-id>`.
- **Times look off by an hour in tests.** The tests set `TZ=America/New_York`
  themselves through `vitest.config.ts`. Run them with `npm test` rather than
  calling vitest some other way.
- **"Add to calendar" downloads a file instead of opening the calendar.**
  That's normal on desktop: open the downloaded `.ics` file. On iPhone it opens
  the calendar prompt directly.
