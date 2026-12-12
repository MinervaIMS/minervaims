import { lazy, Suspense, useEffect, useState } from 'react';
import { perfMode } from '@/lib/perf';
import { AmbientGround } from '@/components/shared/AmbientGround';
import type { BeamsProps } from './Beams';

// =====================================================================
// BeamsBackground: the beams behind the sign-in card, never in its way
// (Step 129).
// ---------------------------------------------------------------------
// The beams are a three.js scene, and three.js is the heaviest code on
// the site (about 214 kB compressed). Imported directly, it made every
// card page (signing in, the password pages, an event's registration, a
// form) wait for all of it before the card itself could be drawn: on a
// phone on a slow connection the card arrived seconds after the address
// was opened, and the President saw the page assemble itself in pieces.
//
// Now the card is drawn first, on the same ground it has always had:
// `AmbientGround`, the static CSS picture of the beams, painted from the
// first frame with nothing to fetch. The scene's code is fetched a beat
// later and the canvas fades in over that picture once it has drawn its
// first frame (`onReady`), exactly as ApplyBackground does for the
// applicants' particle field. Under reduced motion, and on the browsers
// `perf.ts` keeps light, the scene is never fetched at all: the static
// ground is what Beams itself would have drawn there.
// =====================================================================

const Beams = lazy(() => import('./Beams'));

/** A beat after the card's first paint, never an idle callback (a busy
 *  main thread can keep "idle" most of a second away). */
const MOUNT_DELAY_MS = 120;

export function BeamsBackground(props: Omit<BeamsProps, 'onReady'>) {
  const [show, setShow] = useState(false);
  const [reduced, setReduced] = useState(false);
  // Set by the canvas on its first drawn frame, not on mount.
  const [painted, setPainted] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      setReduced(mq.matches);
      if (mq.matches) setPainted(false);
    };
    apply();
    mq.addEventListener('change', apply);
    if (mq.matches || perfMode() === 'lite') return () => mq.removeEventListener('change', apply);
    const id = window.setTimeout(() => setShow(true), MOUNT_DELAY_MS);
    return () => {
      window.clearTimeout(id);
      mq.removeEventListener('change', apply);
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ backgroundColor: '#05030F' }} aria-hidden="true">
      <AmbientGround kind="beams" />
      {show && !reduced && (
        <Suspense fallback={null}>
          <div
            className="absolute inset-0 transition-opacity duration-700 ease-out"
            style={{ opacity: painted ? 1 : 0 }}
          >
            <Beams {...props} onReady={() => setPainted(true)} />
          </div>
        </Suspense>
      )}
    </div>
  );
}

export default BeamsBackground;
