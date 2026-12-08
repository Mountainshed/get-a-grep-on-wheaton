import { useEffect, useRef, useState } from 'react';
import type { ClientEvent } from '../lib/data';
import { endKey, formatDayLong, formatWhen, startKey } from '../lib/time';
import { CATEGORY_STYLES } from './EventCard';

interface Props {
  event: ClientEvent;
  onClose: () => void;
}

function mapUrl(event: ClientEvent): string | null {
  const place = event.address ?? (event.venue_name ? `${event.venue_name}, ${event.town}, MD` : null);
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null;
}

/** The full details of one event: the right-hand panel on desktop. */
export default function EventDetail({ event, onClose }: Props) {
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
      className={`rounded-xl border bg-card p-5 ${event.is_chamber_event ? 'border-2 border-chamber-strong' : 'border-line'}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-extrabold tracking-wider text-ink-soft uppercase">Event details</p>
        <button
          type="button"
          onClick={onClose}
          className="-mr-2 inline-flex min-h-10 items-center gap-1 rounded-md px-2 text-sm font-bold text-ink-soft hover:bg-civic-soft hover:text-ink"
        >
          <span aria-hidden="true">✕</span> Close<span className="sr-only"> event details</span>
        </button>
      </div>

      {event.is_chamber_event && (
        <p className="mt-2 inline-block rounded bg-chamber-strong px-2 py-0.5 text-xs font-extrabold tracking-wide text-[#16120f] uppercase">
          ★ Chamber event
        </p>
      )}

      <h2 id="event-detail-title" ref={headingRef} tabIndex={-1} className="mt-2 text-2xl leading-tight font-extrabold outline-none">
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
                <span className="font-mono text-civic">{time}</span>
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
                  <a href={map} target="_blank" rel="noopener" className="-my-1 inline-block py-1 font-bold">
                    Map and directions <span aria-hidden="true">↗</span>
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
          <span key={c} className={`rounded border px-2 py-0.5 text-xs font-semibold ${CATEGORY_STYLES[c] ?? 'border-line bg-paper text-ink-soft'}`}>
            {c}
          </span>
        ))}
      </div>

      <div className="mt-5 grid gap-2">
        <a className="btn btn-primary" href={`/ics/${event.id}.ics`}>
          <span aria-hidden="true">＋</span> Add to calendar
        </a>
        <a className="btn btn-outline" href={event.source_url} target="_blank" rel="noopener">
          Event page on {event.source_name} <span aria-hidden="true">↗</span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        <button type="button" className="btn btn-outline" onClick={copyLink}>
          Copy link to this event
        </button>
        <p role="status" className="min-h-5 text-sm font-semibold break-all text-ok">
          {copied}
        </p>
      </div>
    </section>
  );
}
