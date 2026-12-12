import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

// =====================================================================
// THE PAGE THAT OPENED, SAID ALOUD (Step 130, WCAG 4.1.3 and 2.4.2).
// ---------------------------------------------------------------------
// The site changes page without loading a new document, so a screen
// reader hears nothing when a link is followed: the reader is left on a
// page that changed silently under them. After every change of address
// (never on the first load, which the browser announces itself) this
// reads out the new page's title, once the page has set it. Nothing is
// drawn and nothing moves: it is one off-screen line, polite, so it never
// interrupts what the reader is already hearing.
// =====================================================================

/** Long enough for the page to set its title (Seo, Helmet). */
const SETTLE_MS = 600;

export function RouteAnnouncer() {
  const { pathname } = useLocation();
  const first = useRef(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    // Emptied first, so the same title twice is still read out.
    setMessage('');
    const id = window.setTimeout(() => {
      const title = document.title.replace(/\s*\|\s*MIMS\s*$/, '').trim();
      setMessage(title ? `${title}, page opened` : 'Page opened');
    }, SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [pathname]);

  return (
    <div className="sr-only" aria-live="polite" aria-atomic="true" data-route-announcer>
      {message}
    </div>
  );
}

export default RouteAnnouncer;
