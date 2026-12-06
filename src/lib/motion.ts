// =====================================================================
// THE WORKSPACE'S SMALL MOTIONS (Step 121).
// ---------------------------------------------------------------------
// Four motions that say where something came from or where it went: the
// page marker glides to the page you chose (MinervaWorkspace's section
// menu), the search grows out of its box (WorkspaceSearch), a register's
// rows glide to their new places (People > Alumni, useFlipList), and the
// Calendar slides the way you travel (WorkspaceCalendar). Each one:
//   * moves with transform and opacity only, so nothing reflows;
//   * lasts 180 to 320 ms, and never delays what the reader asked for;
//   * is off for anybody whose device asks for less motion;
//   * measures in the element's own units, so it is right inside the
//     workspace's 90% frame (src/lib/workspace-scale.ts) as outside it.
// No browser access when this module loads.
// =====================================================================

/** The workspace's one easing: quick out, soft landing. */
export const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/** Does the device ask for less motion? Answered at the moment of asking. */
export function prefersLessMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * How much smaller an element is drawn than it is laid out: 0.9 inside
 * the workspace's zoomed frame where the browser measures zoom the
 * standard way, 1 elsewhere. A distance measured on the screen is divided
 * by it before it becomes a transform of that element.
 */
export function drawnScale(el: HTMLElement): number {
  const w = el.offsetWidth;
  if (!w) return 1;
  const k = el.getBoundingClientRect().width / w;
  return Number.isFinite(k) && k > 0.2 ? k : 1;
}

/** Animate, unless the device asks for less motion or the browser cannot. */
export function play(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions): Animation | null {
  if (prefersLessMotion() || typeof (el as HTMLElement).animate !== 'function') return null;
  return (el as HTMLElement).animate(frames, { easing: EASE_OUT, fill: 'none', ...options });
}

/**
 * A container transform: `panel`, already in its final place, is drawn
 * first over `from` (the rectangle of what was pressed) and grows into
 * itself. Both rectangles are read from the screen; the difference is
 * turned into the panel's own units.
 */
export function growFrom(panel: HTMLElement, from: DOMRect | null, duration = 260): Animation | null {
  if (!from || !from.width || !from.height) {
    return play(panel, [{ opacity: 0, transform: 'translateY(-6px) scale(0.98)' }, { opacity: 1, transform: 'none' }], { duration: 180 });
  }
  const to = panel.getBoundingClientRect();
  if (!to.width || !to.height) return null;
  const k = drawnScale(panel);
  const dx = (from.left + from.width / 2 - (to.left + to.width / 2)) / k;
  const dy = (from.top + from.height / 2 - (to.top + to.height / 2)) / k;
  const sx = Math.max(0.05, from.width / to.width);
  const sy = Math.max(0.05, from.height / to.height);
  return play(panel, [
    { opacity: 0.4, transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, transformOrigin: '50% 50%' },
    { opacity: 1, transform: 'none', transformOrigin: '50% 50%' },
  ], { duration });
}

/** Which way a value moved: 1 forward, -1 back, 0 not at all. */
export function direction(prev: string | null | undefined, next: string | null | undefined): -1 | 0 | 1 {
  if (!prev || !next || prev === next) return 0;
  return next > prev ? 1 : -1;
}
