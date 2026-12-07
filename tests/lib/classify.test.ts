import { describe, expect, it } from 'vitest';
import { categorize, detectFree } from '../../scripts/lib/categorize.ts';
import { inferTown } from '../../scripts/lib/towns.ts';

describe('inferTown', () => {
  it('prefers a place name in the venue', () => {
    expect(inferTown({ venueName: 'Aspen Hill Library', address: '4407 Aspen Hill Rd, Rockville, MD 20853' }, null)).toBe(
      'Aspen Hill',
    );
    expect(inferTown({ venueName: 'Brookside Gardens', address: null }, 'Silver Spring')).toBe('Wheaton');
  });

  it('uses ZIP before the mailing city', () => {
    // Wheaton addresses are often mailed as "Silver Spring, MD 20902".
    expect(
      inferTown({ venueName: 'Urban Artistry', address: '11301 Georgia Avenue, Silver Spring, Maryland 20902' }, null),
    ).toBe('Wheaton');
    expect(inferTown({ address: '900 Wayne Ave, Silver Spring, MD 20910' }, 'Wheaton')).toBe('Silver Spring');
  });

  it('falls back to the city name, then the default, then Nearby', () => {
    expect(inferTown({ address: '10100 Connecticut Avenue, Kensington, MD' }, null)).toBe('Kensington');
    expect(inferTown({ address: '8560 Second Ave' }, 'Silver Spring')).toBe('Silver Spring');
    expect(inferTown({ address: '1 Main St, Olney, MD 20832' }, null)).toBe('Nearby');
  });
});

describe('categorize', () => {
  it('uses titles and source labels', () => {
    expect(categorize({ title: 'Family Storytime at Wheaton Library', hints: ['Storytime', 'Toddler'] })).toContain(
      'Family & Kids',
    );
    expect(categorize({ title: 'Town Council Meeting' })).toContain('Civic');
    expect(categorize({ title: 'Jazz on the Plaza' })).toContain('Arts & Culture');
    expect(categorize({ title: 'Networking Mixer at District Bistro' })).toContain('Networking/Business');
  });

  it('does not trust weak words found only in long descriptions', () => {
    const cats = categorize({
      title: 'Business Breakfast',
      description: 'Bring your family photos to share. We will start at 8.',
    });
    expect(cats).not.toContain('Family & Kids');
    expect(cats).not.toContain('Arts & Culture');
  });

  it('does not treat place names ending in "Park" as parks', () => {
    expect(categorize({ title: 'Kensington Park Book Discussion' })).not.toContain('Outdoors/Parks');
    expect(categorize({ title: 'Takoma Park Folk Festival' })).not.toContain('Outdoors/Parks');
    expect(categorize({ title: 'Cleanup at Wheaton Regional Park' })).toContain('Outdoors/Parks');
  });

  it('keeps source defaults', () => {
    expect(categorize({ title: 'Tai Chi', defaults: ['Outdoors/Parks'] })).toEqual(['Outdoors/Parks']);
  });
});

describe('detectFree', () => {
  it.each([
    ['FREE Infant & Toddler Open Gym', true],
    ['Free and open to all.', true],
    ['There is no charge to attend', true],
    ['Tickets $25', false],
    ['Gluten-free cookie decorating', null],
    ['Free parking is available in the garage', null],
    ['Join us for coffee', null],
  ])('%s', (text, expected) => {
    expect(detectFree(text)).toBe(expected);
  });
});
