import { CircleMinus, CirclePlus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useT } from '../i18n/react';
import type { ClientEvent } from '../lib/data';
import { dayParts } from '../lib/threads';

interface ThreadProps {
  /** Unique on the page; the section gets id "thread-…" and its heading "day-…" or "part-…". */
  id: string;
  /** A day (its heading stays on screen while you scroll through it), or a part of one. */
  level: 'day' | 'part';
  label: ReactNode;
  count: number;
  open: boolean;
  onToggle: () => void;
  /** Shown beside the label while folded, on wider screens. */
  preview?: ReactNode;
  /** Buttons at the end of the heading. */
  actions?: ReactNode;
  children: ReactNode;
}

/** One foldable branch: a heading with ⊖ or ⊕, and a line down its left side that folds it too. */
export default function Thread({ id, level, label, count, open, onToggle, preview, actions, children }: ThreadProps) {
  const t = useT();
  const Heading = level === 'day' ? 'h3' : 'h4';
  const Icon = open ? CircleMinus : CirclePlus;
  return (
    <section id={`thread-${id}`} aria-labelledby={`${level}-${id}`} className={`thread is-${level}`}>
      <div className="thread-head">
        <Heading id={`${level}-${id}`} className="min-w-0 flex-1">
          <button type="button" data-thread-toggle aria-expanded={open} onClick={onToggle} className="thread-toggle">
            <Icon aria-hidden="true" size={18} strokeWidth={1.75} className="shrink-0 text-ink-mute" />
            <span className="truncate">{label}</span>
            <span className="shrink-0 text-[0.8125rem] font-normal text-ink-mute">
              {count}
              <span className="max-sm:sr-only"> {t.explorer.count(count, 'all')}</span>
            </span>
            {!open && preview && (
              <span aria-hidden="true" className="min-w-0 flex-1 truncate text-left text-[0.8125rem] font-normal text-ink-mute max-md:hidden">
                {preview}
              </span>
            )}
          </button>
        </Heading>
        {actions}
      </div>
      {open && (
        <div className="thread-body">
          {/* A second way to fold, for the mouse and touch; the heading's button is the one for keyboards. */}
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={onToggle} className="thread-line" />
          {children}
        </div>
      )}
    </section>
  );
}

/** A day's events: under Morning, Afternoon and so on when there are enough, otherwise as one short list. */
export function DayParts({
  day,
  events,
  isOpen,
  onToggle,
  children,
}: {
  day: string;
  events: ClientEvent[];
  isOpen: (id: string) => boolean;
  onToggle: (id: string) => void;
  children: (events: ClientEvent[], level: 4 | 5) => ReactNode;
}) {
  const t = useT();
  return (
    <>
      {dayParts(events).map((part) => {
        if (part.key === null) return <div key="all">{children(part.events, 4)}</div>;
        const id = `${day}-${part.key}`;
        return (
          <Thread
            key={id}
            id={id}
            level="part"
            label={t.explorer.parts[part.key]}
            count={part.events.length}
            open={isOpen(id)}
            onToggle={() => onToggle(id)}
          >
            {children(part.events, 5)}
          </Thread>
        );
      })}
    </>
  );
}
