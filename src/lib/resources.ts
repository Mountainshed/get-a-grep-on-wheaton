/**
 * "New to Wheaton" quick links. Every URL here was checked to load when it
 * was added; keep it to official sources.
 */
export interface ResourceLink {
  label: string;
  url: string;
  note: string;
}

export interface ResourceGroup {
  heading: string;
  links: ResourceLink[];
}

export const NEW_RESIDENT_RESOURCES: ResourceGroup[] = [
  {
    heading: 'Downtown Wheaton',
    links: [
      {
        label: 'Marian Fryer Town Plaza',
        url: 'https://www.wheatonmd.org/go/town-square-building-and-plaza',
        note: 'The downtown plaza where concerts, markets and festivals happen.',
      },
      {
        label: 'Wheaton Urban District',
        url: 'https://www.wheatonmd.org/wheaton-urban-district',
        note: 'Runs downtown events and the Clean & Safe Team (240-777-8120).',
      },
    ],
  },
  {
    heading: 'Business & community',
    links: [
      {
        label: 'Chamber member directory',
        url: 'https://www.wkchamber.org/members_directory/',
        note: 'Local businesses that belong to the Wheaton & Kensington Chamber.',
      },
      {
        label: 'Join the Chamber',
        url: 'https://www.wkchamber.org/membership/',
        note: 'Membership for businesses and organizations.',
      },
      {
        label: 'Town of Kensington',
        url: 'https://tok.md.gov/',
        note: 'Town government, services and council meetings.',
      },
    ],
  },
  {
    heading: 'Getting around',
    links: [
      {
        label: 'Transit & parking downtown',
        url: 'https://www.wheatonmd.org/getting-here',
        note: 'Garages, meters and how to reach downtown Wheaton.',
      },
      {
        label: 'Metro: Wheaton station (Red Line)',
        url: 'https://www.wmata.com/ridertools/station/wheaton',
        note: 'Next to Westfield Wheaton. Glenmont is one stop north.',
      },
      {
        label: 'Ride On bus',
        url: 'https://www.montgomerycountymd.gov/department-transportation/ride-montgomery-county',
        note: 'Montgomery County bus routes and schedules.',
      },
    ],
  },
  {
    heading: 'County services',
    links: [
      {
        label: 'MC311',
        url: 'https://www.montgomerycountymd.gov/mc311-contact-center',
        note: 'Report problems and ask about any county service. Dial 311.',
      },
      {
        label: 'Trash & recycling',
        url: 'https://www.montgomerycountymd.gov/department-environmental-protection/trash-recycling-yard-trim',
        note: 'Collection days, what goes where, and the transfer station.',
      },
      {
        label: 'Public libraries',
        url: 'https://www.montgomerycountymd.gov/montgomery-county-public-libraries',
        note: 'Get a library card; Wheaton Library is at 11701 Georgia Ave.',
      },
      {
        label: 'Montgomery Parks',
        url: 'https://montgomeryparks.org/',
        note: 'Wheaton Regional Park, Brookside Gardens, the ice arena and more.',
      },
      {
        label: 'Register to vote',
        url: 'https://mcg.montgomerycountymd.gov/elections/',
        note: 'Montgomery County Board of Elections.',
      },
    ],
  },
];
