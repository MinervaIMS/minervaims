import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';

// =====================================================================
// THE DIVISION FIT TEST'S OWN BACKGROUND (Step 118): pure black, with the
// Society's purple only in its details. Two deep purple glows drift slowly
// at the edges, a faint purple horizon breathes at the foot, and a few
// fine points, some in the accent's soft tint, rise very slowly.
//
// Following the industry's guidance for decorative motion: slow, low in
// contrast, drawn once and moved only with transform (no repaint, no
// blur computed per frame), still under reduced motion, and with a way to
// pause it (WCAG 2.2.2: motion that starts by itself and lasts more than
// five seconds beside content). The choice to pause holds while the
// website stays open in the tab.
// =====================================================================

// The choice to pause, kept in memory for as long as the website is open in
// the tab (nothing is written to the browser's storage, so the Cookie
// Policy's list is unchanged).
let pausedThisVisit = false;

export function useFitMotion() {
  const [paused, setPaused] = useState(() => pausedThisVisit);
  const toggle = () => setPaused((p) => { pausedThisVisit = !p; return !p; });
  return { paused, toggle };
}

export function MotionToggle({ paused, onToggle, className = '' }: { paused: boolean; onToggle: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={paused}
      aria-label={paused ? 'Play the background animation' : 'Pause the background animation'}
      title={paused ? 'Play the background' : 'Pause the background'}
      data-fit-motion={paused ? 'paused' : 'playing'}
      className={`fit-motion-toggle inline-flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${className}`}
    >
      {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

export function FitBackdrop({ paused }: { paused: boolean }) {
  // Black under the stage too, for the overscroll.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.backgroundColor;
    root.style.backgroundColor = '#000000';
    return () => { root.style.backgroundColor = before; };
  }, []);

  return (
    <div className="fitbg" data-paused={paused ? '' : undefined} aria-hidden="true">
      <span className="fitbg__glow fitbg__glow--a" />
      <span className="fitbg__glow fitbg__glow--b" />
      <span className="fitbg__stars fitbg__stars--far" />
      <span className="fitbg__stars fitbg__stars--near" />
      <span className="fitbg__horizon" />
    </div>
  );
}
