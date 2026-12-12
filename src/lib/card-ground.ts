// =====================================================================
// THE GROUND BEHIND THE WHITE CARDS: ONE LOOK A VISIT (Step 132).
// ---------------------------------------------------------------------
// Signing in, the password pages, an event's registration and a form sit
// on a dark ground with light on it. That light has two looks:
//
//   beams    the original: soft shafts of light that move (a three.js
//            scene, fetched after the card is on screen);
//   stripes  the still picture: diagonal lines of the same light, drawn
//            in CSS, with nothing to fetch.
//
// Step 129 drew the stripes first and faded the beams in over them, so a
// reader saw one background and then another, and the President saw a
// page that could not make up its mind. A visit now gets ONE look:
//
//   * where the beams can run, the card waits on the page's own dark
//     colour and the beams fade in on it: light arriving on an empty
//     ground, never a second picture over a first;
//   * where they cannot (reduced motion, the browsers lib/perf.ts keeps
//     light, no WebGL to be had) the stripes are there from the first
//     frame and the beams' code is never fetched;
//   * if the beams fail on the way, or take too long, the stripes take
//     their place, once, and the beams are not shown after them.
//
// `CARD_GROUND_LOOK` chooses the look. 'beams' is shipped. 'stripes'
// gives every reader the still picture and fetches no three.js at all:
// it is kept ready as the alternative the President asked to keep.
// =====================================================================

export type CardGroundLook = 'beams' | 'stripes';

export const CARD_GROUND_LOOK: CardGroundLook = 'beams';

/** What this browser can do, asked on the first render. */
export interface GroundAbility {
  /** The reader has not asked for reduced motion. */
  motion: boolean;
  /** A WebGL context can be created. */
  webgl: boolean;
  /** One of the browsers lib/perf.ts keeps light. */
  light: boolean;
  /** The scene was tried and failed, or did not draw in time. */
  failed: boolean;
}

/**
 * What is drawn behind a card: the moving scene or the still picture,
 * never both and never neither.
 */
export function cardGround(look: CardGroundLook, can: GroundAbility): { scene: boolean; stripes: boolean } {
  const scene = look === 'beams' && can.motion && can.webgl && !can.light && !can.failed;
  return { scene, stripes: !scene };
}

/** How long the scene may take to draw its first frame, from the moment
 *  it is asked for, before the still picture stands in for good. */
export const SCENE_WAIT_MS = 6000;

// =====================================================================
// IS THERE A WEBGL CONTEXT TO BE HAD AT ALL?
// ---------------------------------------------------------------------
// Asked once, cheaply, before the scene's code is even fetched. When the
// answer is no (a browser with WebGL disabled, a machine that has run
// out of contexts, a remote session without hardware acceleration) a
// canvas mounts perfectly happily and then draws NOTHING, with no error
// anybody sees.
//
// The probe context is released immediately, because contexts are a
// limited resource and holding one to prove a point would be its own way
// of causing the fault.
// =====================================================================
let webglAnswer: boolean | null = null;

export function webglAvailable(): boolean {
  if (webglAnswer !== null) return webglAnswer;
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = (probe.getContext('webgl2') || probe.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl) {
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    }
    webglAnswer = !!gl;
  } catch {
    webglAnswer = false;
  }
  return webglAnswer;
}

/** Has the reader asked for reduced motion? */
export function reducedMotion(): boolean {
  return typeof globalThis.matchMedia === 'function'
    && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
