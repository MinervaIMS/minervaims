import { useEffect } from 'react';
import { FIT_BACKDROP_BASE, FIT_BACKDROP_LOOK, type FitBackdropLook } from '@/lib/division-fit-launcher';

// =====================================================================
// THE DIVISION FIT TEST'S OWN BACKGROUND (Step 118): pure black, with the
// Society's purple in its details. Two purple glows drift slowly at the
// edges, a purple horizon breathes at the foot, and a few fine points,
// some in the accent's soft tint, rise very slowly. Since Step 119 the
// purple is easier to see, as the President asked.
//
// Following the industry's guidance for decorative motion: slow, low in
// contrast, drawn once and moved only with transform (no repaint, no
// blur computed per frame), and still under reduced motion. Since Step
// 119 it has no pause button, as the President asked: a visitor whose
// device asks for less motion sees it still.
//
// The Abstract look is kept here for later (FIT_BACKDROP_LOOK in
// lib/division-fit-launcher.ts chooses), a little less saturated than
// first drawn: soft light drifting on deep navy, with a fine grain.
// =====================================================================

export function FitBackdrop({ look = FIT_BACKDROP_LOOK }: { look?: FitBackdropLook }) {
  // The look's own colour under the stage too, for the overscroll.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.backgroundColor;
    root.style.backgroundColor = FIT_BACKDROP_BASE[look];
    return () => { root.style.backgroundColor = before; };
  }, [look]);

  return (
    <div className="fitbg" data-look={look} aria-hidden="true">
      {look === 'abstract' ? (
        <>
          <span className="fitbg__orb fitbg__orb--a" />
          <span className="fitbg__orb fitbg__orb--b" />
          <span className="fitbg__orb fitbg__orb--c" />
          <span className="fitbg__grain" />
        </>
      ) : (
        <>
          <span className="fitbg__glow fitbg__glow--a" />
          <span className="fitbg__glow fitbg__glow--b" />
          <span className="fitbg__stars fitbg__stars--far" />
          <span className="fitbg__stars fitbg__stars--near" />
          <span className="fitbg__horizon" />
        </>
      )}
    </div>
  );
}
