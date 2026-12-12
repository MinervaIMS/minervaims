import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** How long a link to a section waits for its page: 40 tries, 100 ms apart. */
const ANCHOR_TRIES = 40;
const ANCHOR_EVERY_MS = 100;

export function ScrollToTop() {
  const { pathname, hash } = useLocation();

  // Take over scroll handling from the browser so it never restores a previous
  // position (which is what makes a new page open "mid-page").
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    if (hash) {
      // Scroll to the anchored element once it is rendered. A page that is
      // still being fetched (a link from another page to a section of the
      // Track Record, Step 133) has no such element yet, so the search goes
      // on for a few seconds, and stops the moment the reader scrolls or
      // types: the page must never move under somebody who is using it.
      let timer = 0;
      let tries = 0;
      const stop = () => { window.clearTimeout(timer); tries = ANCHOR_TRIES; };
      const seek = () => {
        let id = hash.slice(1);
        try { id = decodeURIComponent(id); } catch { /* the address as written */ }
        const element = document.getElementById(id);
        if (element) { element.scrollIntoView({ behavior: 'smooth' }); return; }
        tries += 1;
        if (tries < ANCHOR_TRIES) timer = window.setTimeout(seek, ANCHOR_EVERY_MS);
      };
      timer = window.setTimeout(seek, ANCHOR_EVERY_MS);
      const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
      events.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));
      return () => { stop(); events.forEach((e) => window.removeEventListener(e, stop)); };
    }
    // Otherwise jump to the very top. We do it now and again after the next
    // paint, so a late layout shift (lazy page, images) can't leave the user
    // partway down the page.
    const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    toTop();
    const raf = requestAnimationFrame(toTop);
    return () => cancelAnimationFrame(raf);
  }, [pathname, hash]);

  return null;
}
