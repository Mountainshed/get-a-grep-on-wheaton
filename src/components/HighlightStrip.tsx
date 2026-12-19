import { CalendarPlus, ExternalLink, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLang, useT } from '../i18n/react';
import { townLabel } from '../i18n/ui';
import type { ClientEvent } from '../lib/data';
import { featuredTime, type Highlights } from '../lib/highlights';
import { placeName } from '../lib/place';
import { dateTile, endKey, formatDailyHours, formatDayShort, formatWhen, startKey } from '../lib/time';
import { CategoryTag, EventLink, WHOLE_CARD, useContentLang, type SelectEvent } from './EventCard';

interface Props {
  highlights: Highlights<ClientEvent>;
  now: Date;
  todayKey: string;
  selectedId: string | null;
  onSelect: SelectEvent;
  /** How many Chamber events are coming up, and how to list them. */
  chamberCount: number;
  onShowChamber: () => void;
  chamberCalendarUrl: string;
}

/** Up to three cards above the list: the Chamber (gold), something ongoing (red) and something today (white or black). */
export default function HighlightStrip({
  highlights: { chamber, ongoing, featured },
  now,
  todayKey,
  selectedId,
  onSelect,
  chamberCount,
  onShowChamber,
  chamberCalendarUrl,
}: Props) {
  const lang = useLang();
  const t = useT();
  const contentLang = useContentLang();

  const title = (event: ClientEvent) => (
    <h3 lang={contentLang} className="mt-1 line-clamp-1 text-[0.9375rem] leading-snug font-semibold md:line-clamp-2">
      <EventLink event={event} selected={event.id === selectedId} onSelect={onSelect} className={WHOLE_CARD} />
    </h3>
  );
  const meta = (parts: Array<string | null>) => (
    <p className="line-clamp-1 text-[0.8125rem] leading-snug text-ink-soft md:line-clamp-2">{parts.filter(Boolean).join(' · ')}</p>
  );
  const labels = (event: ClientEvent) => (
    <div className="mt-auto flex gap-1 overflow-hidden pt-1.5">
      <span className="pill">{townLabel(event.town, lang)}</span>
      {event.categories
        .filter((c) => c !== 'Free')
        .slice(0, 1)
        .map((c) => (
          <CategoryTag key={c} category={c} />
        ))}
      {event.categories.includes('Free') && <CategoryTag category="Free" />}
    </div>
  );

  const chamberStarted = chamber !== null && startKey(chamber) < todayKey;
  const tile = chamber && dateTile(chamberStarted ? endKey(chamber) : startKey(chamber), lang);

  const featuredAt = featured ? featuredTime(featured, now) : 'later';

  return (
    <section aria-label={t.highlights.label} className="highlights">
      <article className="highlight surface border-t-gold">
        <div className="flex justify-between gap-3">
          <div className="min-w-0">
            <Eyebrow className="bg-gold-soft text-gold-text">
              <Star aria-hidden="true" size={11} strokeWidth={2.5} /> {t.chamber.heading}
            </Eyebrow>
            {chamber ? (
              <>
                {title(chamber)}
                {meta([
                  chamberStarted
                    ? t.chamber.through(formatDayShort(endKey(chamber), lang))
                    : `${formatDayShort(startKey(chamber), lang)}, ${formatWhen(chamber, lang)}`,
                  placeName(chamber.venue_name, chamber.town) ?? t.chamber.org,
                ])}
              </>
            ) : (
              <p className="mt-1 text-[0.8125rem] leading-snug text-ink-soft">{t.chamber.none}</p>
            )}
          </div>
          {tile && (
            // Events already under way show the day they end: "THRU / 25 / DEC".
            <div aria-hidden="true" className="flex shrink-0 flex-col items-center text-[0.6875rem] leading-tight font-medium text-ink-soft">
              <span>{chamberStarted ? t.chamber.thru : tile.weekday}</span>
              <span className="text-lg leading-tight font-bold text-ink">{tile.day}</span>
              <span>{tile.month}</span>
            </div>
          )}
        </div>
        <p className="relative z-[1] mt-auto flex flex-wrap gap-x-4 pt-1 text-[0.8125rem] font-semibold">
          {chamber ? (
            <a href={`/ics/${chamber.id}.ics`} className="inline-flex items-center gap-1 py-0.5 text-gold-text no-underline hover:text-gold-text hover:underline">
              <CalendarPlus aria-hidden="true" size={14} /> {t.chamber.addToCalendar}
            </a>
          ) : (
            <a href={chamberCalendarUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1 py-0.5 text-gold-text no-underline hover:text-gold-text hover:underline">
              {t.chamber.calendar} <ExternalLink aria-hidden="true" size={13} />
              <span className="sr-only">{t.detail.newTab}</span>
            </a>
          )}
          {chamberCount > 1 && (
            <button type="button" onClick={onShowChamber} className="py-0.5 text-gold-text hover:underline">
              {t.chamber.showAll(chamberCount)}
            </button>
          )}
        </p>
      </article>

      {ongoing && (
        <article className="highlight surface border-t-brand">
          <Eyebrow className="bg-red-soft text-red-text">{t.highlights.ongoing}</Eyebrow>
          {title(ongoing)}
          {meta([
            formatDailyHours(ongoing, lang) ?? t.chamber.through(formatDayShort(endKey(ongoing), lang)),
            placeName(ongoing.venue_name, ongoing.town),
          ])}
          {labels(ongoing)}
        </article>
      )}

      {featured && (
        <article className="highlight surface border-t-ink">
          <Eyebrow className="bg-pill text-ink">
            {featuredAt === 'later' ? formatDayShort(startKey(featured), lang) : t.highlights[featuredAt]}
          </Eyebrow>
          {title(featured)}
          {meta([formatWhen(featured, lang), placeName(featured.venue_name, featured.town)])}
          {labels(featured)}
        </article>
      )}
    </section>
  );
}

function Eyebrow({ className, children }: { className: string; children: ReactNode }) {
  return (
    <p className={`flex w-fit items-center gap-1 self-start rounded-md whitespace-nowrap px-1.5 text-[0.6875rem] leading-[1.125rem] font-semibold tracking-wide uppercase ${className}`}>
      {children}
    </p>
  );
}
