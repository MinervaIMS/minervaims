import { useEffect, useRef } from 'react';
import seal from '@/assets/full-logo-color-mark.svg';
import { EASE_OUT, play, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// THE COMMITMENT IS SEALED (Step 122, My Profile > Commitment).
// ---------------------------------------------------------------------
// Once the server has recorded a member's commitment (never before, and
// never for a "cannot commit"), the panel turns into the signed page for
// about three seconds, unhurried on purpose: the name the member typed is
// written out on the line, left to right, behind a moving nib; the
// Society's seal alone is pressed beside it, the page giving a little
// under the press (no ring around it: the President asked for the logo
// alone, as the signature); then one line says it is sealed, and the page
// carries on to the confirmed card it shows today. The answer is already
// recorded and the receipt already on its way: this is the moment, not
// the wait.
//
// Transform, opacity and clip only. Under reduced motion it does not play
// at all: the page goes straight to the confirmed card.
// =====================================================================

/** The whole moment, slower since Step 122 so that it reads as a ceremony. */
export const SEAL_MS = 3300;

export function CommitmentSeal({ name, semester, onFinish }: { name: string; semester: string; onFinish: () => void }) {
  const page = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLSpanElement>(null);
  const nib = useRef<HTMLSpanElement>(null);
  const stamp = useRef<HTMLImageElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const done = useRef(onFinish);
  done.current = onFinish;

  useEffect(() => {
    if (prefersLessMotion()) { done.current(); return undefined; }
    const write = 1150;
    // How far the nib travels: the width of the written name, in the line's own units.
    const run = Math.max(40, Math.min(ink.current!.scrollWidth, ink.current!.parentElement!.offsetWidth));
    // The name is written.
    play(ink.current!, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }],
      { duration: write, delay: 260, easing: 'cubic-bezier(0.55, 0.1, 0.35, 1)', fill: 'both' });
    play(nib.current!, [
      { transform: 'translate3d(0, 0, 0)', opacity: 0 },
      { opacity: 1, offset: 0.08 },
      { transform: `translate3d(${run}px, 0, 0)`, opacity: 1, offset: 0.92 },
      { transform: `translate3d(${run}px, 0, 0)`, opacity: 0 },
    ], { duration: write, delay: 260, easing: 'cubic-bezier(0.55, 0.1, 0.35, 1)', fill: 'both' });
    // The seal is pressed, alone.
    const pressAt = 260 + write + 180;
    play(stamp.current!, [
      { transform: 'translate3d(0, -14px, 0) scale(2.1) rotate(-14deg)', opacity: 0 },
      { transform: 'translate3d(0, 0, 0) scale(0.9) rotate(0deg)', opacity: 1, offset: 0.62 },
      { transform: 'translate3d(0, 0, 0) scale(1.03) rotate(0deg)', opacity: 1, offset: 0.82 },
      { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)', opacity: 1 },
    ], { duration: 760, delay: pressAt, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'both' });
    play(page.current!, [
      { transform: 'translate3d(0, 0, 0)' },
      { transform: 'translate3d(0, 2px, 0) scale(0.996)', offset: 0.35 },
      { transform: 'translate3d(0, 0, 0)' },
    ], { duration: 340, delay: pressAt + 440 });
    play(line.current!, [{ opacity: 0, transform: 'translate3d(0, 6px, 0)' }, { opacity: 1, transform: 'none' }],
      { duration: 480, delay: pressAt + 820, easing: EASE_OUT, fill: 'both' });
    const t = window.setTimeout(() => done.current(), SEAL_MS);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/95" role="status" aria-live="polite" data-commitment-seal>
      <div ref={page} className="flex w-full max-w-lg flex-col items-center px-6 text-center">
        <div className="flex w-full items-end justify-center gap-6">
          <div className="relative min-w-0 flex-1 pb-2">
            <span className="block border-b border-accent/40 pb-1">
              <span ref={ink} className="inline-block max-w-full truncate font-serif text-3xl italic text-accent sm:text-[2.1rem]" style={{ clipPath: 'inset(0 100% 0 0)' }}>{name}</span>
            </span>
            <span ref={nib} className="absolute bottom-3 left-0 h-2.5 w-2.5 rounded-full bg-accent shadow-[0_0_0_4px_hsl(var(--accent)/0.15)]" aria-hidden="true" />
            <span className="mt-1 block text-left font-body text-[11px] uppercase tracking-wider text-muted-foreground">Signed for {semester}</span>
          </div>
          <span className="relative h-20 w-20 shrink-0 sm:h-24 sm:w-24">
            <img ref={stamp} src={seal} alt="" className="relative h-full w-full" style={{ opacity: 0 }} />
          </span>
        </div>
        <p ref={line} className="mt-6 font-body text-sm text-foreground" style={{ opacity: 0 }}>
          Sealed. Your commitment for {semester} is recorded.
        </p>
      </div>
    </div>
  );
}

export default CommitmentSeal;
