import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { prefersLessMotion } from '@/lib/motion';

// =====================================================================
// THE SEMESTERS' DECKS IN ONE ROW (Step 125), Events > My Events.
// ---------------------------------------------------------------------
// The collection is one deck per semester, newest first, in a row that
// scrolls sideways: the earlier semesters follow to the right, reached by
// a swipe, a trackpad, the keyboard, or the two arrows under the row,
// which appear only when the row is longer than the page. Each column is
// wide enough for its deck to fan out inside it (deckLayout), and the row
// scrolls through its own scrollLeft, never by scrolling the page.
// =====================================================================

export function DeckRail({ children, count, hint }: {
  children: ReactNode;
  /** How many decks the row holds, so the arrows are measured again when it changes. */
  count: number;
  /** The line under the row: how to open a deck. */
  hint: string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  useEffect(() => {
    const el = rail.current;
    if (!el) return undefined;
    const read = () => setEdge({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    read();
    el.addEventListener('scroll', read, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    ro?.observe(el);
    return () => { el.removeEventListener('scroll', read); ro?.disconnect(); };
  }, [count]);

  /** One semester further, through the row's own scrollLeft. */
  const step = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const col = el.querySelector<HTMLElement>('[data-deck-col]');
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const by = col ? col.offsetWidth + gap : el.clientWidth * 0.8;
    el.scrollBy({ left: dir * by, behavior: prefersLessMotion() ? 'auto' : 'smooth' });
  };
  const scrolls = !(edge.start && edge.end);

  return (
    <div className="space-y-2" data-deck-rail-box>
      <div
        ref={rail}
        className="deck-rail flex snap-x snap-mandatory gap-x-6 overflow-x-auto pb-2"
        role="list"
        aria-label="Your tickets, semester by semester, newest first"
        data-deck-rail
      >
        {children}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground" data-deck-hint>
          {hint}{scrolls ? ' Earlier semesters follow to the right.' : ''}
        </p>
        {scrolls && (
          <div className="flex shrink-0 gap-2" data-deck-arrows>
            <button
              type="button" data-ro aria-label="Later semesters" disabled={edge.start} onClick={() => step(-1)}
              className="inline-flex h-11 w-11 items-center justify-center border border-separator text-accent transition-colors hover:bg-accent/5 disabled:opacity-35 lg:h-9 lg:w-9"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button" data-ro aria-label="Earlier semesters" disabled={edge.end} onClick={() => step(1)}
              className="inline-flex h-11 w-11 items-center justify-center border border-separator text-accent transition-colors hover:bg-accent/5 disabled:opacity-35 lg:h-9 lg:w-9"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default DeckRail;
