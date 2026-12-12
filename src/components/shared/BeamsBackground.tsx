import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { perfMode } from '@/lib/perf';
import { CARD_GROUND_LOOK, SCENE_WAIT_MS, cardGround, reducedMotion, webglAvailable } from '@/lib/card-ground';
import { reportError } from '@/lib/error-reporter';
import { AmbientGround } from '@/components/shared/AmbientGround';
import type { BeamsProps } from './Beams';

// =====================================================================
// BeamsBackground: the light behind the white cards (Step 129), one look
// a visit (Step 132).
// ---------------------------------------------------------------------
// The beams are a three.js scene, and three.js is the heaviest code on
// the site (about 214 kB compressed). Imported directly, it made every
// card page (signing in, the password pages, an event's registration, a
// form) wait for all of it before the card itself could be drawn. So the
// card is drawn first and the scene's code is fetched a beat later
// (Step 129).
//
// WHAT THE CARD WAITS ON IS THE PAGE'S OWN DARK COLOUR, NOT A PICTURE.
// Step 129 drew the still stripes (`AmbientGround`) under the card and
// faded the beams in over them: two backgrounds, one after the other,
// which the President saw as a page changing its mind. Since Step 132 a
// visit gets one look (lib/card-ground.ts decides which, on the first
// render):
//
//   * the beams, fading in on the empty dark ground once their first
//     frame is drawn (`onReady`);
//   * or the stripes from the first frame, where the beams cannot run
//     (reduced motion, the browsers lib/perf.ts keeps light, no WebGL),
//     and then the scene's code is never fetched.
//
// AND SCENERY NEVER TAKES THE PAGE WITH IT. The scene sits inside its own
// boundary: if its code cannot be fetched (a tab older than the latest
// publication) or the renderer throws, the stripes take its place, once,
// and the card stays exactly where it is. Before Step 132 that failure
// reached the app's boundary, which replaced the sign-in page with an
// error and reloaded it under the reader.
// =====================================================================

const Beams = lazy(() => import('./Beams'));

/** A beat after the card's first paint, never an idle callback (a busy
 *  main thread can keep "idle" most of a second away). */
const MOUNT_DELAY_MS = 120;

/** Catches the scene, and only the scene. */
class SceneBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onFail();
    // A renderer that throws is worth knowing about; a file a publication
    // removed is not (lib/error-reporter.ts leaves those out).
    reportError(error, 'error');
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function BeamsBackground(props: Omit<BeamsProps, 'onReady'>) {
  // Asked on the first render, never in an effect: an effect answers one
  // frame late, and that frame would draw the other ground.
  const [motion, setMotion] = useState(() => !reducedMotion());
  const [able] = useState(() => ({
    webgl: CARD_GROUND_LOOK === 'beams' && webglAvailable(),
    light: perfMode() === 'lite',
  }));
  const [failed, setFailed] = useState(false);
  const [show, setShow] = useState(false);
  // Set by the canvas on its first drawn frame, not on mount.
  const [painted, setPainted] = useState(false);
  const paintedRef = useRef(false);

  const ground = cardGround(CARD_GROUND_LOOK, { motion, webgl: able.webgl, light: able.light, failed });
  // The stripes that are there from the first frame are simply there;
  // stripes that stand in later (the scene failed) arrive softly.
  const [stillFromTheStart] = useState(ground.stripes);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setMotion(!mq.matches);
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    if (!ground.scene) {
      setShow(false);
      setPainted(false);
      paintedRef.current = false;
      return;
    }
    const mount = window.setTimeout(() => setShow(true), MOUNT_DELAY_MS);
    // A scene that has drawn nothing by then is not coming: the still
    // picture stands in, and the scene is not shown after it.
    const wait = window.setTimeout(() => { if (!paintedRef.current) setFailed(true); }, MOUNT_DELAY_MS + SCENE_WAIT_MS);
    return () => {
      window.clearTimeout(mount);
      window.clearTimeout(wait);
    };
  }, [ground.scene]);

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ backgroundColor: '#05030F' }}
      aria-hidden="true"
      data-card-ground={ground.scene ? 'beams' : 'stripes'}
    >
      {ground.stripes && (
        <div className={stillFromTheStart ? 'absolute inset-0' : 'card-ground-late absolute inset-0'}>
          <AmbientGround kind="beams" />
        </div>
      )}
      {ground.scene && show && (
        <SceneBoundary onFail={() => setFailed(true)}>
          <Suspense fallback={null}>
            <div
              className="absolute inset-0 transition-opacity duration-1000 ease-out"
              style={{ opacity: painted ? 1 : 0 }}
            >
              <Beams {...props} onReady={() => { paintedRef.current = true; setPainted(true); }} />
            </div>
          </Suspense>
        </SceneBoundary>
      )}
    </div>
  );
}

export default BeamsBackground;
