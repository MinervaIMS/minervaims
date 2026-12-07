import { useEffect, useRef } from 'react';
import { drawnScale, EASE_OUT, play, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// YOUR FEE IS PAID (Step 122, My Profile > Membership).
// ---------------------------------------------------------------------
// Once for each collection, the first time a member opens Membership
// after their fee is recorded as paid (fee_paid_moment(), on the server,
// so it follows them to every device and never repeats), the fee card
// thanks them: a ring is drawn around the paid mark and closes, the mark
// is pressed in, a wave of light spreads from it across the card, and a
// handful of sparks in the Society's purple and the paid green rise from
// it and fade. All of it stays inside the card's own rounded rectangle
// (`overflow: hidden` on the card), and lasts under two seconds; the card
// reads as it always does underneath, its words final from the first
// frame. Transform and opacity only; nothing under reduced motion.
// =====================================================================

const SPARKS = 22;

export function FeePaidMoment({ card, mark }: { card: React.RefObject<HTMLElement>; mark: React.RefObject<HTMLElement> }) {
  const layer = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const wave = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const c = card.current, m = mark.current, l = layer.current;
    if (!c || !m || !l || prefersLessMotion()) return;
    // Where the paid mark sits in the card, in the card's own units.
    const k = drawnScale(c);
    const cr = c.getBoundingClientRect();
    const mr = m.getBoundingClientRect();
    const cx = (mr.left + mr.width / 2 - cr.left) / k;
    const cy = (mr.top + mr.height / 2 - cr.top) / k;
    const reach = Math.hypot(Math.max(cx, c.offsetWidth - cx), Math.max(cy, c.offsetHeight - cy));
    l.style.setProperty('--cx', `${cx}px`);
    l.style.setProperty('--cy', `${cy}px`);

    // 1. The ring is drawn around the mark and closes.
    if (ring.current) {
      const len = 2 * Math.PI * 29;
      ring.current.style.strokeDasharray = `${len}`;
      play(ring.current, [{ strokeDashoffset: len, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.8 }, { strokeDashoffset: 0, opacity: 0 }],
        { duration: 1100, easing: 'cubic-bezier(0.6, 0, 0.3, 1)', fill: 'both' });
    }
    // 2. The mark is pressed in.
    play(m, [{ transform: 'scale(1)' }, { transform: 'scale(0.82)', offset: 0.55 }, { transform: 'scale(1.12)', offset: 0.78 }, { transform: 'scale(1)' }],
      { duration: 1150, easing: 'ease-out' });
    // 3. A wave of light spreads across the card.
    if (wave.current) {
      const size = reach * 2;
      Object.assign(wave.current.style, { width: `${size}px`, height: `${size}px`, left: `${cx - reach}px`, top: `${cy - reach}px` });
      play(wave.current, [{ transform: 'scale(0.04)', opacity: 0.9 }, { transform: 'scale(1)', opacity: 0 }],
        { duration: 1300, delay: 760, easing: EASE_OUT, fill: 'both' });
    }
    // 4. Sparks rise from the mark and fade, inside the card.
    const made: HTMLElement[] = [];
    for (let i = 0; i < SPARKS; i++) {
      const s = document.createElement('span');
      s.className = `fee-spark ${i % 3 === 0 ? 'fee-spark--accent' : ''}`;
      s.style.left = `${cx}px`;
      s.style.top = `${cy}px`;
      l.appendChild(s);
      made.push(s);
      const a = (-Math.PI / 2) + (i / SPARKS - 0.5) * Math.PI * 1.7 + (Math.random() - 0.5) * 0.25;
      const d = 56 + Math.random() * 96;
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
      play(s, [
        { transform: 'translate3d(0, 0, 0) scale(0.4)', opacity: 0 },
        { transform: `translate3d(${dx * 0.55}px, ${dy * 0.55}px, 0) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate3d(${dx}px, ${dy - 14}px, 0) scale(0.6)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 300, delay: 820 + Math.random() * 120, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'both' });
    }
    const t = window.setTimeout(() => made.forEach((s) => s.remove()), 2600);
    return () => { window.clearTimeout(t); made.forEach((s) => s.remove()); };
  }, [card, mark]);

  return (
    <div ref={layer} className="fee-moment" aria-hidden="true">
      <span ref={wave} className="fee-moment__wave" />
      <svg className="fee-moment__ring" width="64" height="64" viewBox="0 0 64 64">
        <circle ref={ring} cx="32" cy="32" r="29" fill="none" strokeWidth="2.5" strokeLinecap="round" transform="rotate(-90 32 32)" />
      </svg>
    </div>
  );
}

export default FeePaidMoment;
