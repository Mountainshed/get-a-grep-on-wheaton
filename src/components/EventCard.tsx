import { CalendarPlus, ExternalLink, Heart, Star } from 'lucide-react';
import { useState } from 'react';
import type { ClientEvent } from '../lib/data';
import { highlight } from '../lib/filters';
import { dateTile, endKey, formatDailyHours, formatDayShort, formatWhen, startKey } from '../lib/time';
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
      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${CATEGORY_STYLES[category] ?? 'border-line bg-paper text-ink-soft'}`}
    >
      {t.categories[category as Category] ?? category}
    </span>
  );
}

export function ChamberBadge() {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-chamber-strong px-2.5 py-0.5 text-xs font-bold text-[#16120f]">
      <Star aria-hidden="true" size={12} strokeWidth={2.5} /> {t.card.chamber}
    </span>
  );
}

/** Heart toggle. The name stays "Save …"; aria-pressed carries the state, the filled heart shows it. */
export function SaveButton({
  event,
  saved,
  onToggle,
  label,
  className = 'btn btn-sm btn-ghost',
}: {
  event: Pick<ClientEvent, 'id' | 'title'>;
  saved: boolean;
  onToggle: (id: string) => void;
  label?: string;
  className?: string;
}) {
  const t = useT();
  const contentLang = useContentLang();
  return (
    <button type="button" className={className} aria-pressed={saved} onClick={() => onToggle(event.id)}>
      <Heart aria-hidden="true" size={16} fill={saved ? 'currentColor' : 'none'} />
      {label ?? t.card.save}
      <span className="sr-only">
        {' '}
        “<span lang={contentLang}>{event.title}</span>”
      </span>
    </button>
  );
}

/** Calendar-style date: "SAT / 12 / DEC", or "THRU / 25 / DEC" for events already under way. */
export function DateTile({ event, ongoing = false }: { event: ClientEvent; ongoing?: boolean }) {
  const lang = useLang();
  const t = useT();
  const tile = dateTile(ongoing ? endKey(event) : startKey(event), lang);
  return (
    <div
      aria-hidden="true"
      className="flex w-12 shrink-0 flex-col items-center self-start rounded-lg bg-civic-soft py-1.5 leading-none text-civic-dark"
    >
      <span className="text-[0.65rem] font-semibold tracking-wide">{ongoing ? t.chamber.thru : tile.weekday}</span>
      <span className="mt-0.5 text-xl font-bold">{tile.day}</span>
      <span className="mt-0.5 text-[0.65rem] font-semibold tracking-wide">{tile.month}</span>
    </div>
  );
}

interface Props {
  event: ClientEvent;
  terms: string[];
  ongoing?: boolean;
  /** This event is open in the details panel. */
  selected?: boolean;
  /** Desktop: the title opens the details panel instead of the source page. */
  onSelect?: (id: string) => void;
  saved?: boolean;
  onToggleSave?: (id: string) => void;
  /** Today (YYYY-MM-DD, Eastern): runs of days show "Closed today" on their closed days. */
  todayKey?: string;
}

export default function EventCard({
  event,
  terms,
  ongoing = false,
  selected = false,
  onSelect,
  saved = false,
  onToggleSave,
  todayKey,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const lang = useLang();
  const t = useT();
  const contentLang = useContentLang();
  const where = [event.venue_name, event.town !== 'Nearby' ? event.town : null].filter(Boolean).join(' · ');
  const longDescription = event.description.length > 160;
  const titleId = `event-${event.id}`;
  const hours = formatDailyHours(event, lang);
  const when = ongoing
    ? [t.chamber.through(formatDayShort(endKey(event), lang)), hours].filter(Boolean).join(' · ')
    : formatWhen(event, lang);
  const closedToday = todayKey !== undefined && (event.closed_dates ?? []).includes(todayKey);

  return (
    <article
      aria-labelledby={titleId}
      className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-xl border bg-card p-4 shadow-card sm:gap-x-4 ${
        event.is_chamber_event ? 'border-chamber-strong border-l-4' : 'border-line'
      } ${selected ? 'outline-3 outline-offset-2 outline-civic' : ''}`}
    >
      <DateTile event={event} ongoing={ongoing} />

      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="font-semibold text-civic">{when}</span>
          {closedToday && (
            <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs font-semibold text-ink">
              {t.card.closedToday}
            </span>
          )}
          {event.is_chamber_event && <ChamberBadge />}
        </p>

        <h3 id={titleId} lang={contentLang} className="mt-0.5 text-lg leading-snug font-semibold [overflow-wrap:anywhere]">
          {onSelect ? (
            <button
              type="button"
              data-event-button={event.id}
              aria-expanded={selected}
              aria-controls={selected ? 'event-detail' : undefined}
              onClick={() => onSelect(event.id)}
              className="text-left text-ink underline-offset-4 hover:text-civic hover:underline"
            >
              <Highlighted text={event.title} terms={terms} />
            </button>
          ) : (
            <a href={event.source_url} target="_blank" rel="noopener" className="text-ink hover:text-civic">
              <Highlighted text={event.title} terms={terms} />
            </a>
          )}
        </h3>

        {(where || event.address) && (
          <p lang={contentLang} className="mt-0.5 text-sm text-ink-soft [overflow-wrap:anywhere]">
            {where && <Highlighted text={where} terms={terms} />}
            {event.address && <span className="block">{event.address}</span>}
          </p>
        )}

        {event.description && (
          <div className="mt-2 text-[0.94rem] text-ink">
            <p lang={contentLang} className={`whitespace-pre-line [overflow-wrap:anywhere] ${expanded ? '' : 'line-clamp-2'}`}>
              <Highlighted text={event.description} terms={terms} />
            </p>
            {longDescription && (
              <button
                type="button"
                className="-my-1.5 inline-block py-1.5 pr-3 text-sm font-semibold text-civic underline underline-offset-2"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? t.card.showLess : t.card.readMore}
              </button>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {event.categories.map((c) => (
            <CategoryTag key={c} category={c} />
          ))}
          <span className="text-xs text-ink-soft">{t.card.via(event.source_name)}</span>
        </div>
      </div>

      {/* Actions: their own full-width row on narrow cards, under the text on wider ones. */}
      <div className="col-span-2 mt-2 -mr-2 -mb-1.5 flex flex-wrap justify-end gap-0.5 @lg:col-span-1 @lg:col-start-2">
        {onToggleSave && <SaveButton event={event} saved={saved} onToggle={onToggleSave} />}
        <a className="btn btn-sm btn-ghost" href={`/ics/${event.id}.ics`} aria-label={t.card.addToCalendarLabel(event.title)}>
          <CalendarPlus aria-hidden="true" size={16} /> {t.card.calendar}
        </a>
        <a
          className="btn btn-sm btn-ghost"
          href={event.source_url}
          target="_blank"
          rel="noopener"
          aria-label={t.card.eventPageLabel(event.title, event.source_name)}
        >
          <ExternalLink aria-hidden="true" size={16} /> {t.card.eventPage}
        </a>
      </div>
    </article>
  );
}
