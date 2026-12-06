import type { ReactNode } from 'react';
import { FitBackdrop } from '@/components/division-fit/FitBackdrop';
import { WallpaperLayer } from '@/components/shared/WallpaperLayer';
import { FIT_BACKDROP_BASE, FIT_BACKDROP_LOOK } from '@/lib/division-fit-launcher';

// =====================================================================
// THE DIVISION FIT STAGE (Step 118): the forms' layout, with the test's
// own background. The site's header floats over it (a card route in
// Header.tsx), there is no footer, and one white card holds the test, as
// a form holds its questions, lit from below by the Society's purple.
//
// overflow-x-clip, not overflow-hidden, on the stage: clipping keeps the
// layout inside it without making it a scroll container, so the card's
// Continue bar can stay sticky at the bottom of the screen on a phone.
// The card carries a view-transition name, so a browser that can morphs
// it from one screen to the next (index.css, Step 118 block).
// =====================================================================

export function FitShell({ children }: { children: ReactNode }) {
  return (
    <div
      data-fit-stage
      className="relative flex min-h-screen w-full items-start justify-center overflow-x-clip px-3 pb-16 pt-[calc(84px+env(safe-area-inset-top)+theme(spacing.6))] sm:px-4 sm:pt-[calc(84px+env(safe-area-inset-top)+theme(spacing.10))]"
    >
      {/* Step 120: still and full screen, shown through Safari's bars (WallpaperLayer). */}
      <WallpaperLayer base={FIT_BACKDROP_BASE[FIT_BACKDROP_LOOK]}>
        <FitBackdrop />
      </WallpaperLayer>
      {/* z-[55]: over the navigation, under the overlay layer at z-[70], as
          the forms' card (see the layer scale at the top of index.css). */}
      <div data-fit-card className="fit-card relative z-[55] w-full max-w-[620px] bg-background">
        {children}
      </div>
    </div>
  );
}
