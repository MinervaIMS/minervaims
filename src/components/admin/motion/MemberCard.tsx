import { useEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import logoColor from '@/assets/logo-color.svg';
import { EASE_OUT, play, prefersLessMotion } from '@/lib/motion';
import { scrollerViewport, workspaceScroller } from '@/lib/workspace-scroll';
import { useTiltLight } from '@/components/admin/motion/useTiltLight';

// =====================================================================
// YOUR MEMBERSHIP CARD (Step 124; proposal I of Step 123, its light redone).
// ---------------------------------------------------------------------
// Once the server has recorded the acceptance (never before), a member's
// card is presented over the page: pearl white in a bank card's
// proportions, nothing like the purple status card, with the Society's
// mark, the new member's name and role, the semester they join and the
// name they signed with, written out letter by letter. A line of light
// crosses it, then it travels into the accepted offer, where the same
// card stays: the moment ends on the page itself, so nothing is cut off.
// About three and a half seconds.
//
// THE LIGHT (Step 124, the President's note on the reflection). On the
// page the card catches the light like a coated card held in the hand:
// a clear pool where the light falls with a soft shade round it, in the
// Society's colour, and a thin bright line with faint purple edges that
// slides across as it tilts (useTiltLight, `.lit--pearl` in index.css).
// The crossing light of the moment is the same line, once. Transform and
// opacity only; nothing moves for a device that asks for less motion
// (the card is simply there).
// =====================================================================

export interface MemberFace {
  name: string;
  role: string | null;
  since: string;
  signedAs?: string | null;
}

/** The card. Its type is set in units of its own width, so it reads the same at any size. */
export function MemberCard({ face, tilt = false, letters = false, sheen, className = '' }: {
  face: MemberFace;
  /** The light follows the pointer (on the page; not during the moment). */
  tilt?: boolean;
  /** The signature as separate letters, to be written one by one. */
  letters?: boolean;
  sheen?: RefObject<HTMLDivElement>;
  className?: string;
}) {
  const paper = useRef<HTMLDivElement>(null);
  useTiltLight(paper, tilt, { maxX: 5, maxY: 7, lift: 1.015 });
  return (
    <div ref={paper} className={`member-card relative w-full overflow-hidden rounded-[1.1rem] ${className}`} data-member-card data-motion>
      <img src={logoColor} alt="" aria-hidden className="member-card__mark" />
      <div className="relative flex h-full flex-col justify-between p-[6.5cqw]">
        <div className="flex items-start justify-between">
          <img src={logoColor} alt="" aria-hidden className="h-[11cqw] w-auto" />
          <span className="pt-[1cqw] text-[2.5cqw] uppercase tracking-[0.24em] text-accent">Member</span>
        </div>
        <div>
          <p className="font-serif text-[6.6cqw] leading-[1.05] text-accent">{face.name}</p>
          {face.role && <p className="mt-[1.4cqw] text-[3cqw] leading-snug text-muted-foreground">{face.role}</p>}
        </div>
        <div className="flex items-end justify-between gap-[4cqw]">
          <div className="shrink-0">
            <p className="text-[2.1cqw] uppercase tracking-[0.2em] text-muted-foreground">Member since</p>
            <p className="font-serif text-[3.7cqw] leading-tight text-accent">{face.since}</p>
          </div>
          {face.signedAs && (
            <p className="min-w-0 truncate border-b border-accent/30 pb-[0.5cqw] font-serif text-[4.1cqw] italic leading-tight text-accent" data-member-signature>
              {letters
                ? [...face.signedAs].map((ch, i) => <span key={i} className="member-card__letter" style={{ opacity: 0 }}>{ch}</span>)
                : face.signedAs}
            </p>
          )}
        </div>
      </div>
      <span aria-hidden className="lit lit--pearl"><span className="lit__shade" data-lit="shade" /><span className="lit__glare" data-lit="glare" /><span className="lit__streak" data-lit="streak" /></span>
      {sheen && <div ref={sheen} aria-hidden className="member-card__sheen" style={{ opacity: 0 }} data-motion />}
    </div>
  );
}

/** How long the moment lasts, from the acceptance to the card at rest. */
export const MEMBER_WELCOME_MS = 3600;

/**
 * The moment. `slot` is the place in the accepted offer where the card
 * rests; it is kept hidden by the page until `onDone`, then shown in the
 * same place and size the travelling card arrived at.
 */
export function MemberWelcome({ face, slot, onDone }: { face: MemberFace; slot: RefObject<HTMLElement>; onDone: () => void }) {
  const veil = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const sheen = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (prefersLessMotion()) { done.current(); return undefined; }
    const timers: number[] = [];
    const s = slot.current;
    // Behind the veil, the place where the card will rest comes into view.
    if (s) {
      const sc = workspaceScroller(s);
      const vp = scrollerViewport(sc);
      const r = s.getBoundingClientRect();
      if (r.top < vp.top + 12 || r.bottom > vp.bottom - 12) sc.scrollTop += (r.top + r.height / 2) - (vp.top + vp.height / 2);
    }
    play(veil.current!, [{ opacity: 0 }, { opacity: 1 }], { duration: 280, fill: 'both' });
    // Presented, like a card held out across a table.
    play(card.current!, [
      { transform: 'translate3d(0, 44px, 0) rotateX(20deg) scale(0.93)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ], { duration: 780, delay: 80, easing: EASE_OUT, fill: 'both' });
    // The signature, written letter by letter.
    const letters = Array.from(card.current!.querySelectorAll<HTMLElement>('.member-card__letter'));
    const writeAt = 880;
    const per = Math.min(55, 900 / Math.max(1, letters.length));
    letters.forEach((l, i) => play(l, [
      { opacity: 0, transform: 'translate3d(-0.08em, 0.04em, 0)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 170, delay: writeAt + i * per, easing: 'ease-out', fill: 'both' }));
    // Light crosses it.
    const sheenAt = writeAt + letters.length * per + 120;
    play(sheen.current!, [
      { transform: 'translate3d(-130%, 0, 0) skewX(-18deg)', opacity: 0 },
      { opacity: 0.95, offset: 0.3 },
      { transform: 'translate3d(260%, 0, 0) skewX(-18deg)', opacity: 0 },
    ], { duration: 950, delay: sheenAt, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' });
    // And it travels to its place in the accepted offer.
    const flyAt = Math.max(sheenAt + 900, MEMBER_WELCOME_MS - 820);
    timers.push(window.setTimeout(() => {
      const target = slot.current?.getBoundingClientRect();
      const from = card.current?.getBoundingClientRect();
      if (!target || !from || !target.width || !from.width) { done.current(); return; }
      const k = target.width / from.width;
      const dx = target.left + target.width / 2 - (from.left + from.width / 2);
      const dy = target.top + target.height / 2 - (from.top + from.height / 2);
      play(card.current!, [
        { transform: 'none' },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${k})` },
      ], { duration: 760, easing: 'cubic-bezier(0.55, 0, 0.2, 1)', fill: 'forwards' });
      play(veil.current!, [{ opacity: 1 }, { opacity: 0 }], { duration: 760, easing: 'cubic-bezier(0.55, 0, 0.2, 1)', fill: 'forwards' });
      timers.push(window.setTimeout(() => done.current(), 760));
    }, flyAt));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [slot]);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-6" role="status" aria-live="polite" data-member-welcome data-motion>
      <div ref={veil} aria-hidden className="absolute inset-0 bg-background/85" style={{ opacity: 0 }} />
      <div className="relative w-full max-w-[24rem] [perspective:1200px]">
        <div ref={card} style={{ opacity: 0, transformOrigin: '50% 50%' }} data-motion>
          <MemberCard face={face} letters sheen={sheen} />
        </div>
      </div>
      <span className="sr-only">Offer accepted. Welcome to Minerva, {face.name}.</span>
    </div>,
    document.body,
  );
}

export default MemberWelcome;
