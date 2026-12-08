import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { EASE_OUT, play, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// INTO THE ARCHIVE (Step 124; proposal O of Step 123, without its seal).
// ---------------------------------------------------------------------
// When a report is published (never for a draft, and only once the server
// has answered), its cover, the preview the upload page showed, lifts
// from its place and travels along an arc into the Report Archive in the
// menu (the page's own entry, on a computer or on a phone), which answers
// with a small bump: the reader sees where the report now lives. About a
// second; the form is ready for the next report underneath. If the
// archive's entry is not on screen, the cover simply fades where it is.
// Transform and opacity only, and nothing moves for a device that asks
// for less motion.
// =====================================================================

/** The Report Archive's entry on screen: the menu's on a computer, the chip on a phone. */
function archiveEntry(): HTMLElement | null {
  const found = Array.from(document.querySelectorAll<HTMLElement>('[data-glide="reports-archive"], [data-glide-tab="reports-archive"]'));
  return found.find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  }) ?? null;
}

export function IntoTheArchive({ cover, from, onDone }: { cover: string; from: DOMRect; onDone: () => void }) {
  const sheet = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (prefersLessMotion()) { done.current(); return undefined; }
    const timers: number[] = [];
    const el = sheet.current;
    if (!el) { done.current(); return undefined; }
    // Picked up: the cover rises a little from the page.
    play(el, [
      { transform: 'translate3d(0, 0, 0) scale(1)' },
      { transform: 'translate3d(0, -6px, 0) scale(1.025)' },
    ], { duration: 220, easing: EASE_OUT, fill: 'forwards' });
    // Then it goes where it now lives.
    timers.push(window.setTimeout(() => {
      const target = archiveEntry();
      if (!target) {
        play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: EASE_OUT, fill: 'forwards' });
        timers.push(window.setTimeout(() => done.current(), 440));
        return;
      }
      const t = target.getBoundingClientRect();
      const k = Math.max(0.08, Math.min(0.4, (t.height * 1.6) / from.height));
      const dx = t.left + Math.min(t.width, 120) / 2 - (from.left + from.width / 2);
      const dy = t.top + t.height / 2 - (from.top + from.height / 2);
      const lift = -Math.min(160, Math.abs(dx) * 0.35 + 60);
      play(el, [
        { transform: 'translate3d(0, -6px, 0) scale(1.025) rotate(0deg)', opacity: 1 },
        { transform: `translate3d(${dx * 0.45}px, ${dy * 0.45 + lift}px, 0) scale(${(1 + k) / 2}) rotate(-7deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${k}) rotate(-2deg)`, opacity: 0.2 },
      ], { duration: 820, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'forwards' });
      timers.push(window.setTimeout(() => {
        play(target, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.4 }, { transform: 'scale(1)' }],
          { duration: 360, easing: 'ease-out' });
        done.current();
      }, 800));
    }, 240));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [from]);

  return createPortal(
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[80]" data-into-archive data-motion>
      <div
        ref={sheet}
        className="absolute overflow-hidden rounded-sm bg-white shadow-[0_24px_50px_-20px_hsl(var(--overlay)/0.55)]"
        style={{ left: from.left, top: from.top, width: from.width, height: from.height, transformOrigin: '50% 50%' }}
        data-motion
      >
        <img src={cover} alt="" className="block h-full w-full object-cover" />
      </div>
      <span className="sr-only">Published. It is in the Report Archive.</span>
    </div>,
    document.body,
  );
}

export default IntoTheArchive;
