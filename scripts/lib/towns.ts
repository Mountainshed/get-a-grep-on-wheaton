import type { Town } from '../../src/lib/event.ts';

/**
 * Keywords that place an event in a town when they appear in the venue name
 * or address. Order matters: more specific places first.
 */
const TOWN_KEYWORDS: Array<[Exclude<Town, 'Nearby'>, RegExp]> = [
  ['Glenmont', /\bglenmont\b/i],
  ['Aspen Hill', /\baspen hill\b/i],
  ['Kensington', /\bkensington\b/i],
  ['Wheaton', /\b(wheaton|brookside (gardens|nature center))\b/i],
  ['Silver Spring', /\bsilver spring\b/i],
];

/**
 * ZIP codes that clearly belong to one community. Mailing addresses in Wheaton
 * often say "Silver Spring, MD 20902", so ZIP beats the city name.
 * 20906 is split between Aspen Hill, Glenmont and Wheaton, so it is left out.
 */
const ZIP_TOWNS: Record<string, Exclude<Town, 'Nearby'>> = {
  '20902': 'Wheaton',
  '20895': 'Kensington',
  '20853': 'Aspen Hill',
  '20901': 'Silver Spring',
  '20903': 'Silver Spring',
  '20904': 'Silver Spring',
  '20905': 'Silver Spring',
  '20910': 'Silver Spring',
};

export interface TownInput {
  venueName?: string | null;
  address?: string | null;
}

function keywordTown(text: string | null | undefined): Town | null {
  if (!text) return null;
  for (const [town, pattern] of TOWN_KEYWORDS) {
    if (pattern.test(text)) return town;
  }
  return null;
}

function zipTown(address: string | null | undefined): Town | null {
  if (!address) return null;
  const zips = address.match(/\b(20\d{3})(?:-\d{4})?\b/g);
  const zip = zips?.at(-1)?.slice(0, 5);
  return zip ? (ZIP_TOWNS[zip] ?? null) : null;
}

/**
 * Decide which town an event belongs to:
 * venue name keyword → ZIP code → address keyword → Takoma Park (its own
 * city, which Silver Spring's calendar also covers) is "Nearby" → adapter
 * default → "Nearby".
 */
export function inferTown(input: TownInput, fallback: Town | null | undefined): Town {
  return (
    keywordTown(input.venueName) ??
    zipTown(input.address) ??
    keywordTown(input.address) ??
    (/\btakoma park,?\s+(md|maryland)\b/i.test(`${input.venueName ?? ''} ${input.address ?? ''}`) ? 'Nearby' : null) ??
    fallback ??
    'Nearby'
  );
}
