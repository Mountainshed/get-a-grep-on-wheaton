import { CalendarPlus, Heart, Star } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import type { ClientEvent } from '../lib/data';
import { highlight, matchSnippet } from '../lib/filters';
import { endKey, formatDailyHours, formatDayShort, formatWhen, isMultiDay } from '../lib/time';
import { useLang, useT } from '../i18n/react';
import type { Category } from '../lib/event';

/** On pages not in English, event text (posted in English) is marked as English for screen readers and translators. */
export function useContentLang(): 'en' | undefined {
  return useLang() === 'en' ? undefined : 'en';
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  return (
    <>
      {highlight(text, terms).map((run, i) => (run.match ? <mark key={i}>{run.text}</mark> : <span key={i}>{run.text}</span>))}
    </>
  );
}

export const CATEGORY_STYLES: Record<string, string> = {
  Free: 'bg-free-bg text-ok border-free-line',
  'Networking/Business': 'bg-civic-soft text-civic border-civic-line',
};

export function CategoryTag({ category }: { category: string }) {
  const t = useT();
  return (
    <span
      className={`rounded border px-1.5 text-xs leading-5 font-medium ${CATEGORY_STYLES[category] ?? 'border-line bg-paper text-ink-soft'}`}
    >
      {t.categories[category as Category] ?? category}
    </span>
  );
}

export function ChamberBadge() {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1 rounded bg-chamber-strong px-1.5 text-xs leading-5 font-bold text-[#16120f]">
      <Star aria-hidden="true" size={11} strokeWidth={2.5} /> {t.card.chamber}
    </span>
  );
}

/** Heart toggle. The name stays "Save …"; aria-pressed carries the state, the filled heart shows it. */
export function SaveButton({
  event,
  saved,
  onToggle,
  label,
  className,
}: {
  event: Pick<ClientEvent, 'id' | 'title'>;
  saved: boolean;
  onToggle: (id: string) => void;
  /** Visible text beside the heart. Without it the button is just the heart. */
  label?: string;
  className?: string;
}) {
  const t = useT();
  const contentLang = useContentLang();
  return (
    <button type="button" className={className ?? 'icon-btn'} aria-pressed={saved} onClick={() => onToggle(event.id)}>
      <Heart aria-hidden="true" size={label ? 16 : 18} fill={saved ? 'currentColor' : 'none'} />
      {label ?? <span className="sr-only">{t.card.save}</span>}
      <span className="sr-only">
        {' '}
        “<span lang={contentLang}>{event.title}</span>”
      </span>
    </button>
  );
}

/**
 * An event's title, opening its details. It's a real link (to the page with
 * the event open), so opening it in a new tab works too.
 */
export function EventLink({
  event,
  selected,
  onSelect,
  className = '',
  children,
}: {
  event: Pick<ClientEvent, 'id' | 'title'>;
  selected: boolean;
  onSelect: (id: string) => void;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <a
      href={`?event=${event.id}`}
      data-event-button={event.id}
      aria-expanded={selected}
      aria-controls={selected ? 'event-detail' : undefined}
      onClick={(e: MouseEvent) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onSelect(event.id);
      }}
      className={`text-ink no-underline underline-offset-4 hover:text-civic hover:underline ${className}`}
    >
      {children ?? event.title}
    </a>
  );
}

interface Props {
  event: ClientEvent;
  terms?: string[];
  /** Began on an earlier day: show when it ends instead of when it starts. */
  ongoing?: boolean;
  /** This event's details are open. */
  selected?: boolean;
  onSelect: (id: string) => void;
  saved?: boolean;
  onToggleSave: (id: string) => void;
  /** Today (YYYY-MM-DD, Eastern): runs of days show "Closed today" on their closed days. */
  todayKey?: string;
}

/**
 * One event as a slim row: time, title, place. The day is in the heading
 * above the row; the address, description, tags and links are in the details,
 * which open from anywhere on the row.
 */
export default function EventCard({
  event,
  terms = [],
  ongoing = false,
  selected = false,
  onSelect,
  saved = false,
  onToggleSave,
  todayKey,
}: Props) {
  const lang = useLang();
  const t = useT();
  const contentLang = useContentLang();
  const where = [event.venue_name, event.town !== 'Nearby' ? event.town : null].filter(Boolean).join(' · ');
  const titleId = `event-${event.id}`;
  const hours = formatDailyHours(event, lang);
  const longWhen = ongoing || isMultiDay(event);
  // The day heading already gives the start, so a run of days only needs its end.
  const when = longWhen
    ? [t.chamber.through(formatDayShort(endKey(event), lang)), hours].filter(Boolean).join(' · ')
    : formatWhen(event, lang);
  const closedToday = todayKey !== undefined && (event.closed_dates ?? []).includes(todayKey);
  // Searching can match words in the description, which the row doesn't show: show that bit of it.
  const snippet = matchSnippet(event.description, `${event.title} ${where}`, terms);

  return (
    <article
      aria-labelledby={titleId}
      className={`event-row relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 py-1.5 pr-1 pl-3 @lg:grid-cols-[8.75rem_minmax(0,1fr)_auto] @lg:gap-x-4 ${
        event.is_chamber_event ? 'is-chamber' : ''
      } ${selected ? 'is-selected' : ''}`}
    >
      {/* Wide rows have a time column; narrow ones put the time before the place. */}
      <p className="hidden text-[0.8125rem] leading-snug font-semibold text-civic @lg:block">{when}</p>

      <div className="min-w-0">
        <h3 id={titleId} lang={contentLang} className="line-clamp-2 text-[0.9375rem] leading-snug font-semibold [overflow-wrap:anywhere]">
          <EventLink event={event} selected={selected} onSelect={onSelect} className="after:absolute after:inset-0 after:content-['']">
            <Highlighted text={event.title} terms={terms} />
          </EventLink>
        </h3>
        <p className={`mt-px flex items-center gap-x-1.5 text-[0.8125rem] leading-snug text-ink-soft ${longWhen ? 'flex-wrap @lg:flex-nowrap' : ''}`}>
          <span className={`font-semibold text-civic @lg:hidden ${longWhen ? '' : 'shrink-0'}`}>{when}</span>
          {where && (
            <span lang={contentLang} className="min-w-0 truncate">
              <Highlighted text={where} terms={terms} />
            </span>
          )}
          {event.is_chamber_event && (
            <span className="shrink-0">
              <ChamberBadge />
            </span>
          )}
          {closedToday && <span className="shrink-0 rounded border border-line-strong px-1.5 text-xs font-semibold text-ink">{t.card.closedToday}</span>}
          {event.categories.includes('Free') && <span className="shrink-0 text-xs font-semibold text-ok">{t.categories.Free}</span>}
        </p>
        {snippet && (
          <p lang={contentLang} className="mt-px truncate text-[0.8125rem] leading-snug text-ink-soft">
            <Highlighted text={snippet} terms={terms} />
          </p>
        )}
      </div>

      <div className="relative z-[1] flex">
        <a
          className="icon-btn hidden @lg:inline-flex"
          href={`/ics/${event.id}.ics`}
          aria-label={t.card.addToCalendarLabel(event.title)}
          title={t.detail.addToCalendar}
        >
          <CalendarPlus aria-hidden="true" size={18} />
        </a>
        <SaveButton event={event} saved={saved} onToggle={onToggleSave} />
      </div>
    </article>
  );
}
