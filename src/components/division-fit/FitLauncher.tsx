import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import lion from '@/assets/division-fit-lion.webp';
import { usePageVisibility } from '@/hooks/usePageVisibility';
import {
  FIT_LAUNCHER_LINES, FIT_LAUNCHER_NAME, FIT_LAUNCHER_TIMING as T,
  fitLauncherOpened, fitLauncherShown, fitTaken, markFitTaken, noteFitLauncherOpened,
} from '@/lib/division-fit-launcher';

// =====================================================================
// THE LION (Step 118): the Division Fit test, one tap away on every page
// of the public website. A round button in the bottom right corner, with
// the workspace help button's purple halo and shadow (no white rim), that
// now and then opens into one line ("Which division in Minerva is yours?")
// and closes again, its ends round.
//
// Following the extended floating button's guidance: one per screen, a
// label that says what it does on one line, no bounce, closed while the
// reader scrolls. Since Step 121 it opens by itself ONCE a visit (counted
// in memory: nothing is stored in the browser), on a phone as on a
// computer, never once the test has been opened; after that, pointing at
// it or reaching it with the keyboard opens it. It waits for the cookie banner to be
// answered, so the two never overlap, and it is not shown where it would
// compete with a page's one task (lib/division-fit-launcher.ts) or when
// the Join pages are hidden.
//
// STEP 120, ON A PHONE TOO. It opens at the reader's next pause (the page
// still for a moment) rather than at a fixed second, and once open it
// stays long enough to be read before a scroll closes it: on a phone,
// where people scroll almost all the time, it used to close the moment it
// opened, so the line was hardly ever seen. Under reduced motion it opens
// and closes without moving, rather than not at all. A quarter smaller on
// a phone, a tenth larger on a computer, with a shadow that ends before
// Safari's bar (index.css, the lion's block).
// =====================================================================

const CONSENT_KEY = 'mims-cookie-consent';

function useConsentAnswered(): boolean {
  const [answered, setAnswered] = useState(() => {
    try { return !!localStorage.getItem(CONSENT_KEY); } catch { return true; }
  });
  useEffect(() => {
    if (answered) return;
    const done = () => setAnswered(true);
    window.addEventListener('cookie-consent', done);
    return () => window.removeEventListener('cookie-consent', done);
  }, [answered]);
  return answered;
}

export function FitLauncher() {
  const { pathname } = useLocation();
  const { isHidden } = usePageVisibility();
  const consent = useConsentAnswered();
  const shown = fitLauncherShown(pathname) && consent && !isHidden('join');

  const [visible, setVisible] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [line, setLine] = useState(0);
  const opened = useRef(0);

  // A page at a time: appear, then open now and then, at a pause.
  useEffect(() => {
    setAutoOpen(false);
    setVisible(false);
    if (!shown) return;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, ms)); };
    opened.current = 0;
    let lastScroll = 0;
    let openedAt = 0;
    let isOpen = false;
    at(T.appearMs, () => setVisible(true));

    const mayOpen = () => !fitTaken()
      && fitLauncherOpened() < T.perVisit
      && opened.current < T.perPage
      && document.visibilityState === 'visible';
    const close = () => { isOpen = false; setAutoOpen(false); };
    const open = () => {
      if (!mayOpen()) return;
      // Wait for the page to be still: the reader's next pause.
      const still = Date.now() - lastScroll;
      if (still < T.stillMs) { at(T.stillMs - still + 60, open); return; }
      opened.current += 1;
      const visit = noteFitLauncherOpened();
      setLine((visit - 1) % FIT_LAUNCHER_LINES.length);
      isOpen = true;
      openedAt = Date.now();
      setAutoOpen(true);
      at(T.openForMs, close);
      if (opened.current < T.perPage) at(T.everyMs, open);
    };
    at(T.appearMs + T.firstOpenMs, open);

    // Closed while the reader scrolls (the page comes first), once it has
    // been open long enough to read.
    const onScroll = () => {
      lastScroll = Date.now();
      if (isOpen && lastScroll - openedAt >= T.minOpenMs) close();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('scroll', onScroll);
    };
  }, [shown, pathname]);

  if (!shown) return null;
  const open = autoOpen || pointed;
  return (
    <Link
      to="/join/division-fit"
      aria-label={FIT_LAUNCHER_NAME}
      data-fit-launcher={open ? 'open' : 'closed'}
      className={`fit-launcher${visible ? ' is-in' : ''}${open ? ' is-open' : ''}`}
      onMouseEnter={() => setPointed(true)}
      onMouseLeave={() => setPointed(false)}
      onFocus={() => setPointed(true)}
      onBlur={() => setPointed(false)}
      onClick={() => { markFitTaken(); setAutoOpen(false); setPointed(false); }}
      tabIndex={visible ? 0 : -1}
    >
      <span className="fit-launcher__shade" aria-hidden="true">
        <span className="fit-launcher__pill">
          <span className="fit-launcher__text">{FIT_LAUNCHER_LINES[line]}</span>
        </span>
      </span>
      <img src={lion} alt="" width={90} height={90} decoding="async" className={`fit-launcher__lion${visible ? ' is-lit' : ''}`} />
    </Link>
  );
}
