import { useLayoutEffect, useRef, type RefObject } from 'react';
import { EASE_OUT, play, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// A REGISTER'S ROWS GLIDE TO THEIR NEW PLACES (Step 121).
// ---------------------------------------------------------------------
// When a search, a filter or a sort changes a list, the rows that stay
// glide from where they were to where they now are, and the rows that
// arrive rise in, a few at a time. The reader sees what moved instead of
// a list that blinks into another list.
//
// Each row carries `data-flip="<stable key>"`. After every change the
// hook reads each row's offsetTop (the container's own units, so it is
// right inside the scaled frame), compares it with the last reading, and
// plays the difference backwards (the FLIP technique: first, last,
// invert, play). Only rows on screen move; at most twelve rise in; the
// rest simply appear. Nothing moves under reduced motion.
// =====================================================================

export function useFlipList(container: RefObject<HTMLElement>, signature: unknown): void {
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const c = container.current;
    if (!c) return;
    const rows = Array.from(c.querySelectorAll<HTMLElement>('[data-flip]'));
    const next = new Map<string, number>();
    for (const el of rows) next.set(el.dataset.flip as string, el.offsetTop);
    const had = last.current;
    last.current = next;
    if (had.size === 0 || prefersLessMotion()) return;
    const viewTop = -80;
    const viewBottom = (typeof window !== 'undefined' ? window.innerHeight : 1000) + 80;
    let rising = 0;
    for (const el of rows) {
      const r = el.getBoundingClientRect();
      if (r.bottom < viewTop || r.top > viewBottom) continue;
      const key = el.dataset.flip as string;
      const before = had.get(key);
      const after = next.get(key) as number;
      if (before === undefined) {
        if (rising >= 12) continue;
        play(el, [{ opacity: 0, transform: 'translate3d(0, 8px, 0)' }, { opacity: 1, transform: 'none' }],
          { duration: 240, delay: rising * 16, fill: 'backwards', easing: EASE_OUT });
        rising += 1;
      } else if (before !== after) {
        play(el, [{ transform: `translate3d(0, ${before - after}px, 0)` }, { transform: 'none' }], { duration: 320 });
      }
    }
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps
}
