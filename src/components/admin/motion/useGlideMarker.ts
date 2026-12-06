import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { EASE_OUT, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// THE PAGE MARKER GLIDES (Step 121).
// ---------------------------------------------------------------------
// The section's menu marks the page you are on with a light purple band.
// It used to jump: the old band vanished and a new one appeared. Now there
// is one band, and it glides from the page you left to the page you
// chose, so the eye follows the move instead of searching for it.
//
// The items carry `data-glide="<key>"`; the container is the band's
// positioning box. Measured with offsetTop and offsetHeight, which are in
// the container's own units, so it is right inside the 90% frame too. The
// first placement, a resize and reduced motion place it without moving.
// =====================================================================

export function useGlideMarker(container: RefObject<HTMLElement>, activeKey: string | null | undefined): CSSProperties | null {
  const [box, setBox] = useState<{ y: number; h: number; glide: boolean } | null>(null);
  const placed = useRef(false);
  // A resize while the band is gliding (the new page laying out) must not
  // cut the glide short: it keeps gliding to the new place.
  const glidingUntil = useRef(0);

  const measure = (glide: boolean) => {
    const c = container.current;
    if (!c || !activeKey) { setBox(null); return; }
    const el = c.querySelector<HTMLElement>(`[data-glide="${CSS.escape(activeKey)}"]`);
    if (!el) { setBox(null); return; }
    const moving = (glide && placed.current) || Date.now() < glidingUntil.current;
    const doGlide = moving && !prefersLessMotion();
    if (glide && doGlide) glidingUntil.current = Date.now() + 340;
    setBox({ y: el.offsetTop, h: el.offsetHeight, glide: doGlide });
    placed.current = true;
  };

  useLayoutEffect(() => { measure(true); }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = container.current;
    if (!c || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(c);
    return () => ro.disconnect();
  }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!box) return null;
  return {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: box.h,
    transform: `translate3d(0, ${box.y}px, 0)`,
    transition: box.glide ? `transform 300ms ${EASE_OUT}` : 'none',
    pointerEvents: 'none',
  };
}
