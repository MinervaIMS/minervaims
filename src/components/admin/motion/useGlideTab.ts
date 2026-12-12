import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { EASE_OUT, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// TABS AND CHIPS FOLLOW YOUR CHOICE (Step 122).
// ---------------------------------------------------------------------
// The sideways twin of the section menu's gliding band: in a row of tabs
// or chips, one pill slides from the choice you left to the one you made
// (Brainteasers' and IB Questions' views, the Calendar's Month, 3 months
// and Agenda, a section's pages on a phone). The items carry
// `data-glide-tab="<key>"`; the row is the pill's positioning box.
// Measured with offsetLeft and offsetWidth, in the row's own units, so it
// is right inside the scaled frame; the first placement, a resize and
// reduced motion place it without moving. The row may scroll sideways
// (the phone's chips): the pill lives inside the scrolled content.
// =====================================================================

export function useGlideTab(row: RefObject<HTMLElement>, activeKey: string | null | undefined, group?: string | null): CSSProperties | null {
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number; glide: boolean } | null>(null);
  const placed = useRef(false);
  // A resize while the band is gliding (the new page laying out) must not
  // cut the glide short: it keeps gliding to the new place.
  const glidingUntil = useRef(0);
  // A new group of tabs (another section's pages) is placed, never glided into.
  const lastGroup = useRef(group);

  const measure = (glide: boolean) => {
    const r = row.current;
    if (!r || !activeKey) { setBox(null); return; }
    const el = r.querySelector<HTMLElement>(`[data-glide-tab="${CSS.escape(activeKey)}"]`);
    if (!el) { setBox(null); return; }
    const sameGroup = lastGroup.current === group;
    lastGroup.current = group;
    const moving = (glide && sameGroup && placed.current) || Date.now() < glidingUntil.current;
    const doGlide = moving && !prefersLessMotion();
    if (glide && doGlide) glidingUntil.current = Date.now() + 360;
    setBox({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, glide: doGlide });
    placed.current = true;
  };

  useLayoutEffect(() => { measure(true); }, [activeKey, group]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const r = row.current;
    if (!r || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(r);
    return () => ro.disconnect();
  }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!box) return null;
  return {
    position: 'absolute',
    left: 0,
    top: 0,
    width: box.w,
    height: box.h,
    transform: `translate3d(${box.x}px, ${box.y}px, 0)`,
    transition: box.glide ? `transform 320ms ${EASE_OUT}, width 320ms ${EASE_OUT}` : 'none',
    pointerEvents: 'none',
  };
}
