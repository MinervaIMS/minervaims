import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { prefersLessMotion } from '@/lib/motion';
import { CAPSULE_H, CAPSULE_R, CHIP_GLIDE, chipSpanAt, type ChipLook, type ChipSpan } from '@/lib/mobile-chips';

// =====================================================================
// THE PAGE CHOSEN, ON A PHONE OR A TABLET (Step 124; src/lib/mobile-chips.ts).
// ---------------------------------------------------------------------
// One marker in the row of a section's pages: a line under the words of
// the page being read, or a capsule behind them. It is drawn from parts
// that are only moved and stretched (transform), so its round ends never
// distort: the line is one part, the capsule a left end, a middle and a
// right end. A glide is a run of keyframes sampled from chipSpanAt, so the
// leading edge sets off first and the trailing edge follows; a tap during
// a glide sets off from where the marker is. The first placement, another
// section's pages, a resize and reduced motion place it without moving.
// The marker lives inside the row's scrolled content, so it scrolls with
// the words. No React render while it moves.
// =====================================================================

type Parts = Record<string, HTMLElement | null>;

function partsOf(marker: HTMLElement): Parts {
  const get = (k: string) => marker.querySelector<HTMLElement>(`[data-chip-part="${k}"]`);
  return { bar: get('bar'), l: get('l'), m: get('m'), r: get('r') };
}

/** Each part's transform for a span at height `y`. */
function transformsFor(look: ChipLook, s: ChipSpan, y: number): Record<string, string> {
  if (look === 'line') return { bar: `translate3d(${s.x.toFixed(2)}px, 0, 0) scaleX(${Math.max(0.001, s.w).toFixed(2)})` };
  // The middle overlaps each end by half a pixel, so no seam ever shows.
  const mid = Math.max(0.001, s.w - 2 * CAPSULE_R + 1);
  return {
    l: `translate3d(${s.x.toFixed(2)}px, ${y}px, 0)`,
    m: `translate3d(${(s.x + CAPSULE_R - 0.5).toFixed(2)}px, ${y}px, 0) scaleX(${mid.toFixed(2)})`,
    r: `translate3d(${(s.x + s.w - CAPSULE_R).toFixed(2)}px, ${y}px, 0)`,
  };
}

export function useChipGlide(
  row: RefObject<HTMLElement>,
  marker: RefObject<HTMLElement>,
  look: ChipLook,
  activeKey: string | null | undefined,
  group?: string | null,
): void {
  const last = useRef<{ span: ChipSpan; y: number; group: string | null | undefined } | null>(null);
  const glide = useRef<{ from: ChipSpan; to: ChipSpan; start: number } | null>(null);
  const running = useRef<Animation[]>([]);

  const stop = () => { running.current.forEach((a) => a.cancel()); running.current = []; };

  /** Where the marker belongs now, measured in the row's own pixels. */
  const measure = (): { span: ChipSpan; y: number } | null => {
    const r = row.current;
    if (!r || !activeKey) return null;
    const el = r.querySelector<HTMLElement>(`[data-glide-tab="${CSS.escape(activeKey)}"]`);
    if (!el) return null;
    if (look === 'line') {
      const label = el.querySelector<HTMLElement>('[data-chip-label]');
      return { span: { x: el.offsetLeft + (label ? label.offsetLeft : 0), w: label ? label.offsetWidth : el.offsetWidth }, y: 0 };
    }
    return { span: { x: el.offsetLeft, w: el.offsetWidth }, y: Math.round(el.offsetTop + (el.offsetHeight - CAPSULE_H) / 2) };
  };

  const place = (to: { span: ChipSpan; y: number } | null, animate: boolean) => {
    const m = marker.current;
    if (!m) return;
    if (!to) { stop(); glide.current = null; m.style.visibility = 'hidden'; last.current = null; return; }
    const parts = partsOf(m);
    const final = transformsFor(look, to.span, to.y);
    // Where it is now: mid-glide, or at rest.
    const now = performance.now();
    const g = glide.current;
    const ms = CHIP_GLIDE[look].ms;
    const from = g && now - g.start < ms ? chipSpanAt(g.from, g.to, (now - g.start) / ms, look) : last.current?.span ?? null;
    stop();
    for (const [k, el] of Object.entries(parts)) if (el && final[k]) el.style.transform = final[k];
    m.style.visibility = '';
    const moved = !!from && (Math.abs(from.x - to.span.x) > 0.5 || Math.abs(from.w - to.span.w) > 0.5);
    if (animate && moved && from && !prefersLessMotion()) {
      const steps = 14;
      const spans = Array.from({ length: steps + 1 }, (_, i) => chipSpanAt(from, to.span, i / steps, look));
      for (const [k, el] of Object.entries(parts)) {
        if (!el || !final[k]) continue;
        const frames = spans.map((s) => ({ transform: transformsFor(look, s, to.y)[k] }));
        running.current.push(el.animate(frames, { duration: ms, easing: 'linear' }));
      }
      glide.current = { from, to: to.span, start: now };
    } else {
      glide.current = null;
    }
    last.current = { span: to.span, y: to.y, group };
  };

  useLayoutEffect(() => {
    // Another section's pages are placed, never glided into.
    const same = !!last.current && last.current.group === group;
    place(measure(), same);
  }, [activeKey, group, look]); // eslint-disable-line react-hooks/exhaustive-deps

  // A resize (the words' font arriving, the phone turned) places it again
  // without moving, once any glide under way has ended.
  useEffect(() => {
    const r = row.current;
    if (!r || typeof ResizeObserver === 'undefined') return undefined;
    let wait = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(wait);
      const g = glide.current;
      const left = g ? CHIP_GLIDE[look].ms - (performance.now() - g.start) : 0;
      wait = window.setTimeout(() => { glide.current = null; place(measure(), false); }, Math.max(0, left) + 16);
    });
    ro.observe(r);
    return () => { window.clearTimeout(wait); ro.disconnect(); };
  }, [activeKey, group, look]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stop(), []);
}
