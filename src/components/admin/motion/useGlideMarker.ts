import { useLayoutEffect, useRef, type RefObject } from 'react';
import { EASE_OUT, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// THE PAGE MARKER GLIDES (Step 121; drawn in its item since Step 124).
// ---------------------------------------------------------------------
// The section's menu marks the page you are on with a light purple band,
// and when you choose another page of the same section the band glides
// there from the page you left, so the eye follows the move.
//
// Step 121 drew one band for the whole menu and placed it by measuring
// the item it had to cover. When a measurement came out wrong (the menu
// laid out again after it was taken: a font, the scaled frame, the panel
// opening), the band stayed where the measurement put it, half over two
// items or over none, and the page you were on looked unmarked.
//
// So the band is now drawn INSIDE the item of the page you are on (the
// menu renders `[data-ws-glide]` in the active item), and it is always
// exactly on it, whatever the layout does. The glide is played on top:
// when the page changes within the section, the item you left is
// measured at that moment and the band starts from there, moved with a
// transform (both items' offsetTop, in the menu's own units, so the scaled
// frame is right too), and ends at rest in its item. A measurement that
// is off can only change where the glide starts, never where it ends.
// Reduced motion: no glide, the band simply moves.
//
// Returns true when a band should be drawn (a page of the section is open).
// =====================================================================

export function useGlideMarker(container: RefObject<HTMLElement>, activeKey: string | null | undefined): boolean {
  const last = useRef<string | null>(null);

  useLayoutEffect(() => {
    const prev = last.current;
    last.current = activeKey ?? null;
    const c = container.current;
    if (!c || !activeKey || !prev || prev === activeKey || prefersLessMotion()) return;
    const band = c.querySelector<HTMLElement>('[data-ws-glide]');
    const to = band?.parentElement ?? null;
    // The item left behind, if it is still in this menu (another section's
    // pages are not: a new section's band is placed, never glided into).
    const from = c.querySelector<HTMLElement>(`[data-glide="${CSS.escape(prev)}"]`);
    if (!band || !to || !from || typeof band.animate !== 'function') return;
    const dy = from.offsetTop - to.offsetTop;
    if (!dy || !Number.isFinite(dy)) return;
    band.animate(
      [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
      { duration: 300, easing: EASE_OUT },
    );
  }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return !!activeKey;
}
