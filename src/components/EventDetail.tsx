import { CalendarPlus, ExternalLink, Link2, MapPin, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ClientEvent } from '../lib/data';
import { endKey, formatClosedDates, formatDailyHours, formatDayLong, formatWhen, isMultiDay, startKey } from '../lib/time';
import { CategoryTag, ChamberBadge, SaveButton, useContentLang } from './EventCard';
import { HOME_PATH } from '../i18n/lang';
import { useLang, useT } from '../i18n/react';

interface Props {
  event: ClientEvent;
  onClose: () => void;
  saved: boolean;
  onToggleSave: (id: string) => void;
  /** The event is over (a shared link to it can still be opened). */
  ended?: boolean;
  /** Today (YYYY-MM-DD, Eastern): only closed days from today on are listed. */
  todayKey: string;
}

/**
 * A Maps search for the event's place: its street address, or the venue
 * with its town ("Nearby" isn't a place, so those get the county instead).
 */
export function mapUrl(event: Pick<ClientEvent, 'address' | 'venue_name' | 'town'>): string | null {
  const area = event.town === 'Nearby' ? 'Montgomery County' : event.town;
  const place = event.address ?? (event.venue_name ? `${event.venue_name}, ${area}, MD` : null);
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null;
}

/** The full details of one event: the right-hand panel on desktop, a panel that slides up on phones. */
export default function EventDetail({ event, onClose, saved, onToggleSave, ended = false, todayKey }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState('');
  const lang = useLang();
  const ui = useT();
  const t = ui.detail;
  const contentLang = useContentLang();

  // Move focus to the new event's title so keyboard and screen-reader users land in the panel.
  useEffect(() => {
    headingRef.current?.focus();
    setCopied('');
  }, [event.id]);

  const first = startKey(event);
  const last = endKey(event);
  const day = first === last ? formatDayLong(first, lang) : t.dayRange(formatDayLong(first, lang), formatDayLong(last, lang));
  const multiDay = isMultiDay(event);
  const time = event.all_day ? (first === last ? formatWhen(event, lang) : formatDailyHours(event, lang)) : formatWhen(event, lang);
  const closedAhead = (event.closed_dates ?? []).filter((d) => d >= todayKey);
  const map = mapUrl(event);
  const truncated = event.description.endsWith('…');

  async function copyLink() {
    const url = `${window.location.origin}${HOME_PATH[lang]}?event=${encodeURIComponent(event.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(ui.explorer.linkCopied);
    } catch {
      setCopied(url);
    }
  }

  return (
    <section
      id="event-detail"
      aria-labelledby="event-detail-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
      className={`rounded-xl border bg-card p-4 ${event.is_chamber_event ? 'border-2 border-chamber-strong' : 'border-line'}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold tracking-wider text-ink-soft uppercase">{t.heading}</p>
        <button
          type="button"
          onClick={onClose}
          className="-mr-2 inline-flex min-h-10 items-center gap-1 rounded-md px-2 text-sm font-bold text-ink-soft hover:bg-civic-soft hover:text-ink"
        >
          <X aria-hidden="true" size={18} /> {ui.explorer.close}
          <span className="sr-only">{t.closeSuffix}</span>
        </button>
      </div>

      {event.is_chamber_event && (
        <p className="mt-2">
          <ChamberBadge />
        </p>
      )}

      {ended && (
        <div className="mt-3 rounded-lg border border-line-strong bg-paper p-3 text-sm">
          <p className="font-bold">{t.ended}</p>
          <p className="mt-1 text-ink-soft">{t.endedBody}</p>
        </div>
      )}

      <h2 id="event-detail-title" lang={contentLang} ref={headingRef} tabIndex={-1} className="mt-1 text-xl leading-tight font-bold tracking-tight outline-none">
        {event.title}
      </h2>

      <dl className="mt-3 space-y-2 text-sm">
        <div>
          <dt className="font-bold">{t.when}</dt>
          <dd className="text-ink-soft">
            {day}
            {time && (
              <>
                <br />
                <span className="font-semibold text-civic">{time}</span>
              </>
            )}
            {closedAhead.length > 0 && (
              <>
                <br />
                <span className="font-semibold text-ink">{t.closed(formatClosedDates(closedAhead, lang))}</span>
              </>
            )}
            {multiDay && !event.daily_hours && !event.closed_dates?.length && (
              <>
                <br />
                {t.checkSchedule}
              </>
            )}
          </dd>
        </div>
        <div>
          <dt className="font-bold">{t.where}</dt>
          <dd className="text-ink-soft [overflow-wrap:anywhere]">
            {event.venue_name || event.address ? (
              <>
                <span lang={contentLang}>{event.venue_name}</span>
                {event.venue_name && event.address && <br />}
                {event.address}
              </>
            ) : (
              t.placeUnknown
            )}
            {map && (
              <>
                <br />
                <a href={map} target="_blank" rel="noopener" className="-my-1 inline-flex items-center gap-1 py-1 font-semibold">
                  <MapPin aria-hidden="true" size={15} /> {t.map}
                  <span className="sr-only">{t.newTab}</span>
                </a>
              </>
            )}
          </dd>
        </div>
      </dl>

      {event.description && (
        <div className="mt-3 border-t border-line pt-3">
          <p lang={contentLang} className="text-sm leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">
            {event.description}
          </p>
          {truncated && <p className="mt-2 text-sm text-ink-soft">{t.truncated}</p>}
          {t.englishNote && <p className="mt-2 text-sm text-ink-soft italic">{t.englishNote}</p>}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {event.categories.map((c) => (
          <CategoryTag key={c} category={c} />
        ))}
      </div>

      <div className="mt-4 grid gap-2">
        {!ended && (
          <>
            <a className="btn btn-primary" href={`/ics/${event.id}.ics`}>
              <CalendarPlus aria-hidden="true" size={17} /> {t.addToCalendar}
            </a>
            <SaveButton event={event} saved={saved} onToggle={onToggleSave} label={t.saveEvent} className="btn btn-outline" />
          </>
        )}
        <a className={`btn ${ended ? 'btn-primary' : 'btn-outline'}`} href={event.source_url} target="_blank" rel="noopener">
          <ExternalLink aria-hidden="true" size={16} /> {t.eventPageOn(event.source_name)}
          <span className="sr-only">{t.newTab}</span>
        </a>
        <button type="button" className="btn btn-outline" onClick={copyLink}>
          <Link2 aria-hidden="true" size={16} /> {t.copyLink}
        </button>
        <p role="status" className="min-h-5 text-sm font-semibold break-all text-ok">
          {copied}
        </p>
      </div>
    </section>
  );
}
