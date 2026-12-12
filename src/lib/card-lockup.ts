// =====================================================================
// The Society's seal on the white cards (Step 129): sign in, the password
// pages, applying, and the legal pages' opening band.
// ---------------------------------------------------------------------
// It used to be `legal-hero-logo.svg`, a 630 kB file that is a picture of
// the seal (1331 by 1050 pixels) wrapped in a 2300 by 2300 square. It was
// the heaviest thing on the sign-in page and the last to arrive: on a
// phone the card was drawn first and the seal appeared up to two seconds
// later.
//
// This is the same square drawn at 416 by 416 pixels (three screen pixels
// to each point of the card's 138-point seal, two of the legal band's
// 208), 16 kB in all, and carried inside the page's own code as a data
// address (`assetsInlineLimit` in vite.config.ts names this one file):
// there is nothing left to fetch, so the seal is on the card in the very
// frame the card is first drawn. The square and its proportions
// are unchanged, so every layout that sized the old file sizes this one
// exactly as before.
// =====================================================================
import lockup from '@/assets/card-lockup.webp';

export const CARD_LOCKUP: string = lockup;

/** The picture's own width and height, in pixels. */
export const CARD_LOCKUP_SIZE = 416;
