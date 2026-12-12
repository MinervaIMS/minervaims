import { useEffect, type RefObject } from 'react';
import { prefersLessMotion } from '@/lib/motion';

// =====================================================================
// A SURFACE CATCHES THE LIGHT (Step 122; reworked in Step 124).
// ---------------------------------------------------------------------
// Under a mouse, a surface (the certificate, a ticket, the member's card)
// follows the pointer like a sheet held in the hand: it tilts a little
// towards it, and the light on it moves with the pointer.
//
// Step 122 drew that light as a white blob at the pointer, redrawn by
// moving a gradient on every frame, with a purple counter-glow and a
// tilt of up to nine degrees. On the certificate it read as a fog over
// the text and as a mechanical effect laid on top of the page (Step 124,
// the President's note). Now:
//
//   * THE LIGHT IS FELT, NOT PAINTED ON. Its layers (`.lit`, index.css)
//     are drawn once and only moved: a soft pool of light that follows
//     the pointer, a gentle shade on the side turned away from it, and on
//     a glossy card a diagonal streak that slides across as it tilts.
//     White paper takes the light as shading, so the ink is never washed
//     out. Transform and opacity only, written straight onto the layers'
//     style, measured in the surface's own units (the scaled frame is right).
//   * EASED IN TIME, NOT IN FRAMES. Each value closes on its target with
//     an exponential ease measured in milliseconds, so the motion feels
//     the same on a 60 Hz and a 120 Hz screen and never steps.
//   * A SMALLER TILT (four degrees up and down, five sideways by default)
//     and a lift of one per cent, as a sheet held in the hand moves.
//
// The surface carries the layers as children (`[data-lit="glare"]`,
// `[data-lit="shade"]`, `[data-lit="streak"]`, each optional). Only for a
// fine pointer that can hover (a computer); never on a phone or a tablet,
// and never under reduced motion. No React render while the pointer moves.
// =====================================================================

export interface TiltLightOptions {
  /** Most tilt up and down, in degrees (default 4). */
  maxX?: number;
  /** Most tilt left and right, in degrees (default 5). */
  maxY?: number;
  /** Scale while the pointer is over it (default 1.01). */
  lift?: number;
}

const TILT_MS = 140; // time constant of the tilt's ease
const LIGHT_MS = 90; // time constant of the light's ease

export function useTiltLight(ref: RefObject<HTMLElement>, enabled: boolean, options: TiltLightOptions = {}): void {
  const { maxX = 4, maxY = 5, lift = 1.01 } = options;
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || prefersLessMotion()) return undefined;
    if (typeof window.matchMedia !== 'function' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined;
    const glare = el.querySelector<HTMLElement>('[data-lit="glare"]');
    const shade = el.querySelector<HTMLElement>('[data-lit="shade"]');
    const streak = el.querySelector<HTMLElement>('[data-lit="streak"]');

    let frame = 0;
    let last = 0;
    let over = false;
    const target = { rx: 0, ry: 0, px: 0.5, py: 0.35, o: 0 };
    const now = { ...target };

    const paint = (t: number) => {
      frame = 0;
      const dt = last ? Math.min(64, Math.max(1, t - last)) : 16;
      last = t;
      const kt = 1 - Math.exp(-dt / TILT_MS);
      const kl = 1 - Math.exp(-dt / LIGHT_MS);
      let moving = false;
      const close = (k: keyof typeof now, f: number, eps: number) => {
        const d = target[k] - now[k];
        if (Math.abs(d) > eps) { now[k] += d * f; moving = true; } else now[k] = target[k];
      };
      close('rx', kt, 0.005); close('ry', kt, 0.005);
      close('px', kl, 0.0005); close('py', kl, 0.0005); close('o', kl, 0.002);

      const rest = !over && now.o === 0 && now.rx === 0 && now.ry === 0;
      el.style.transform = rest
        ? ''
        : `perspective(900px) rotateX(${now.rx.toFixed(3)}deg) rotateY(${now.ry.toFixed(3)}deg) scale(${(1 + (lift - 1) * now.o).toFixed(4)})`;
      // The light's layers, moved in the surface's own pixels.
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dx = (now.px - 0.5) * w;
      const dy = (now.py - 0.5) * h;
      if (glare) { glare.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`; glare.style.opacity = now.o.toFixed(3); }
      if (shade) { shade.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`; shade.style.opacity = now.o.toFixed(3); }
      if (streak) {
        streak.style.transform = `translate3d(${((now.px - 0.5) * w * 1.2).toFixed(1)}px, ${((now.py - 0.5) * h * 0.25).toFixed(1)}px, 0) rotate(22deg)`;
        streak.style.opacity = now.o.toFixed(3);
      }
      if (moving) frame = requestAnimationFrame(paint);
      else last = 0;
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(paint); };

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      over = true;
      target.ry = (px - 0.5) * 2 * maxY;
      target.rx = -(py - 0.5) * 2 * maxX;
      target.px = px;
      target.py = py;
      target.o = 1;
      kick();
    };
    const onLeave = () => {
      over = false;
      target.rx = 0; target.ry = 0; target.o = 0;
      kick();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (frame) cancelAnimationFrame(frame);
      el.style.transform = '';
      for (const layer of [glare, shade, streak]) if (layer) { layer.style.transform = ''; layer.style.opacity = ''; }
    };
  }, [ref, enabled, maxX, maxY, lift]);
}
