import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import type { ClientEvent } from '../lib/data';
import { addDays, dateTile, endKey, formatDailyHours, formatDayLong, formatDayShort } from '../lib/time';
import { eventsOnDay, startCounts, weekDays } from '../lib/view';
import EventCard, { EventLink, useContentLang } from './EventCard';
import { useLang, useT } from '../i18n/react';

interface Props {
  /** Events that pass the current filters, ignoring the "When" filter. */
  events: ClientEvent[];
  todayKey: string;
  /** The day being shown. */
  day: string;
  onDayChange: (day: string) => void;
  selectedId: string | null;
  /** Open an event's details. */
  onSelect: (id: string) => void;
  savedIds: Set<string>;
  onToggleSave: (id: string) => void;
}

function daysBetween(from: string, to: string): number {
  const ms = (key: string) => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

/** Weeks run from today: the first week is today plus six days, then onward in sevens. */
function weekStartFor(day: string, todayKey: string): string {
  const offset = Math.max(0, daysBetween(todayKey, day));
  return addDays(todayKey, Math.floor(offset / 7) * 7);
}

export default function WeekView({ events, todayKey, day, onDayChange, selectedId, onSelect, savedIds, onToggleSave }: Props) {
  const shown = day < todayKey ? todayKey : day;
  const first = weekStartFor(shown, todayKey);
  const days = useMemo(() => weekDays(first), [first]);
  const counts = useMemo(() => startCounts(events, days), [events, days]);
  const { starting, running } = useMemo(() => eventsOnDay(events, shown), [events, shown]);
  const isFirstWeek = first === todayKey;
  const lang = useLang();
  const ui = useT();
  const t = ui.week;
  const contentLang = useContentLang();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">
          {formatDayShort(days[0], lang)} – {formatDayShort(days[6], lang)}
        </h3>
        <div className="flex gap-2">
          {!isFirstWeek && (
            <button type="button" className="btn btn-sm btn-outline" onClick={() => onDayChange(todayKey)}>
              {t.thisWeek}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={isFirstWeek}
            onClick={() => onDayChange(addDays(first, -7))}
            aria-label={t.previous}
          >
            <ChevronLeft aria-hidden="true" size={18} />
          </button>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => onDayChange(addDays(first, 7))} aria-label={t.next}>
            <ChevronRight aria-hidden="true" size={18} />
          </button>
        </div>
      </div>

      <div role="group" aria-label={t.pickDay} className="mt-2 grid grid-cols-7 gap-1">
        {days.map((d) => {
          const tile = dateTile(d, lang);
          const picked = d === shown;
          const count = counts[d];
          return (
            <button
              key={d}
              type="button"
              aria-pressed={picked}
              onClick={() => onDayChange(d)}
              className={`flex min-h-13 flex-col items-center justify-center rounded-lg border px-0.5 py-1 leading-tight ${
                picked
                  ? 'border-civic bg-civic text-on-civic'
                  : 'border-line bg-card text-ink hover:border-ink'
              }`}
            >
              {/* Screen readers hear "Tuesday, December 8, 16 events"; the tile shows "TUE 8 16". */}
              <span aria-hidden="true" className="text-[0.7rem] font-semibold tracking-wide">
                {d === todayKey ? t.todayTile : tile.weekday}
              </span>
              <span className="sr-only">{formatDayLong(d, lang)}</span>
              <span aria-hidden="true" className="text-base font-bold">
                {tile.day}
              </span>
              <span className="sr-only">{d === todayKey ? t.todaySr : ','}</span>
              <span className={`text-[0.7rem] font-medium ${picked ? '' : 'text-ink-soft'}`}>
                {count}
                <span className="sr-only"> {t.events(count)}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-ink-soft">{t.countsHint}</p>

      <h3 className="mt-3 text-sm font-bold" aria-live="polite">
        {shown === todayKey ? `${ui.explorer.today} · ` : ''}
        {formatDayLong(shown, lang)}
        <span className="ml-2 font-mono text-xs font-semibold text-ink-soft">
          {starting.length} {t.events(starting.length)}
        </span>
      </h3>

      {starting.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-line-strong bg-card p-5 text-ink-soft">
          {t.empty}
        </p>
      ) : (
        <ul className="event-rows mt-1.5">
          {starting.map((event) => (
            <li key={event.id}>
              <EventCard
                event={event}
                selected={event.id === selectedId}
                onSelect={onSelect}
                saved={savedIds.has(event.id)}
                onToggleSave={onToggleSave}
              />
            </li>
          ))}
        </ul>
      )}

      {running.length > 0 && (
        <details className="mt-3 rounded-lg border border-line bg-card">
          <summary className="cursor-pointer px-3 py-2 text-sm font-bold">
            {t.alsoRunning} <span className="font-mono text-sm font-semibold text-ink-soft">({running.length})</span>
          </summary>
          <ul className="divide-y divide-line border-t border-line">
            {running.map((event) => (
              <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-1.5 text-sm">
                <span lang={contentLang}>
                  <EventLink event={event} onSelect={onSelect} selected={event.id === selectedId} className="font-semibold" />
                </span>
                <span className="font-mono text-xs text-ink-soft">
                  {[t.through(formatDayShort(endKey(event), lang)), formatDailyHours(event, lang)].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
