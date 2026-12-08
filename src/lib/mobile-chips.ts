// =====================================================================
// A SECTION'S PAGES ON A PHONE OR A TABLET (Step 124).
// ---------------------------------------------------------------------
// Under the phone's top bar, a section's pages are a row of words that
// scrolls sideways. Step 122 drew them as bordered boxes with an accent
// box sliding to the page chosen; the President found the boxes heavy
// ("chunky rectangles"). Since Step 124 the words stand on their own and
// one marker shows the page being read, in one of two looks:
//
//   line     a fine accent line under the words of the page (the
//            default): as on a newspaper's sections;
//   capsule  a soft lavender capsule behind them, the colour of the
//            computer menu's band.
//
// Either way the marker travels like a living thing rather than a box:
// its leading edge sets off first and reaches the new page early, the
// trailing edge follows and catches up, so it stretches across the gap
// and settles. Drawn with transform only (useChipGlide), measured in the
// row's own pixels, placed without moving under reduced motion. Never on
// a computer: the computer menu keeps its own band.
// =====================================================================

export type ChipLook = 'line' | 'capsule';

/** The look shipped. 'capsule' is kept ready: one word to change. */
export const MOBILE_CHIP_LOOK: ChipLook = 'line';

/** How long a glide takes, and when each edge moves (fractions of it). */
export const CHIP_GLIDE: Record<ChipLook, { ms: number; lead: number; lag: number }> = {
  line: { ms: 440, lead: 0.58, lag: 0.26 },
  capsule: { ms: 460, lead: 0.64, lag: 0.2 },
};

/** The capsule's height and the radius of its round ends, in pixels. */
export const CAPSULE_H = 32;
export const CAPSULE_R = 16;

/** Where the marker lies: its left edge and its width, in the row's pixels. */
export interface ChipSpan { x: number; w: number }

const easeOut = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);

/**
 * The marker at time `t` (0 to 1) of a glide from `a` to `b`: the edge on
 * the side it travels towards leads (it arrives at `lead`), the other
 * follows (it sets off at `lag`). At 0 it is `a`, at 1 it is `b`, and its
 * width never falls below the smaller of the two.
 */
export function chipSpanAt(a: ChipSpan, b: ChipSpan, t: number, look: ChipLook = MOBILE_CHIP_LOOK): ChipSpan {
  const { lead, lag } = CHIP_GLIDE[look];
  if (t <= 0) return { ...a };
  if (t >= 1) return { ...b };
  const fLead = easeOut(t / lead);
  const fLag = easeOut((t - lag) / (1 - lag));
  const toRight = b.x + b.w / 2 >= a.x + a.w / 2;
  const aL = a.x; const aR = a.x + a.w; const bL = b.x; const bR = b.x + b.w;
  const L = aL + (bL - aL) * (toRight ? fLag : fLead);
  const R = aR + (bR - aR) * (toRight ? fLead : fLag);
  const w = Math.max(Math.min(a.w, b.w), R - L);
  return { x: toRight ? R - w : L, w };
}
