import { useLayoutEffect, useRef } from 'react';
import { EASE_OUT, play, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// PAGES ARRIVE FROM WHERE YOU ARE GOING (Step 122).
// ---------------------------------------------------------------------
// A new page rises gently into place in the direction of travel: further
// down the menu, it comes up from a little below; further up, it comes
// down from a little above; the same distance both ways, 260 ms, with the
// page you asked for already there underneath (only its picture moves).
// It pairs with the gliding band of the section's menu, which moves the
// same way at the same moment.
//
// The page is the pane's own child (`[data-ws-pane]`, on a computer and on
// a phone alike): no wrapper is added, so no page's layout, sticky bar or
// height changes. A page that first shows the workspace's loader rises
// when its content replaces the loader (watched for a second and a half).
// Transform and opacity only; nothing under reduced motion.
// =====================================================================

const isChrome = (el: Element) =>
  el.matches('.ws-help-fab, .ws-help-roll, [data-help-panel], script, style')
  || !!el.querySelector(':scope > .animate-markPulse, :scope > div > .animate-markPulse')
  || el.classList.contains('animate-markPulse');

function pageOf(pane: Element): Element | null {
  for (const c of Array.from(pane.children)) if (!isChrome(c)) return c;
  return null;
}

export function usePageArrival(pageKey: string | null, order: number): void {
  const last = useRef<{ key: string | null; order: number }>({ key: pageKey, order });

  useLayoutEffect(() => {
    const prev = last.current;
    last.current = { key: pageKey, order };
    if (prev.key === pageKey || !pageKey || prefersLessMotion()) return undefined;
    const pane = document.querySelector('[data-ws-pane]');
    if (!pane) return undefined;
    const dy = order > prev.order ? 16 : order < prev.order ? -16 : 10;
    const rise = (el: Element) => play(el, [
      { opacity: 0, transform: `translate3d(0, ${dy}px, 0)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ], { duration: 260, easing: EASE_OUT });

    const now = pageOf(pane);
    if (now) { rise(now); return undefined; }
    // Still loading: rise with the content when it replaces the loader.
    const mo = new MutationObserver(() => {
      const el = pageOf(pane);
      if (el) { mo.disconnect(); rise(el); }
    });
    mo.observe(pane, { childList: true });
    const t = window.setTimeout(() => mo.disconnect(), 1500);
    return () => { mo.disconnect(); window.clearTimeout(t); };
  }, [pageKey]); // eslint-disable-line react-hooks/exhaustive-deps
}
