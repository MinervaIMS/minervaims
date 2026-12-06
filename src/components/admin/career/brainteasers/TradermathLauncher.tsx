import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import mark from '@/assets/tradermath-mark.webp';
import { listMemberBenefits, type MemberBenefit } from '@/lib/partnerships-api';
import { workspacePath } from '@/lib/workspace-nav';
import { TRADERMATH_LINES, TRADERMATH_NAME, TRADERMATH_TIMING as T, isTradermath } from '@/lib/tradermath';

// =====================================================================
// THE TRADERMATH BUTTON (Step 120), on Career > Brainteasers alone.
// ---------------------------------------------------------------------
// A round button with Tradermath's mark, above the help button, in a
// Tradermath-coloured glow so it reads as a partner's (lib/tradermath.ts).
// Once each time Brainteasers is opened (Step 121), at the reader's first
// pause, it rolls out a line, "Need more training? Discounted Tradermath is
// here.", and rolls it back; after that only pointing at it opens the line. Pressed, it opens My Profile >
// Membership at the Tradermath code (?benefit=), where the member opens
// the pack. It is drawn only for someone who has that code.
// =====================================================================

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function TradermathLauncher() {
  const navigate = useNavigate();
  const [benefit, setBenefit] = useState<MemberBenefit | null>(null);
  const [autoOpen, setAutoOpen] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [line, setLine] = useState(0);
  const opened = useRef(0);

  useEffect(() => {
    let alive = true;
    listMemberBenefits().then((list) => {
      if (!alive) return;
      setBenefit(list.find((b) => isTradermath(b) && !!b.code) ?? null);
    });
    return () => { alive = false; };
  }, []);

  // Now and then, at a pause in the reader's scrolling.
  useEffect(() => {
    if (!benefit) return undefined;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, ms)); };
    let lastScroll = 0;
    const onScroll = () => { lastScroll = Date.now(); };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    const open = () => {
      if (opened.current >= T.perPage || document.visibilityState !== 'visible') return;
      const still = Date.now() - lastScroll;
      if (still < 900) { at(960 - still, open); return; }
      setLine(opened.current % TRADERMATH_LINES.length);
      opened.current += 1;
      setAutoOpen(true);
      at(T.openForMs, () => setAutoOpen(false));
      if (opened.current < T.perPage) at(T.everyMs, open);
    };
    at(T.firstOpenMs, open);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, [benefit]);

  if (!benefit) return null;
  const open = autoOpen || pointed;
  const go = () => navigate(`${workspacePath('my-role', 'my-membership')}?benefit=${encodeURIComponent(benefit.id)}`);
  return (
    <button
      type="button"
      data-ro
      data-tradermath={open ? 'open' : 'closed'}
      aria-label={TRADERMATH_NAME}
      className={`trm-launch${open ? ' is-open' : ''}${reducedMotion() ? ' is-still' : ''}`}
      onMouseEnter={() => setPointed(true)}
      onMouseLeave={() => setPointed(false)}
      onFocus={() => setPointed(true)}
      onBlur={() => setPointed(false)}
      onClick={go}
    >
      <span className="trm-launch__pill" aria-hidden="true">
        <span className="trm-launch__text">{TRADERMATH_LINES[line]}</span>
      </span>
      <span className="trm-launch__disc" aria-hidden="true">
        <img src={mark} alt="" width={40} height={40} className="trm-launch__mark" />
      </span>
    </button>
  );
}

export default TradermathLauncher;
