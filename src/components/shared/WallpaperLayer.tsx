import type { CSSProperties, ReactNode } from 'react';

// =====================================================================
// THE WALLPAPER OF THE CARD PAGES (Step 120, redone in Step 121):
// signing in and the other account pages, applying, an event
// registration, a form and the Division Fit test. The picture behind the
// card stays still and covers the whole screen; only the card (and the
// header) move with the page.
// ---------------------------------------------------------------------
// Held still the plain way, `position: fixed`, everywhere (index.css,
// the wallpaper's block). On a touch screen it is as tall as the largest
// viewport, so it never changes size when the browser's bars grow or
// shrink, and a rubber-band bounce cannot move it.
//
// iOS 26 Safari never draws a fixed layer behind its clock: it paints
// that strip, and the strip under its tab bar, one solid colour, the
// page's background. The page's background on these routes is `base`
// (RouteChrome), and on a touch screen the picture fades into `base` at
// its top and its foot, so the strips and the picture read as one
// surface.
//
// The clip box is the page's own: the layer never makes the page longer.
// =====================================================================

export function WallpaperLayer({ base, children, className = '' }: {
  /** The wallpaper's own colour, under and at the edges of the picture. */
  base: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="wall-clip" aria-hidden="true" data-wallpaper>
      <div className={`wall-pin ${className}`.trim()} style={{ '--wall-base': base, backgroundColor: base } as CSSProperties}>
        {children}
      </div>
    </div>
  );
}

export default WallpaperLayer;
