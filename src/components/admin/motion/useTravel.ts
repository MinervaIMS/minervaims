import { useRef } from 'react';
import { direction } from '@/lib/motion';

// =====================================================================
// THE CALENDAR SLIDES THE WAY YOU TRAVEL (Step 121).
// ---------------------------------------------------------------------
// Next month comes in from the right, the month before from the left;
// on a phone the chosen day's list does the same, a later day from the
// right. The reader keeps their bearings in time. The value is an ISO
// date (2026-12-01), so text order is time order.
//
// Returns the class for the box that is keyed by the value (a new key
// draws a new box, which plays the class once). The Step 121 block of
// src/index.css holds the two slides and turns them off under reduced
// motion.
// =====================================================================

export function useTravel(value: string | null | undefined): string {
  const prev = useRef(value);
  const dir = useRef<-1 | 0 | 1>(0);
  if (prev.current !== value) {
    dir.current = direction(prev.current, value);
    prev.current = value;
  }
  return dir.current === 1 ? 'ws-slide-next' : dir.current === -1 ? 'ws-slide-prev' : '';
}
