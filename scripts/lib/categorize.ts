import type { Category } from '../../src/lib/event.ts';

/**
 * Keyword rules. "strong" patterns are specific enough to trust anywhere,
 * including long descriptions. "weak" patterns are only checked against the
 * title and the source's own labels, where they are much less likely to be
 * a passing mention ("bring your family", "start" containing "art", ...).
 */
const RULES: Array<{ category: Exclude<Category, 'Free'>; strong: RegExp; weak?: RegExp }> = [
  {
    category: 'Networking/Business',
    strong:
      /\b(networking|mixer|chamber of commerce|ribbon[- ]cutting|small business|entrepreneur\w*|business expo|job fair|career fair|b2b|green drinks)\b/i,
    // No bare "chamber": it matched film titles like "The Echo Chamber".
    // Chamber events get this category from their adapter.
    weak: /\b(business|career|jobs?|resume|professional|startup|expo|after hours|workforce|job training|training program)\b/i,
  },
  {
    category: 'Family & Kids',
    strong:
      /\b(storytime|story time|toddlers?|preschool(ers)?|infants?|kids|children'?s?|tweens?|teens?|homeschool|family[- ]friendly|ages? \d+\s*(-|–|to)\s*\d+|grades? (k|\d))\b/i,
    weak: /\b(family|families|youth|child|baby|babies|elementary|camp|santa|puppet|lego|school break|early childhood|tree lighting|menorah lighting|parade)\b/i,
  },
  {
    category: 'Outdoors/Parks',
    strong:
      /\b(hike|hiking|trail walk|nature walk|bird(ing|watching)|weed warrior|campfire|orienteering|stream clean[- ]?up|tree planting|garden tour)\b/i,
    // "Kensington Park" (a library), "Takoma Park" and "Langley Park" are
    // place names, not parks.
    weak: /\b((?<!\b(?:kensington|takoma|langley) )parks?|garden|gardens|nature|outdoors?|trail|trails|wildlife|plants?|horticulture|ice skating|skate|farmers'? market)\b/i,
  },
  {
    category: 'Arts & Culture',
    strong:
      /\b(concert|jazz|orchestra|theat(er|re)|exhibit(ion)?|gallery|film screening|poetry|open mic|art show|dance performance|museum|calligraphy|painting class|book club|author talk|cultural festival)\b/i,
    weak: /\b(art|arts|artist|music|musical|dance|dancing|film|movie|craft|crafts|culture|cultural|history|historical|heritage|festival|pop[- ]up|antique|glass|composers?|choir|singing|sing-?along|band|live music|comedy|comedian|presents|showcase|tribute|symphony|opera|ballet|cinema|screening|afi|carol\w*|jam sessions?|paint(ing)?|revels|\w+fest|(holiday|christmas|gift|craft|makers?|artisan) (market|fair|bazaar)|the fillmore|quarry house|strathmore|round house|black box|lumina)\b/i,
  },
  {
    category: 'Civic',
    strong:
      /\b(town council|council meeting|public hearing|community meeting|community forum|board meeting|town hall meeting|voter|election|citizenship|toy drive|food drive|blood drive|clean[- ]?up|recycling|public safety|budget forum)\b/i,
    // "Volunteer" counts only in titles and tags (descriptions mention
    // volunteers in passing); "community" alone (community center,
    // community sing) is not civic; nor is "outreach", which the libraries
    // use as an internal tag ("Goal 2: Teen Outreach") on teen craft clubs.
    weak: /\b(council|committee|commission|civic|government|town hall|meeting|volunteer\w*|donat\w+|toys for tots|police|fire department|fire and rescue|library card|tax help|information table|housing|flood)\b/i,
  },
];

const FREE_YES =
  /(?<![-\w])free\b(?!\s*(parking|wi-?fi|refills?|shipping|consultation|estimate|trial|gift))|\bno (cost|charge|fee)\b|\$0(\.00)?\b|\bcomplimentary admission\b/i;
const PAID = /\$\s?\d|\b(tickets?|admission|registration fee|fee:|cost:)\s*\$?\d/i;

/**
 * Age-group labels some sources attach (the libraries do: "Baby", "Preschool",
 * "Emerging Adult", ...). When present they decide Family & Kids outright,
 * because they are more reliable than words in the description.
 */
const AGE_LABEL =
  /^(babies|baby|infants?|toddlers?|preschool|pre-k|elementary( school)?|middle school|high school|tweens?|teens?|kids|children|youth|family|families|all ages|emerging adults?|adults?|older adults?|seniors?)$/i;
const CHILD_AGE =
  /^(babies|baby|infants?|toddlers?|preschool|pre-k|elementary( school)?|middle school|tweens?|kids|children|youth|family|families|all ages)$/i;
const TEEN_AGE = /^(high school|teens?)$/i;
const ADULT_AGE = /^(emerging adults?|adults?|older adults?|seniors?)$/i;

/**
 * Venue names are only used to spot performance venues. (Checking them
 * against every rule went wrong: library rooms are called "Meeting Room A"
 * and Kensington's events are at "Town Hall", which made them all Civic.)
 */
const ARTS_VENUE =
  /\b(the fillmore|quarry house|afi silver|strathmore|round house|black box|lumina|music center|theat(er|re)|gallery|museum)\b/i;

/** Titles that say the event is for grown-ups ("for Adults", "55+", "21+"). */
const ADULTS_ONLY = /\b(adults?|seniors?)\b|\b(18|21|50|55)\+/i;
const KID_WORDS = /\b(kids?|children|family|families|teens?|tweens?|toddlers?|preschool|baby|babies|youth|storytime)\b/i;

export interface CategorizeInput {
  title: string;
  description?: string;
  /** Labels the source itself attached (tags, categories, age groups). */
  hints?: string[];
  /** Venue name: well-known performance venues imply Arts & Culture. */
  venue?: string | null;
  /** Categories every event from this source gets. */
  defaults?: Category[];
}

/**
 * Donation drives and fundraisers, spotted in the title, the source's labels
 * or the first sentence of the description ("Your DONATION could make a
 * great difference this year.").
 */
const GIVING_DRIVE =
  /\b(donations?|donate|fundrais\w*|(toy|food|coat|clothing|blood|book|supply|school supply) drive|toys for tots)\b/i;

function firstSentence(text: string): string {
  return text.split(/(?<=[.!?])\s|\n/, 1)[0] ?? '';
}

/** Treat curly quotes like straight ones, so "Farmers’ Market" matches. */
function straighten(text: string): string {
  return text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

/**
 * true when the source says the event is only for kids and/or teens, false
 * when it says only adults, and null when it says nothing or "all ages"
 * (then the wording decides).
 */
function familyFromAges(hints: string[]): boolean | null {
  const ages = hints
    .flatMap((h) => h.split(','))
    .map((h) => h.trim())
    .filter((h) => AGE_LABEL.test(h));
  if (ages.length === 0) return null;
  const young = ages.some((a) => CHILD_AGE.test(a) || TEEN_AGE.test(a));
  const adult = ages.some((a) => ADULT_AGE.test(a));
  if (young && !adult) return true;
  if (adult && !ages.some((a) => CHILD_AGE.test(a))) return false;
  return null;
}

export function categorize(input: CategorizeInput): Category[] {
  const hints = input.hints ?? [];
  const title = straighten(input.title);
  const focused = straighten([input.title, ...hints].join(' \n '));
  const description = straighten(input.description ?? '');
  const everything = `${focused} \n ${description}`;
  // A donation drive or fundraiser is Civic. It doesn't get the source's
  // usual category (a Chamber drive isn't networking), and kids mentioned only
  // in its description (another drive "for children") don't make it a kids' event.
  const drive = GIVING_DRIVE.test(focused) || GIVING_DRIVE.test(firstSentence(description));
  const found = new Set<Category>(drive ? ['Civic'] : (input.defaults ?? []));
  for (const rule of RULES) {
    const text = drive && rule.category === 'Family & Kids' ? focused : everything;
    if (rule.strong.test(text) || rule.weak?.test(focused)) found.add(rule.category);
  }
  if (input.venue && ARTS_VENUE.test(input.venue)) found.add('Arts & Culture');

  const family = familyFromAges(hints);
  if (family === true) found.add('Family & Kids');
  else if (family === false) found.delete('Family & Kids');
  else if (ADULTS_ONLY.test(title) && !KID_WORDS.test(title)) found.delete('Family & Kids');

  return [...found];
}

/**
 * Best guess at whether an event is free from its text.
 * Returns null when the text doesn't say either way.
 */
export function detectFree(text: string): boolean | null {
  if (FREE_YES.test(text)) return true;
  if (PAID.test(text)) return false;
  return null;
}
