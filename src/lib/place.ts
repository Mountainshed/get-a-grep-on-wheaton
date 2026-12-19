/**
 * The short place name for an event's summary line. Some sources put the
 * whole address in the venue ("The Urban Winery, 2315 Stewart Ave, Silver
 * Spring, MD 20910"); cards show just "The Urban Winery", and the details
 * show everything. Returns null when nothing but an address is left.
 */
export function placeName(venue: string | null, town: string): string | null {
  if (!venue) return null;
  let name = venue
    // From the street number on: ", 2315 Stewart Ave…", " - 6917 Laurel Ave…", " 633 Sligo Avenue…".
    .replace(/(^|[\s,–-]+)(?:across from |near )?\d{2,5}\s+[A-Z][\w.]*\s+[A-Z].*$/, '')
    // ", Takoma Park, MD (see event page…)"
    .replace(/,\s*[A-Z][\w. ]+,\s*MD\b.*$/, '')
    .replace(/[\s,–-]+$/, '');
  // The town has its own label on the card.
  const suffix = `, ${town}`;
  if (name.endsWith(suffix)) name = name.slice(0, -suffix.length);
  return name.trim() || null;
}
