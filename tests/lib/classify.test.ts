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

  it('fixes mislabels found in the December 2026 audit', () => {
    // "Chamber" in a film title is not the Chamber of Commerce.
    expect(categorize({ title: 'AFI European Union Film Showcase: THE ECHO CHAMBER' })).not.toContain(
      'Networking/Business',
    );
    // A community center or community sing is not a civic event.
    expect(categorize({ title: 'FREE Infant & Toddler Open Gym Sessions @ Long Branch Community Center' })).not.toContain(
      'Civic',
    );
    expect(categorize({ title: 'Community Sing with Micah Hendler' })).not.toContain('Civic');
    // Volunteers mentioned in a description don't make it civic.
    expect(
      categorize({ title: 'Read to a Dog', description: 'Practice reading to a trained therapy dog and its volunteer handler.' }),
    ).not.toContain('Civic');
    // Adult programs that mention children in passing are not family events.
    expect(
      categorize({ title: 'Creative Lounge for Adults @Aspen Hill', description: 'Children must be accompanied by an adult.' }),
    ).not.toContain('Family & Kids');
    expect(categorize({ title: 'Adult Pick Up Soccer', description: 'Not for kids.' })).not.toContain('Family & Kids');
    // A room or building name is not what the event is about.
    expect(categorize({ title: 'Teen Art Club', venue: 'Meeting Room A' })).not.toContain('Civic');
    // The libraries' internal program-goal tags are not civic events.
    expect(
      categorize({ title: 'Teen Art Club', hints: ['Arts, Crafts and Hobbies', 'Middle School', 'Goal 2: Teen Outreach'] }),
    ).not.toContain('Civic');
    expect(categorize({ title: 'Christmas Tree Lighting 2026', venue: 'Kensington Town Hall' })).not.toContain('Civic');
  });

  it('catches events the old rules missed', () => {
    expect(categorize({ title: 'Kensington Farmers’ Market' })).toContain('Outdoors/Parks');
    expect(categorize({ title: 'Lyfe Jennings', venue: 'The Fillmore Silver Spring' })).toContain('Arts & Culture');
    expect(categorize({ title: 'Caroling Around the Fountain' })).toContain('Arts & Culture');
    expect(categorize({ title: 'Ukrainian Christmas Market in Silver Spring' })).toContain('Arts & Culture');
    expect(categorize({ title: 'Montgomery County Fire and Rescue Service Information Table' })).toContain('Civic');
    expect(categorize({ title: 'Culinary Skills Training Program Fall 2026 cohort' })).toContain('Networking/Business');
  });

  it('lets the source’s age groups decide Family & Kids', () => {
    // Library programs for adults stay adult, whatever the description says.
    expect(
      categorize({
        title: 'Mah Jongg Mondays',
        description: 'Fun for teens and adults alike!',
        hints: ['Games and Play', 'Emerging Adult', 'Adult', 'Older Adult'],
      }),
    ).not.toContain('Family & Kids');
    // Kids' programs count even when the text never says "kids".
    expect(categorize({ title: 'Udderly Trivia', hints: ['STEM', 'Preschool', 'Elementary School'] })).toContain(
      'Family & Kids',
    );
    // Teen programs count; teen-and-adult programs don't.
    expect(categorize({ title: 'Snowflake Decorating', hints: ['Middle School', 'High School'] })).toContain('Family & Kids');
    expect(categorize({ title: 'Job and Resume Help', hints: ['High School', 'Adult', 'Older Adult'] })).not.toContain(
      'Family & Kids',
    );
  });

  it('keeps source defaults', () => {
    expect(categorize({ title: 'Tai Chi', defaults: ['Outdoors/Parks'] })).toEqual(['Outdoors/Parks']);
  });

  it('files donation drives under Civic only, whatever the source usually is', () => {
    const drive = categorize({
      title: 'Holiday on Duty',
      description:
        'Your DONATION could make a great difference this year. Meals for public safety personnel. Also see the Angels for Children toy drive.',
      defaults: ['Networking/Business'],
    });
    expect(drive).toEqual(['Civic']);
    // Kids named in the title still count.
    expect(categorize({ title: 'Kids Toy Drive', defaults: ['Networking/Business'] })).toEqual(['Civic', 'Family & Kids']);
    // A Chamber event that isn't a drive keeps its usual category.
    expect(categorize({ title: 'Business After Hours Mixer', defaults: ['Networking/Business'] })).toContain('Networking/Business');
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
