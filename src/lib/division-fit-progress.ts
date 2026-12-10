// =====================================================================
// division-fit-progress: the Division Fit app's own logic (Step 118).
// ---------------------------------------------------------------------
// No network, no browser, no engine: only the count of questions the
// page shows and the replies it keeps for one sitting. The engine, its
// options and its scoring stay in the `division-fit` edge function.
// =====================================================================

import type { FitAnswers, FitQuestion, FitStep, FitYear } from './division-fit';

// PROGRESS ACROSS ALL THE QUESTIONS. One bar, one count: the year, three
// or four everyday situations, a topic and a class, seven at most. The
// fourth situation is asked only when the answers call for it, so the
// count is seven until the engine moves on without it, and six from then
// on: it can only ever get shorter, never longer.
export const FIT_MOST_QUESTIONS = 7;

/**
 * The question the test opens on, and keeps at the head of each question
 * (Step 120: the President's choice, in place of "Division Fit", a name a
 * visitor could misread; Step 127: the same words as the result's).
 */
export const FIT_INTRO_TITLE = 'What division in Minerva suits you best?';
/**
 * The question the result answers (Step 119). Since Step 127 the result
 * card shows no title of its own: it is the page's heading for readers of
 * the page structure alone.
 */
export const FIT_RESULT_TITLE = FIT_INTRO_TITLE;
/** A place's name on the result card (Step 127): "Investment Research at Minerva". */
export function fitPlaceTitle(name: string): string {
  return `${name} at Minerva`;
}

export type FitAt = 'year' | FitQuestion['key'];

/** The question the reader is on, and how many there are, given the situations already answered. */
export function fitProgress(at: FitAt, situationsAnswered: number): { index: number; total: number } {
  const n = Math.max(0, Math.min(4, Math.floor(situationsAnswered)));
  if (at === 'year') return { index: 1, total: FIT_MOST_QUESTIONS };
  if (at === 'topic' || at === 'classes') {
    return { index: 2 + n + (at === 'classes' ? 1 : 0), total: 3 + n };
  }
  return { index: 2 + n, total: FIT_MOST_QUESTIONS };
}

/** The key a reply is kept under: the same answers always give the same reply. */
export function fitStepKey(year: FitYear, answers: FitAnswers, topic?: string, classes?: string): string {
  return JSON.stringify([year, answers.music ?? null, answers.f1 ?? null, answers.espresso ?? null, answers.hike ?? null, topic ?? null, classes ?? null]);
}

type Ask = (year: FitYear, answers: FitAnswers, topic?: string, classes?: string) => Promise<FitStep>;

/**
 * The replies of one sitting, kept by their answers. The page asks for the
 * reply to an answer as soon as it is chosen, so Continue moves on at once;
 * the options on screen never change, since the reply is shown only when
 * Continue is pressed. A request that failed is forgotten, so pressing
 * Continue asks again. Nothing leaves the page's memory.
 */
export function createFitReplyCache(ask: Ask) {
  const kept = new Map<string, Promise<FitStep>>();
  return {
    get(year: FitYear, answers: FitAnswers, topic?: string, classes?: string): Promise<FitStep> {
      const key = fitStepKey(year, answers, topic, classes);
      let reply = kept.get(key);
      if (!reply) {
        reply = ask(year, answers, topic, classes);
        kept.set(key, reply);
        const mine = reply;
        mine.catch(() => { if (kept.get(key) === mine) kept.delete(key); });
      }
      return reply;
    },
    clear() { kept.clear(); },
    get size() { return kept.size; },
  };
}
