import type { CSSProperties, ReactNode } from 'react';

// =====================================================================
// THE WALLPAPER OF THE CARD PAGES (Step 120): signing in and the other
// account pages, applying, an event registration, a form and the
// Division Fit test. The picture behind the card stays still and covers
// the whole screen; only the card (and the header) move with the page.
// ---------------------------------------------------------------------
// Two ways to hold it still, chosen in index.css (Step 120 block):
//
//   EVERYWHERE    `position: fixed`, the plain way: still, under the
//                 whole screen.
//   ON AN iPHONE  (and an iPad, `html[data-ios]`, set in index.html's
//                 head script) where the browser can, a layer in the page
//                 itself, moved down by exactly as much as the page has
//                 scrolled (a scroll-driven animation, `wall-pin`). Safari
//                 26 paints its bars from anything fixed at the edges of
//                 the screen (solid, whatever the picture), and draws only
//                 the page's own content behind its glass: a fixed
//                 wallpaper gave a black band behind the clock and the
//                 tab bar. As page content, the picture shows through both,
//                 and it still never moves. It reaches a little above and
//                 below the screen (--wall-k) so the bars always have
//                 picture behind them, and fades into its own base colour
//                 at the top, the colour Safari shows behind the clock
//                 before the page has moved.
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
