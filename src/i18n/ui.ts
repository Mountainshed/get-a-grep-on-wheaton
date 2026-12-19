/**
 * Every piece of text the site itself shows, in English and Spanish.
 * Event titles and descriptions are not here: they appear as the organizers
 * posted them (almost always in English).
 *
 * Spanish uses "usted", as county and civic sites here do. To add a
 * language: add it to LANGS in lang.ts, then add a dictionary below with
 * the same shape as `en` (TypeScript will list anything missing).
 */
import type { Category, Town } from '../lib/event';
import type { Timeframe } from '../lib/filters';
import type { Lang } from './lang';

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const en = {
  meta: {
    title: 'Get a GREP on WHEATON: events in Wheaton, Kensington & Silver Spring',
    description:
      'Every local event in one search: the Wheaton & Kensington Chamber of Commerce, downtown Wheaton, Montgomery Parks, the public libraries and neighboring towns. Updated twice a day.',
    ogLocale: 'en_US',
  },
  skipToEvents: 'Skip to events',
  skipToContent: 'Skip to main content',
  header: {
    towns: 'Wheaton · Kensington · Silver Spring · Glenmont · Aspen Hill',
    tagline:
      'Every local event in one search: the Chamber of Commerce, downtown Wheaton, parks, libraries and neighboring towns.',
    upcomingFrom: (sources: number) => `upcoming events from ${sources} sources`,
    lastSynced: 'Last synced',
    pageSections: 'Page sections',
    newHere: 'New to Wheaton?',
    subscribe: 'Subscribe',
  },
  theme: { darkMode: 'Dark mode' },
  language: {
    switchLabel: 'Language',
    /** Shown on the English page to visitors whose device prefers Spanish (so it is in Spanish). */
    banner: 'Esta página también está en español.',
    bannerAction: 'Ver en español',
    bannerDismiss: 'Cerrar',
    contentNote: '',
  },
  chamber: {
    heading: 'Chamber Spotlight',
    org: 'Wheaton & Kensington Chamber of Commerce',
    none: "No upcoming Chamber events are posted right now. Check back soon, or see the Chamber's own calendar.",
    thru: 'THRU',
    through: (day: string) => `Through ${day}`,
    addToCalendar: 'Add to calendar',
    showAll: (n: number) => `Show all Chamber events (${n})`,
    calendar: 'Chamber calendar',
    subscribe: 'Subscribe to Chamber events',
  },
  newHere: {
    title: 'New to Wheaton?',
    subtitle: 'Resident essentials: downtown, transit, county services and the Chamber.',
  },
  footer: {
    subscribe: 'Subscribe',
    feedsIntro: 'Calendar feeds update themselves twice a day. Add them once and new events appear on their own.',
    allEvents: 'All events',
    chamberOnly: 'Chamber of Commerce events only',
    icsFile: '.ics file',
    sources: 'Sources',
    syncedBefore: 'Last synced',
    syncedAfter: '(Eastern). Events come from these public calendars; always confirm details with the organizer.',
    eventCount: (n: number) => `${n} ${plural(n, 'event', 'events')}`,
    updated: (when: string) => `updated ${when}`,
    stale: (when: string) => `couldn't update; showing events from ${when}`,
    paused: 'paused',
    independent: 'Get a GREP on WHEATON is an independent community project, not affiliated with the organizations above.',
  },
  notFound: {
    title: 'Page not found',
    description: "That page doesn't exist.",
    body: 'The event may have ended and been archived.',
    action: 'See upcoming events',
  },
  explorer: {
    heading: 'Events',
    searchLabel: 'Search events',
    placeholder: 'Search: storytime, jazz, Wheaton plaza…',
    clearSearch: 'Clear search',
    tip: [
      'Tip: every word you type must match. Put a phrase in quotes ("town plaza") or add a minus sign to leave a word out (-virtual). Press ',
      ' to jump to search.',
    ] as [string, string],
    quickPicks: 'Quick picks',
    filters: 'Filters',
    activeSuffix: (_n: number) => ' active',
    chamberChip: 'Chamber',
    chamberEventsFull: 'Chamber of Commerce events',
    chamberEventsShort: 'Chamber events',
    clearAll: 'Clear all',
    clearAllFilters: 'Clear all filters',
    clearFilters: 'Clear filters',
    close: 'Close',
    showN: (n: number) => `Show ${n} ${plural(n, 'event', 'events')}`,
    rows: { when: 'When', town: 'Town', category: 'Category', source: 'Source' },
    noMatchTitle: 'No events match.',
    noMatchBody: 'Try removing a filter or searching for something broader.',
    showMore: (n: number, left: number) => `Show ${n} more (${left} left)`,
    count: (n: number, mode: 'all' | 'match' | 'saved') =>
      mode === 'saved'
        ? plural(n, 'saved event', 'saved events')
        : mode === 'match'
          ? plural(n, 'event matches', 'events match')
          : plural(n, 'event', 'events'),
    loading: ' · loading all events…',
    offline: (n: number) => ` · showing the first ${n} only (offline?)`,
    share: 'Share',
    shareTitle: 'Wheaton-area events',
    linkCopied: 'Link copied',
    copyAddressBar: 'Copy the address bar to share',
    showAs: 'Show events as',
    views: { list: 'List', week: 'Week', saved: 'Saved' },
    tabs: { label: 'Sections', list: 'Events', week: 'Week', saved: 'Saved', chamber: 'Chamber', new: 'New here' },
    tabBadge: (n: number) => plural(n, ' event', ' events'),
    today: 'Today',
    tomorrow: 'Tomorrow',
    ongoing: 'Ongoing: started earlier, still running',
    saved: {
      note: "Your saved events are kept on this device only. Search and filters don't apply here.",
      addAll: 'Add all to calendar',
      emptyTitle: 'Nothing saved yet',
      emptyBody: "Tap Save on any event to keep it here. Events drop off once they're over.",
      browse: 'Browse events',
      announceSaved: (title: string) => `Saved “${title}”.`,
      announceRemoved: (title: string) => `Removed “${title}” from saved events.`,
      calendarName: 'My saved Wheaton-area events',
      fileName: 'saved-wheaton-events.ics',
    },
  },
  card: {
    chamber: 'Chamber',
    save: 'Save',
    closedToday: 'Closed today',
    addToCalendarLabel: (title: string) => `Add “${title}” to your calendar`,
  },
  detail: {
    heading: 'Event details',
    closeSuffix: ' event details',
    when: 'When',
    where: 'Where',
    dayRange: (from: string, to: string) => `${from} to ${to}`,
    map: 'Map and directions',
    newTab: ' (opens in a new tab)',
    truncated: 'The rest of the description is on the event page.',
    addToCalendar: 'Add to calendar',
    saveEvent: 'Save event',
    eventPageOn: (source: string) => `Event page on ${source}`,
    copyLink: 'Copy link to this event',
    englishNote: '',
    hours: 'Hours',
    closed: (days: string) => `Closed ${days}`,
    checkSchedule: 'Days and times vary. Check the event page before you go.',
    placeUnknown: 'Not listed here. See the event page.',
    ended: 'This event is over.',
    endedBody: 'It stays here so shared links keep working, but it can no longer be saved or added to a calendar.',
  },
  week: {
    thisWeek: 'This week',
    previous: 'Previous week',
    next: 'Next week',
    pickDay: 'Pick a day',
    countsHint: 'Each number counts the events that start that day.',
    todayTile: 'TODAY',
    todaySr: ' (today),',
    events: (n: number) => plural(n, 'event', 'events'),
    empty: 'Nothing new starts this day with the current filters. Try another day or clear a filter.',
    alsoRunning: 'Also running this day',
    through: (day: string) => `through ${day}`,
  },
  timeframes: {
    all: 'Anytime',
    now: 'Happening now',
    today: 'Today',
    tonight: 'Tonight',
    weekend: 'This weekend',
    '30d': 'Next 30 days',
  } satisfies Record<Timeframe, string>,
  quickPicks: {
    now: 'Happening now',
    tonight: 'Tonight',
    weekend: 'This weekend',
    kids: 'Free for kids',
    outdoors: 'Outdoors',
  } as Record<string, string>,
  categories: {
    'Networking/Business': 'Networking/Business',
    Free: 'Free',
    'Family & Kids': 'Family & Kids',
    'Outdoors/Parks': 'Outdoors/Parks',
    'Arts & Culture': 'Arts & Culture',
    Civic: 'Civic',
  } satisfies Record<Category, string>,
  nearby: 'Nearby',
};

export type Dictionary = typeof en;

const es: Dictionary = {
  meta: {
    title: 'Get a GREP on WHEATON: eventos en Wheaton, Kensington y Silver Spring',
    description:
      'Todos los eventos locales en una sola búsqueda: la Cámara de Comercio de Wheaton y Kensington, el centro de Wheaton, Montgomery Parks, las bibliotecas públicas y los pueblos vecinos. Se actualiza dos veces al día.',
    ogLocale: 'es_US',
  },
  skipToEvents: 'Saltar a los eventos',
  skipToContent: 'Saltar al contenido principal',
  header: {
    towns: 'Wheaton · Kensington · Silver Spring · Glenmont · Aspen Hill',
    tagline:
      'Todos los eventos locales en una sola búsqueda: la Cámara de Comercio, el centro de Wheaton, parques, bibliotecas y pueblos vecinos.',
    upcomingFrom: (sources: number) => `próximos eventos de ${sources} fuentes`,
    lastSynced: 'Última actualización',
    pageSections: 'Secciones de la página',
    newHere: '¿Nuevo en Wheaton?',
    subscribe: 'Suscribirse',
  },
  theme: { darkMode: 'Modo oscuro' },
  language: {
    switchLabel: 'Idioma',
    banner: '',
    bannerAction: '',
    bannerDismiss: '',
    contentNote:
      'Los detalles de cada evento aparecen tal como los publicó el organizador, casi siempre en inglés.',
  },
  chamber: {
    heading: 'Destacados de la Cámara',
    org: 'Wheaton & Kensington Chamber of Commerce',
    none: 'La Cámara no tiene eventos próximos publicados por ahora. Vuelva pronto o consulte el calendario de la Cámara.',
    thru: 'HASTA',
    through: (day: string) => `Hasta el ${day}`,
    addToCalendar: 'Agregar al calendario',
    showAll: (n: number) => `Ver todos los eventos de la Cámara (${n})`,
    calendar: 'Calendario de la Cámara',
    subscribe: 'Suscribirse a los eventos de la Cámara',
  },
  newHere: {
    title: '¿Nuevo en Wheaton?',
    subtitle: 'Lo esencial para residentes: el centro, el transporte, los servicios del condado y la Cámara.',
  },
  footer: {
    subscribe: 'Suscribirse',
    feedsIntro:
      'Los calendarios se actualizan solos dos veces al día. Agréguelos una vez y los eventos nuevos aparecerán automáticamente.',
    allEvents: 'Todos los eventos',
    chamberOnly: 'Solo eventos de la Cámara de Comercio',
    icsFile: 'Archivo .ics',
    sources: 'Fuentes',
    syncedBefore: 'Última actualización:',
    syncedAfter:
      '(hora del Este). Los eventos vienen de estos calendarios públicos; confirme siempre los detalles con el organizador.',
    eventCount: (n: number) => `${n} ${plural(n, 'evento', 'eventos')}`,
    updated: (when: string) => `actualizado ${when}`,
    stale: (when: string) => `no se pudo actualizar; se muestran los eventos del ${when}`,
    paused: 'en pausa',
    independent:
      'Get a GREP on WHEATON es un proyecto comunitario independiente, sin relación con las organizaciones mencionadas.',
  },
  notFound: {
    title: 'Página no encontrada',
    description: 'Esa página no existe.',
    body: 'Es posible que el evento ya haya terminado y se haya archivado.',
    action: 'Ver próximos eventos',
  },
  explorer: {
    heading: 'Eventos',
    searchLabel: 'Buscar eventos',
    placeholder: 'Buscar: gratis, niños, música…',
    clearSearch: 'Borrar búsqueda',
    tip: [
      'Consejo: los eventos están en inglés, pero se entienden palabras como “gratis”, “niños” o “música”. Use comillas para buscar una frase y un signo de menos para excluir una palabra (-virtual). Presione ',
      ' para buscar.',
    ] as [string, string],
    quickPicks: 'Atajos',
    filters: 'Filtros',
    activeSuffix: (n: number) => plural(n, ' filtro activo', ' filtros activos'),
    chamberChip: 'Cámara',
    chamberEventsFull: 'Eventos de la Cámara de Comercio',
    chamberEventsShort: 'Eventos de la Cámara',
    clearAll: 'Borrar todo',
    clearAllFilters: 'Borrar todos los filtros',
    clearFilters: 'Borrar filtros',
    close: 'Cerrar',
    showN: (n: number) => `Ver ${n} ${plural(n, 'evento', 'eventos')}`,
    rows: { when: 'Cuándo', town: 'Localidad', category: 'Categoría', source: 'Fuente' },
    noMatchTitle: 'Ningún evento coincide.',
    noMatchBody: 'Quite un filtro o busque algo más general.',
    showMore: (n: number, left: number) => `Ver ${n} más (quedan ${left})`,
    count: (n: number, mode: 'all' | 'match' | 'saved') =>
      mode === 'saved'
        ? plural(n, 'evento guardado', 'eventos guardados')
        : `${plural(n, 'evento', 'eventos')}${mode === 'match' ? plural(n, ' coincide', ' coinciden') : ''}`,
    loading: ' · cargando todos los eventos…',
    offline: (n: number) => ` · solo se muestran los primeros ${n} (¿sin conexión?)`,
    share: 'Compartir',
    shareTitle: 'Eventos en la zona de Wheaton',
    linkCopied: 'Enlace copiado',
    copyAddressBar: 'Copie la dirección de la página para compartirla',
    showAs: 'Mostrar eventos como',
    views: { list: 'Lista', week: 'Semana', saved: 'Guardados' },
    tabs: { label: 'Secciones', list: 'Eventos', week: 'Semana', saved: 'Guardados', chamber: 'Cámara', new: 'Bienvenida' },
    tabBadge: (n: number) => plural(n, ' evento', ' eventos'),
    today: 'Hoy',
    tomorrow: 'Mañana',
    ongoing: 'En curso: empezaron antes y siguen',
    saved: {
      note: 'Sus eventos guardados se quedan solo en este dispositivo. La búsqueda y los filtros no se aplican aquí.',
      addAll: 'Agregar todos al calendario',
      emptyTitle: 'Todavía no ha guardado nada',
      emptyBody: 'Toque Guardar en cualquier evento para tenerlo aquí. Los eventos desaparecen cuando terminan.',
      browse: 'Ver eventos',
      announceSaved: (title: string) => `Se guardó “${title}”.`,
      announceRemoved: (title: string) => `Se quitó “${title}” de sus guardados.`,
      calendarName: 'Mis eventos guardados en la zona de Wheaton',
      fileName: 'eventos-guardados-wheaton.ics',
    },
  },
  card: {
    chamber: 'Cámara',
    save: 'Guardar',
    closedToday: 'Cerrado hoy',
    addToCalendarLabel: (title: string) => `Agregar “${title}” a su calendario`,
  },
  detail: {
    heading: 'Detalles del evento',
    closeSuffix: ' los detalles del evento',
    when: 'Cuándo',
    where: 'Dónde',
    dayRange: (from: string, to: string) => `${from} hasta ${to.charAt(0).toLowerCase()}${to.slice(1)}`,
    map: 'Mapa y cómo llegar',
    newTab: ' (se abre en una pestaña nueva)',
    truncated: 'El resto de la descripción está en la página del evento.',
    addToCalendar: 'Agregar al calendario',
    saveEvent: 'Guardar evento',
    eventPageOn: (source: string) => `Página del evento en ${source}`,
    copyLink: 'Copiar enlace a este evento',
    englishNote: 'Publicado en inglés por el organizador.',
    hours: 'Horario',
    closed: (days: string) => `Cerrado: ${days}`,
    checkSchedule: 'Los días y horarios varían. Consulte la página del evento antes de ir.',
    placeUnknown: 'No aparece aquí. Consulte la página del evento.',
    ended: 'Este evento ya terminó.',
    endedBody:
      'Se mantiene aquí para que los enlaces compartidos sigan funcionando, pero ya no se puede guardar ni agregar a un calendario.',
  },
  week: {
    thisWeek: 'Esta semana',
    previous: 'Semana anterior',
    next: 'Semana siguiente',
    pickDay: 'Elija un día',
    countsHint: 'Cada número indica los eventos que empiezan ese día.',
    todayTile: 'HOY',
    todaySr: ' (hoy),',
    events: (n: number) => plural(n, 'evento', 'eventos'),
    empty: 'Con los filtros actuales no empieza nada nuevo este día. Pruebe otro día o quite un filtro.',
    alsoRunning: 'También en curso este día',
    through: (day: string) => `hasta el ${day}`,
  },
  timeframes: {
    all: 'Cualquier fecha',
    now: 'Ahora mismo',
    today: 'Hoy',
    tonight: 'Esta noche',
    weekend: 'Este fin de semana',
    '30d': 'Próximos 30 días',
  },
  quickPicks: {
    now: 'Ahora mismo',
    tonight: 'Esta noche',
    weekend: 'Este fin de semana',
    kids: 'Gratis para niños',
    outdoors: 'Al aire libre',
  },
  categories: {
    'Networking/Business': 'Negocios y contactos',
    Free: 'Gratis',
    'Family & Kids': 'Familia y niños',
    'Outdoors/Parks': 'Aire libre y parques',
    'Arts & Culture': 'Arte y cultura',
    Civic: 'Vida cívica',
  },
  nearby: 'Cerca',
};

export const UI: Record<Lang, Dictionary> = { en, es };

export function townLabel(town: Town, lang: Lang): string {
  return town === 'Nearby' ? UI[lang].nearby : town;
}
