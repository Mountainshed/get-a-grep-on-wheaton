import { CalendarPlus, ExternalLink, Link2, MapPin, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ClientEvent } from '../lib/data';
import { endKey, formatDayLong, formatWhen, startKey } from '../lib/time';
import { CategoryTag, ChamberBadge, SaveButton } from './EventCard';

interface Props {
  event: ClientEvent;
  onClose: () => void;
  saved: boolean;
  onToggleSave: (id: string) => void;
}

function mapUrl(event: ClientEvent): string | null {
  const place = event.address ?? (event.venue_name ? `${event.venue_name}, ${event.town}, MD` : null);
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null;
}

/** The full details of one event: the right-hand panel on desktop. */
export default function EventDetail({ event, onClose, saved, onToggleSave }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState('');

  // Move focus to the new event's title so keyboard and screen-reader users land in the panel.
  useEffect(() => {
    headingRef.current?.focus();
    setCopied('');
  }, [event.id]);

  const first = startKey(event);
  const last = endKey(event);
  const day = first === last ? formatDayLong(first) : `${formatDayLong(first)} to ${formatDayLong(last)}`;
  const time = event.all_day ? (first === last ? 'All day' : null) : formatWhen(event);
  const map = mapUrl(event);
  const truncated = event.description.endsWith('…');

  async function copyLink() {
    const url = `${window.location.origin}/?event=${encodeURIComponent(event.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied('Link copied');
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
      className={`rounded-2xl border bg-card p-5 shadow-card ${event.is_chamber_event ? 'border-2 border-chamber-strong' : 'border-line'}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold tracking-wider text-ink-soft uppercase">Event details</p>
        <button
          type="button"
          onClick={onClose}
          className="-mr-2 inline-flex min-h-10 items-center gap-1 rounded-md px-2 text-sm font-bold text-ink-soft hover:bg-civic-soft hover:text-ink"
        >
          <X aria-hidden="true" size={18} /> Close<span className="sr-only"> event details</span>
        </button>
      </div>

      {event.is_chamber_event && (
        <p className="mt-2">
          <ChamberBadge />
        </p>
      )}

      <h2 id="event-detail-title" ref={headingRef} tabIndex={-1} className="mt-2 text-2xl leading-tight font-bold tracking-tight outline-none">
        {event.title}
      </h2>

      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="font-bold">When</dt>
          <dd className="text-ink-soft">
            {day}
            {time && (
              <>
                <br />
                <span className="font-semibold text-civic">{time}</span>
              </>
            )}
          </dd>
        </div>
        {(event.venue_name || event.address) && (
          <div>
            <dt className="font-bold">Where</dt>
            <dd className="text-ink-soft">
              {event.venue_name}
              {event.venue_name && event.address && <br />}
              {event.address}
              {map && (
                <>
                  <br />
                  <a href={map} target="_blank" rel="noopener" className="-my-1 inline-flex items-center gap-1 py-1 font-semibold">
                    <MapPin aria-hidden="true" size={15} /> Map and directions
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </>
              )}
            </dd>
          </div>
        )}
      </dl>

      {event.description && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-[0.95rem] leading-relaxed whitespace-pre-line">{event.description}</p>
          {truncated && <p className="mt-2 text-sm text-ink-soft">The rest of the description is on the event page.</p>}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {event.categories.map((c) => (
          <CategoryTag key={c} category={c} />
        ))}
      </div>

      <div className="mt-5 grid gap-2">
        <a className="btn btn-primary" href={`/ics/${event.id}.ics`}>
          <CalendarPlus aria-hidden="true" size={17} /> Add to calendar
        </a>
        <SaveButton event={event} saved={saved} onToggle={onToggleSave} label="Save event" className="btn btn-outline" />
        <a className="btn btn-outline" href={event.source_url} target="_blank" rel="noopener">
          <ExternalLink aria-hidden="true" size={16} /> Event page on {event.source_name}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        <button type="button" className="btn btn-outline" onClick={copyLink}>
          <Link2 aria-hidden="true" size={16} /> Copy link to this event
        </button>
        <p role="status" className="min-h-5 text-sm font-semibold break-all text-ok">
          {copied}
        </p>
      </div>
    </section>
  );
}
