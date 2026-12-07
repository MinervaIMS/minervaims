import { useEffect, type RefObject } from 'react';
import { prefersLessMotion } from '@/lib/motion';

// =====================================================================
// THE CERTIFICATE CATCHES THE LIGHT (Step 122).
// ---------------------------------------------------------------------
// Under a mouse, the card follows the pointer like a sheet held in the
// hand: it tilts a few degrees towards it (never more than 9), and a soft
// glare travels over the paper with the pointer, as light does on a
// printed certificate. Smoothed frame by frame (each frame closes a fifth
// of the distance), so the card glides rather than jitters, and it settles
// flat again when the pointer leaves. Written straight onto the element's
// style and two custom properties (--glare-x, --glare-y, --glare-o), so no
// React render happens while the pointer moves.
//
// Only for a fine pointer that can hover (a computer); never on a phone or
// a tablet, and never under reduced motion. Transform and opacity only.
// =====================================================================

const MAX_X = 7; // degrees, tilting up and down
const MAX_Y = 9; // degrees, tilting left and right

export function useTiltLight(ref: RefObject<HTMLElement>, enabled: boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || prefersLessMotion()) return undefined;
    if (typeof window.matchMedia !== 'function' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined;

    let frame = 0;
    let over = false;
    const target = { rx: 0, ry: 0, gx: 50, gy: 30, go: 0 };
    const now = { rx: 0, ry: 0, gx: 50, gy: 30, go: 0 };

    const paint = () => {
      frame = 0;
      let moving = false;
      for (const k of Object.keys(now) as (keyof typeof now)[]) {
        const d = target[k] - now[k];
        if (Math.abs(d) > 0.01) { now[k] += d * 0.2; moving = true; } else now[k] = target[k];
      }
      const flat = !over && Math.abs(now.rx) < 0.02 && Math.abs(now.ry) < 0.02;
      el.style.transform = flat ? '' : `perspective(760px) rotateX(${now.rx.toFixed(3)}deg) rotateY(${now.ry.toFixed(3)}deg) translateZ(0)`;
      el.style.setProperty('--glare-x', `${now.gx.toFixed(2)}%`);
      el.style.setProperty('--glare-y', `${now.gy.toFixed(2)}%`);
      el.style.setProperty('--glare-o', now.go.toFixed(3));
      if (moving) frame = requestAnimationFrame(paint);
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(paint); };

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      over = true;
      target.ry = (px - 0.5) * 2 * MAX_Y;
      target.rx = -(py - 0.5) * 2 * MAX_X;
      target.gx = px * 100;
      target.gy = py * 100;
      target.go = 1;
      kick();
    };
    const onLeave = () => {
      over = false;
      target.rx = 0; target.ry = 0; target.go = 0;
      kick();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (frame) cancelAnimationFrame(frame);
      el.style.transform = '';
    };
  }, [ref, enabled]);
}
