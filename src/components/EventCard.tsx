import { CalendarPlus, Heart, Star } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import type { ClientEvent } from '../lib/data';
import { highlight, matchSnippet } from '../lib/filters';
import { placeName } from '../lib/place';
import { endKey, formatDailyHours, formatDayShort, formatWhen, isMultiDay } from '../lib/time';
import { useLang, useT } from '../i18n/react';
import { townLabel } from '../i18n/ui';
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

export function CategoryTag({ category, className = '' }: { category: Category; className?: string }) {
  const t = useT();
  return <span className={`pill ${className}`}>{t.categories[category]}</span>;
}

export function ChamberBadge() {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-gold-soft px-1.5 text-xs leading-5 font-semibold text-gold-text">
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
      <Heart aria-hidden="true" size={16} fill={saved ? 'currentColor' : 'none'} />
      {label ?? <span className="sr-only">{t.card.save}</span>}
      <span className="sr-only">
        {' '}
        “<span lang={contentLang}>{event.title}</span>”
      </span>
    </button>
  );
}

/** Called with the event to open and the link that opened it, which gets focus back afterwards. */
export type SelectEvent = (id: string, opener?: HTMLElement) => void;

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
  onSelect: SelectEvent;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <a
      href={`?event=${event.id}`}
      data-event-button={event.id}
      aria-expanded={selected}
      aria-controls={selected ? 'event-detail' : undefined}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onSelect(event.id, e.currentTarget);
      }}
      className={`text-ink no-underline hover:text-ink ${className}`}
    >
      {children ?? event.title}
    </a>
  );
}

/** Stretches a title link over its whole card, so anywhere on the card opens the details. */
export const WHOLE_CARD = "after:absolute after:inset-0 after:rounded-[inherit] after:content-['']";

interface Props {
  event: ClientEvent;
  terms?: string[];
  /** Began on an earlier day: show when it ends instead of when it starts. */
  ongoing?: boolean;
  /** This event's details are open. */
  selected?: boolean;
  onSelect: SelectEvent;
  saved?: boolean;
  onToggleSave: (id: string) => void;
  /** Today (YYYY-MM-DD, Eastern): runs of days show "Closed today" on their closed days. */
  todayKey?: string;
  /** Heading level of the title, one below the heading it sits under. */
  level?: 4 | 5;
}

/**
 * One event: time, then title, place and labels, then the buttons. The day
 * is in the heading above; the address, description and links are in the
 * details, which open from anywhere on the card.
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
  level = 4,
}: Props) {
  const lang = useLang();
  const t = useT();
  const contentLang = useContentLang();
  const place = placeName(event.venue_name, event.town);
  const titleId = `event-${event.id}`;
  const Title = level === 4 ? 'h4' : 'h5';
  // The day heading already gives the start, so a run of days only needs its end.
  const when =
    ongoing || isMultiDay(event)
      ? [t.chamber.through(formatDayShort(endKey(event), lang)), formatDailyHours(event, lang)].filter(Boolean).join(' · ')
      : formatWhen(event, lang);
  const closedToday = todayKey !== undefined && (event.closed_dates ?? []).includes(todayKey);
  // Searching can match words in the description, which the card doesn't show: show that bit of it.
  const snippet = matchSnippet(event.description, `${event.title} ${place ?? ''} ${event.town}`, terms);
  const categories = event.categories.filter((c) => c !== 'Free');

  return (
    <article
      aria-labelledby={titleId}
      className={`event-card ${place || snippet ? '' : 'no-place'} ${event.is_chamber_event ? 'is-chamber' : ''} ${selected ? 'is-selected' : ''}`}
    >
      <p className="event-time">{when}</p>

      <Title id={titleId} lang={contentLang} className="event-title line-clamp-2 text-sm leading-snug sm:text-[0.9375rem] font-semibold [overflow-wrap:anywhere]">
        <EventLink event={event} selected={selected} onSelect={onSelect} className={WHOLE_CARD}>
          <Highlighted text={event.title} terms={terms} />
        </EventLink>
      </Title>

      {(place || snippet) && (
        <div lang={contentLang} className="event-place text-[0.8125rem] leading-snug text-ink-soft">
          {place && (
            <p className="truncate">
              <Highlighted text={place} terms={terms} />
            </p>
          )}
          {snippet && (
            <p className="truncate">
              <Highlighted text={snippet} terms={terms} />
            </p>
          )}
        </div>
      )}

      {/* Phones have room for the town and "Free"; wider cards add the categories. */}
      <div className="event-labels">
        {event.is_chamber_event && <ChamberBadge />}
        {closedToday && <span className="pill">{t.card.closedToday}</span>}
        <span className="pill">{townLabel(event.town, lang)}</span>
        {categories.map((c) => (
          <CategoryTag key={c} category={c} className="max-sm:hidden" />
        ))}
        {event.categories.includes('Free') && <CategoryTag category="Free" />}
      </div>

      <div className="event-actions">
        <a className="btn btn-sm btn-outline max-sm:hidden" href={`/ics/${event.id}.ics`}>
          <CalendarPlus aria-hidden="true" size={15} /> <span className="max-lg:sr-only">{t.detail.addToCalendar}</span>
          <span className="sr-only">
            {' '}
            “<span lang={contentLang}>{event.title}</span>”
          </span>
        </a>
        <SaveButton event={event} saved={saved} onToggle={onToggleSave} />
      </div>
    </article>
  );
}
