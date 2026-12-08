/**
 * "New to Wheaton" quick links. Every URL here was checked to load when it
 * was added; keep it to official sources. Text is given per language; names
 * of places and agencies stay as they are officially written.
 */
import type { Lang } from '../i18n/lang';

type Text = Record<Lang, string>;

interface ResourceLinkSource {
  label: Text | string;
  url: string;
  note: Text;
}

interface ResourceGroupSource {
  heading: Text;
  links: ResourceLinkSource[];
}

export interface ResourceLink {
  label: string;
  url: string;
  note: string;
}

export interface ResourceGroup {
  heading: string;
  links: ResourceLink[];
}

const SOURCES: ResourceGroupSource[] = [
  {
    heading: { en: 'Downtown Wheaton', es: 'Centro de Wheaton' },
    links: [
      {
        label: 'Marian Fryer Town Plaza',
        url: 'https://www.wheatonmd.org/go/town-square-building-and-plaza',
        note: {
          en: 'The downtown plaza where concerts, markets and festivals happen.',
          es: 'La plaza del centro donde hay conciertos, mercados y festivales.',
        },
      },
      {
        label: 'Wheaton Urban District',
        url: 'https://www.wheatonmd.org/wheaton-urban-district',
        note: {
          en: 'Runs downtown events and the Clean & Safe Team (240-777-8120).',
          es: 'Organiza los eventos del centro y el equipo Clean & Safe (240-777-8120).',
        },
      },
    ],
  },
  {
    heading: { en: 'Business & community', es: 'Negocios y comunidad' },
    links: [
      {
        label: { en: 'Chamber member directory', es: 'Directorio de miembros de la Cámara' },
        url: 'https://www.wkchamber.org/members_directory/',
        note: {
          en: 'Local businesses that belong to the Wheaton & Kensington Chamber.',
          es: 'Negocios locales que forman parte de la Cámara de Wheaton y Kensington.',
        },
      },
      {
        label: { en: 'Join the Chamber', es: 'Hágase miembro de la Cámara' },
        url: 'https://www.wkchamber.org/membership/',
        note: {
          en: 'Membership for businesses and organizations.',
          es: 'Membresía para negocios y organizaciones.',
        },
      },
      {
        label: 'Town of Kensington',
        url: 'https://tok.md.gov/',
        note: {
          en: 'Town government, services and council meetings.',
          es: 'Gobierno municipal, servicios y reuniones del concejo.',
        },
      },
    ],
  },
  {
    heading: { en: 'Getting around', es: 'Cómo moverse' },
    links: [
      {
        label: { en: 'Transit & parking downtown', es: 'Transporte y estacionamiento en el centro' },
        url: 'https://www.wheatonmd.org/getting-here',
        note: {
          en: 'Garages, meters and how to reach downtown Wheaton.',
          es: 'Garajes, parquímetros y cómo llegar al centro de Wheaton.',
        },
      },
      {
        label: { en: 'Metro: Wheaton station (Red Line)', es: 'Metro: estación Wheaton (línea roja)' },
        url: 'https://www.wmata.com/ridertools/station/wheaton',
        note: {
          en: 'Next to Westfield Wheaton. Glenmont is one stop north.',
          es: 'Junto a Westfield Wheaton. Glenmont está una parada más al norte.',
        },
      },
      {
        label: { en: 'Ride On bus', es: 'Autobús Ride On' },
        url: 'https://www.montgomerycountymd.gov/department-transportation/ride-montgomery-county',
        note: {
          en: 'Montgomery County bus routes and schedules.',
          es: 'Rutas y horarios de autobús del condado de Montgomery.',
        },
      },
    ],
  },
  {
    heading: { en: 'County services', es: 'Servicios del condado' },
    links: [
      {
        label: 'MC311',
        url: 'https://www.montgomerycountymd.gov/mc311-contact-center',
        note: {
          en: 'Report problems and ask about any county service. Dial 311.',
          es: 'Reporte problemas y pregunte por cualquier servicio del condado. Marque 311.',
        },
      },
      {
        label: { en: 'Trash & recycling', es: 'Basura y reciclaje' },
        url: 'https://www.montgomerycountymd.gov/department-environmental-protection/trash-recycling-yard-trim',
        note: {
          en: 'Collection days, what goes where, and the transfer station.',
          es: 'Días de recolección, qué va en cada contenedor y la estación de transferencia.',
        },
      },
      {
        label: { en: 'Public libraries', es: 'Bibliotecas públicas' },
        url: 'https://www.montgomerycountymd.gov/montgomery-county-public-libraries',
        note: {
          en: 'Get a library card; Wheaton Library is at 11701 Georgia Ave.',
          es: 'Saque su tarjeta de biblioteca; la biblioteca de Wheaton está en 11701 Georgia Ave.',
        },
      },
      {
        label: 'Montgomery Parks',
        url: 'https://montgomeryparks.org/',
        note: {
          en: 'Wheaton Regional Park, Brookside Gardens, the ice arena and more.',
          es: 'Wheaton Regional Park, Brookside Gardens, la pista de hielo y más.',
        },
      },
      {
        label: { en: 'Register to vote', es: 'Inscríbase para votar' },
        url: 'https://mcg.montgomerycountymd.gov/elections/',
        note: {
          en: 'Montgomery County Board of Elections.',
          es: 'Junta Electoral del condado de Montgomery.',
        },
      },
    ],
  },
];

export function newResidentResources(lang: Lang): ResourceGroup[] {
  return SOURCES.map((group) => ({
    heading: group.heading[lang],
    links: group.links.map((link) => ({
      label: typeof link.label === 'string' ? link.label : link.label[lang],
      url: link.url,
      note: link.note[lang],
    })),
  }));
}

/** The English list. */
export const NEW_RESIDENT_RESOURCES: ResourceGroup[] = newResidentResources('en');
