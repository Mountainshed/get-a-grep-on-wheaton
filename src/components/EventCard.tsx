import { useState } from 'react';
import type { ClientEvent } from '../lib/data';
import { highlight } from '../lib/filters';
import { endKey, formatDayShort, formatWhen } from '../lib/time';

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

interface Props {
  event: ClientEvent;
  terms: string[];
  ongoing?: boolean;
  /** This event is open in the details panel. */
  selected?: boolean;
  /** Desktop: the title opens the details panel instead of the source page. */
  onSelect?: (id: string) => void;
}

export default function EventCard({ event, terms, ongoing = false, selected = false, onSelect }: Props) {
  const [expanded, setExpanded] = useState(false);
  const where = [event.venue_name, event.town !== 'Nearby' ? event.town : null].filter(Boolean).join(' · ');
  const longDescription = event.description.length > 180;
  const titleId = `event-${event.id}`;

  return (
    <article
      aria-labelledby={titleId}
      className={`rounded-lg border bg-card p-4 @lg:grid @lg:grid-cols-[8.5rem_1fr] @lg:gap-4 ${
        event.is_chamber_event ? 'border-chamber-strong border-l-[6px]' : 'border-line'
      } ${selected ? 'outline-3 outline-offset-2 outline-civic' : ''}`}
    >
      <p className="font-mono text-sm font-semibold text-ink-soft @lg:pt-0.5">
        {ongoing ? `Through ${formatDayShort(endKey(event))}` : formatWhen(event)}
      </p>

      <div className="mt-1 min-w-0 @lg:mt-0">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <h3 id={titleId} className="min-w-0 flex-1 text-lg leading-snug font-bold">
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
          {event.is_chamber_event && (
            <span className="rounded bg-chamber-strong px-2 py-0.5 text-xs font-extrabold tracking-wide text-ink uppercase">
              ★ Chamber
            </span>
          )}
        </div>

        {(where || event.address) && (
          <p className="mt-1 text-sm text-ink-soft">
            {where && <Highlighted text={where} terms={terms} />}
            {event.address && (
              <>
                {where ? <br /> : null}
                <span className="text-ink-soft/90">{event.address}</span>
              </>
            )}
          </p>
        )}

        {event.description && (
          <div className="mt-2 text-[0.94rem] text-ink">
            <p className={`whitespace-pre-line ${expanded ? '' : 'line-clamp-2'}`}>
              <Highlighted text={event.description} terms={terms} />
            </p>
            {longDescription && (
              <button
                type="button"
                className="-my-2 mt-0 inline-block py-3 pr-4 text-sm font-semibold text-civic underline underline-offset-2"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? 'Less' : 'More'}
              </button>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {event.categories.map((c) => (
            <span
              key={c}
              className={`rounded border px-2 py-0.5 text-xs font-semibold ${
                CATEGORY_STYLES[c] ?? 'border-line bg-paper text-ink-soft'
              }`}
            >
              {c}
            </span>
          ))}
          <span className="text-xs text-ink-soft">
            via <span className="font-semibold">{event.source_name}</span>
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <a className="btn btn-primary" href={`/ics/${event.id}.ics`} aria-label={`Add “${event.title}” to your calendar`}>
            <span aria-hidden="true">＋</span> Add to calendar
          </a>
          <a
            className="btn btn-outline"
            href={event.source_url}
            target="_blank"
            rel="noopener"
            aria-label={`Original event page for “${event.title}” (opens in a new tab)`}
          >
            Event page <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </article>
  );
}
