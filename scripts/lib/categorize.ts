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
    weak: /\b(business|career|jobs?|resume|professional|startup|chamber|expo|after hours)\b/i,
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
    weak: /\b(art|arts|artist|music|musical|dance|dancing|film|movie|craft|crafts|culture|cultural|history|historical|heritage|festival|pop[- ]up|antique|glass|composers?|choir|singing|sing-?along|band|live music|comedy|comedian|presents|showcase|tribute|symphony|opera|ballet|cinema|screening|afi)\b/i,
  },
  {
    category: 'Civic',
    strong:
      /\b(town council|council meeting|public hearing|community meeting|board meeting|town hall meeting|voter|election|citizenship|toy drive|food drive|blood drive|clean[- ]?up|volunteer\w*|recycling|public safety|budget forum)\b/i,
    weak: /\b(council|committee|commission|civic|government|community|town hall|meeting|volunteer|donat\w+|toys for tots|police|fire department|library card|tax help)\b/i,
  },
];

const FREE_YES =
  /(?<![-\w])free\b(?!\s*(parking|wi-?fi|refills?|shipping|consultation|estimate|trial|gift))|\bno (cost|charge|fee)\b|\$0(\.00)?\b|\bcomplimentary admission\b/i;
const PAID = /\$\s?\d|\b(tickets?|admission|registration fee|fee:|cost:)\s*\$?\d/i;

export interface CategorizeInput {
  title: string;
  description?: string;
  /** Labels the source itself attached (tags, categories, age groups). */
  hints?: string[];
  /** Categories every event from this source gets. */
  defaults?: Category[];
}

export function categorize(input: CategorizeInput): Category[] {
  const focused = [input.title, ...(input.hints ?? [])].join(' \n ');
  const everything = `${focused} \n ${input.description ?? ''}`;
  const found = new Set<Category>(input.defaults ?? []);
  for (const rule of RULES) {
    if (rule.strong.test(everything) || rule.weak?.test(focused)) found.add(rule.category);
  }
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
