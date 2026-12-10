import { useEffect, useState } from 'react';
import { prefersLessMotion } from '@/lib/motion';

// =====================================================================
// FIGURES THAT TAKE TURNS (Step 127): the welcome's three tiles on My
// Profile > Membership show the member's figures a few at a time, one
// tile moving on every few seconds (`heroTiles` in
// src/lib/membership-hero.ts decides which). The turn only counts here;
// the tile's change is drawn by the Step 127 block of src/index.css
// (`.mh-turn`, opacity and transform only). Nothing turns under reduced
// motion, while the page is hidden, or when there is nothing to swap.
// =====================================================================

export function useTakingTurns(count: number, slots = 3, everyMs = 5200): number {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (count <= slots || prefersLessMotion()) return undefined;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setTurn((t) => t + 1);
    }, everyMs);
    return () => window.clearInterval(id);
  }, [count, slots, everyMs]);
  return turn;
}

export default useTakingTurns;
