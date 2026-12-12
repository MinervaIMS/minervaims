import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronLeft, Clock, Compass, Loader2, RotateCcw } from 'lucide-react';
import { Seo } from '@/components/shared/Seo';
import { useHideSiteFooter } from '@/components/layout/ChromeContext';
import fullLogoAsset from '@/assets/mims-full-logo-color.png.asset.json';
import { sizedAsset } from '@/lib/asset-image';
import { friendlyError } from '@/lib/errors';
import { FitShell } from '@/components/division-fit/FitShell';
import { markFitTaken } from '@/lib/division-fit-launcher';
import { FitProgress } from '@/components/division-fit/FitProgress';
import { FitOptions } from '@/components/division-fit/FitOptions';
import { FitResultView } from '@/components/division-fit/FitResultView';
import {
  FIT_HEADINGS, FIT_INTRO_TITLE, FIT_RESULT_TITLE, FIT_YEARS, createFitReplies, fitProgress,
  type FitAnswers, type FitAt, type FitQuestion, type FitResult, type FitStep, type FitYear,
} from '@/lib/division-fit';

// =====================================================================
// THE DIVISION FIT TEST (Step 97), DRAWN AS AN APP (Step 118).
// ---------------------------------------------------------------------
// An orientation quiz, not a selection test: it suggests which research
// division or fund may suit how a student likes to think and work. The
// engine runs on the Society's server (see lib/division-fit.ts), so the
// page shows one question at a time and never holds the scoring.
//
// THE LAYOUT IS THE FORMS' (Step 118): the site's header over the test's
// own animated background (FitBackdrop: pure black, purple details), no
// footer, and one white card (FitShell) opening on the full Minerva logo,
// as a form or an event registration. From one screen to the next the card morphs in place (a
// view transition where the browser has them, a short rise where not). Inside the card the test behaves like
// an app's onboarding: one progress bar across all the questions, one
// question per screen, Continue under the thumb on a phone, a warm word
// on each screen, small rewards (an answer's tick, a bar that fills, one
// question fewer when the engine needs no fourth situation) and a result
// that arrives as a moment of its own. It speaks to the reader as a
// welcome guest: thanks for each answer, and an invitation at the end.
//
// THE FLOW: introduction, year, the everyday situations, the topic and
// the class, the result. The reader is never shown the engine's two
// parts: one count of questions is all they need. There is no Skip,
// Continue stays disabled until an answer is chosen, and the options of a
// question are fixed when it appears: choosing one changes only the
// selection. Since Step 127 a Back button (beside Continue, drawn like
// Start again) returns to the screen before with its answer still chosen:
// the screens already seen are kept in memory for the sitting, so going
// back asks nothing of the server, and the engine stays where it is. The reply to a chosen
// answer is asked for at once, so Continue moves on without a wait, and
// shown only when Continue is pressed. Nothing is stored, so a refresh
// starts the test again.
// =====================================================================

type Phase =
  | { kind: 'intro' }
  | { kind: 'year' }
  | { kind: 'question'; question: FitQuestion }
  | { kind: 'matching'; from: FitQuestion }
  | { kind: 'result'; result: FitResult };

/** A screen already answered, kept for Back (Step 127): where it was and what was chosen. */
type Seen = { phase: Phase; year: FitYear | null; answers: FitAnswers; topic: string | undefined; chosen: string };

/** How long the matching moment lasts at least, so it reads as a moment. */
const MATCHING_MS = 1400;
/** How long a choice rests before its reply is asked for. */
const PREFETCH_MS = 180;

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const pause = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

type TransitionDoc = Document & { startViewTransition?: (update: () => void) => unknown };
/** Whether the browser morphs the card between screens; otherwise each screen rises in. */
const canMorph = () => typeof document !== 'undefined' && typeof (document as TransitionDoc).startViewTransition === 'function';
/** A change of screen, morphed where the browser can and motion is welcome. */
function morph(update: () => void) {
  const doc = document as TransitionDoc;
  if (!canMorph() || reducedMotion()) { update(); return; }
  try { doc.startViewTransition!(() => { flushSync(update); }); } catch { update(); }
}

export default function DivisionFit() {
  useHideSiteFooter();
  const morphs = useMemo(() => canMorph(), []);

  // Opening the test stops the lion's invitations for this visit.
  useEffect(() => { markFitTaken(); }, []);

  const [phase, setPhase] = useState<Phase>({ kind: 'intro' });
  const [year, setYear] = useState<FitYear | null>(null);
  const [answers, setAnswers] = useState<FitAnswers>({});
  const [topic, setTopic] = useState<string | undefined>();
  const [selected, setSelected] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const replies = useMemo(() => createFitReplies(), []);
  const busyRef = useRef(false);
  // Each sitting has a number: Start again begins a new one, and a reply
  // that arrives for an older sitting is dropped rather than shown.
  const sitting = useRef(0);
  // The screens answered in this sitting, newest last (Back, Step 127).
  const seen = useRef<Seen[]>([]);

  // A new screen starts at its top, and moves the focus to its heading, so
  // a keyboard or screen reader user starts from the question rather than
  // from the old button.
  useEffect(() => {
    if (phase.kind === 'intro') return;
    if (window.scrollY > 0) window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [phase]);

  const restart = useCallback(() => {
    sitting.current += 1;
    busyRef.current = false; setBusy(false);
    replies.clear();
    seen.current = [];
    morph(() => {
      setPhase({ kind: 'intro' }); setYear(null); setAnswers({}); setTopic(undefined);
      setSelected(''); setError(null);
    });
  }, [replies]);

  /** What the server is asked for when the chosen answer is confirmed. */
  const request = useCallback((choice: string): [FitYear, FitAnswers, string | undefined, string | undefined] | null => {
    if (!choice) return null;
    if (phase.kind === 'year') return [choice as FitYear, {}, undefined, undefined];
    if (phase.kind !== 'question' || !year) return null;
    const q = phase.question;
    if (q.key === 'topic') return [year, answers, choice, undefined];
    if (q.key === 'classes') return [year, answers, topic, choice];
    return [year, { ...answers, [q.key]: choice }, undefined, undefined];
  }, [phase, year, answers, topic]);

  // Ask for the reply to a choice as soon as it settles, so Continue is
  // instant. The same answers always give the same reply; an error here is
  // ignored, and Continue asks again.
  useEffect(() => {
    const args = request(selected);
    if (!args) return;
    const t = window.setTimeout(() => { replies.get(...args).catch(() => undefined); }, PREFETCH_MS);
    return () => window.clearTimeout(t);
  }, [selected, request, replies]);

  const advance = useCallback(async () => {
    if (busyRef.current) return;
    const args = request(selected);
    if (!args) return;
    const from = phase.kind === 'question' ? phase.question : null;
    const final = from?.key === 'classes';
    busyRef.current = true; setBusy(true); setError(null);
    const mine = sitting.current;
    const started = performance.now();
    if (final && from) morph(() => setPhase({ kind: 'matching', from }));
    try {
      const step: FitStep = await replies.get(...args);
      if (final && !reducedMotion()) {
        const left = MATCHING_MS - (performance.now() - started);
        if (left > 0) await pause(left);
      }
      if (mine !== sitting.current) return;
      // The answer counts only once its reply has arrived.
      const [y, a, t] = args;
      seen.current.push({ phase, year, answers, topic, chosen: selected });
      morph(() => {
        if (phase.kind === 'year') setYear(y);
        else if (from?.key === 'topic') setTopic(t);
        else if (from && from.part === 1) setAnswers(a);
        setSelected('');
        if (step.step === 'result') setPhase({ kind: 'result', result: step });
        else setPhase({ kind: 'question', question: step });
      });
    } catch (e) {
      if (mine !== sitting.current) return;
      setError(friendlyError(e));
      if (final && from) setPhase({ kind: 'question', question: from });
    } finally {
      if (mine === sitting.current) { busyRef.current = false; setBusy(false); }
    }
  }, [phase, request, selected, replies, year, answers, topic]);

  // BACK (Step 127): the screen before, as it was, with its answer chosen.
  // From the first question it returns to the introduction.
  const back = useCallback(() => {
    if (busyRef.current) return;
    const prev = seen.current.pop();
    setError(null);
    if (!prev) { morph(() => { setSelected(''); setPhase({ kind: 'intro' }); }); return; }
    morph(() => {
      setYear(prev.year); setAnswers(prev.answers); setTopic(prev.topic);
      setSelected(prev.chosen); setPhase(prev.phase);
    });
  }, []);

  const options = phase.kind === 'year'
    ? FIT_YEARS.map((y) => ({ id: y.value, text: y.label }))
    : phase.kind === 'question' ? phase.question.options : [];

  // The keys: a number chooses that answer, Enter continues.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (/^[1-9]$/.test(e.key) && options.length && !busyRef.current) {
        const o = options[Number(e.key) - 1];
        if (o) { e.preventDefault(); setSelected(o.id); }
        return;
      }
      if (e.key !== 'Enter') return;
      // A link or an ordinary button answers Enter itself.
      if (el && (el.tagName === 'A' || (el.tagName === 'BUTTON' && el.getAttribute('role') !== 'radio'))) return;
      if (phase.kind === 'intro') { e.preventDefault(); morph(() => setPhase({ kind: 'year' })); return; }
      if (selected) { e.preventDefault(); void advance(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [options, phase, selected, advance]);

  // ── Where the reader is among the questions ───────────────────────
  const situations = Object.keys(answers).length;
  const at: FitAt | null = phase.kind === 'year' ? 'year' : phase.kind === 'question' ? phase.question.key : null;
  const progress = at
    ? fitProgress(at, situations)
    : { index: 4 + situations, total: 3 + situations };

  const asking = phase.kind === 'year' || phase.kind === 'question';
  const isLastQuestion = phase.kind === 'question' && phase.question.key === 'classes';
  const screenKey = phase.kind === 'question' ? `q-${phase.question.key}` : phase.kind;

  return (
    <>
      <Seo page="/join/division-fit" />
      <FitShell>
        {phase.kind === 'intro' ? (
          <div key="intro" className={`relative px-6 pb-9 pt-10 sm:px-12 sm:pb-12 sm:pt-12${morphs ? '' : ' df-screen'}`}>
            <Intro onStart={() => morph(() => setPhase({ kind: 'year' }))} />
          </div>
        ) : (
          <>
            {/* The card's head: the test's question, the way to start again
                and the progress. On the result (Step 127) no title shows:
                the question stays the page's heading for screen readers. */}
            {phase.kind === 'result' && <h1 className="sr-only" data-fit-title>{FIT_RESULT_TITLE}</h1>}
            <div className={phase.kind === 'result' ? 'hidden' : 'px-6 pt-6 sm:px-12 sm:pt-8'}>
              <div className="mb-4 flex items-center gap-2">
                {phase.kind !== 'result' && <h1 className="font-serif text-lg leading-tight text-accent sm:text-xl" data-fit-title>{FIT_INTRO_TITLE}</h1>}
                <div className="ml-auto flex items-center gap-1">
                  {phase.kind !== 'result' && (
                    <button
                      type="button"
                      onClick={restart}
                      data-fit-restart
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap px-1.5 font-body text-xs text-muted-foreground transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Start again
                    </button>
                  )}
                </div>
              </div>
              {phase.kind !== 'result' && <FitProgress index={progress.index} total={progress.total} />}
            </div>

            <section aria-labelledby="fit-heading" className={`px-6 pb-6 sm:px-12 sm:pb-8 ${phase.kind === 'result' ? 'pt-8 sm:pt-11' : 'pt-8 sm:pt-10'}`}>
              <div key={screenKey} className={morphs ? '' : 'df-screen'} data-fit-screen={screenKey}>
                {asking && (
                  <fieldset disabled={busy} className="min-w-0">
                    {/* A warm word first; the situation's theme is never shown (Step 119). */}
                    <div className="mb-3" data-fit-cheer>
                      {at && <p className="font-body text-sm text-accent">{cheer(at, progress.total)}</p>}
                    </div>
                    <h2 id="fit-heading" ref={headingRef} tabIndex={-1} className="font-serif text-[1.5rem] leading-snug text-accent outline-none text-balance sm:text-[1.75rem] sm:leading-tight">
                      {phase.kind === 'year'
                        ? FIT_HEADINGS.year
                        : phase.question.title ?? FIT_HEADINGS[phase.question.key as 'topic' | 'classes']}
                    </h2>
                    <div className="mt-6">
                      <FitOptions options={options} value={selected} onChange={setSelected} labelledBy="fit-heading" disabled={busy} />
                    </div>
                  </fieldset>
                )}

                {phase.kind === 'matching' && <Matching headingRef={headingRef} />}
                {phase.kind === 'result' && (
                  <FitResultView result={phase.result} headingRef={headingRef} onRestart={restart} />
                )}
              </div>

              {error && (
                <div role="alert" className="mt-6 border border-destructive/40 bg-destructive/[0.04] p-4 font-body text-sm text-foreground" data-fit-error>
                  <p>{error}</p>
                  <div className="mt-3 flex flex-wrap gap-4">
                    {(asking || phase.kind === 'matching') && selected && (
                      <button type="button" className="font-body text-sm text-accent underline underline-offset-4" onClick={() => void advance()}>Try again</button>
                    )}
                    <button type="button" className="font-body text-sm text-accent underline underline-offset-4" onClick={restart}>Start the test again</button>
                  </div>
                </div>
              )}
            </section>

            {/* Continue, at the foot of the card; on a phone it stays at the
                bottom of the screen while the card is in view (sticky in
                the page's flow, never fixed). */}
            {asking && (
              <div className="df-bar sticky bottom-0 z-10 bg-background/95 px-6 pt-3 backdrop-blur-sm sm:px-12 sm:pb-8 sm:pt-4" data-fit-continue-bar>
                <div className="flex items-center gap-4">
                  {/* Back (Step 127), drawn as Start again is. */}
                  <button
                    type="button"
                    onClick={back}
                    disabled={busy}
                    data-fit-back
                    className="inline-flex h-8 flex-none items-center gap-1.5 px-1.5 font-body text-xs text-muted-foreground transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back
                  </button>
                  <button
                    type="button"
                    data-fit-continue
                    className="cta-link-invert df-cta ml-auto inline-flex flex-1 items-center justify-center gap-2 disabled:pointer-events-none disabled:opacity-40 sm:flex-none"
                    disabled={!selected || busy}
                    onClick={() => void advance()}
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {isLastQuestion ? 'See my match' : 'Continue'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </FitShell>
    </>
  );
}

// ── A warm word for each screen ──────────────────────────────────────

/** The word over each question: a thank-you, and how close the end is. */
function cheer(at: FitAt, total: number): string {
  switch (at) {
    case 'year': return 'First, a little about you.';
    case 'music': return 'Thank you. Now, picture this:';
    case 'f1': return 'Nice choice. Here’s another one:';
    case 'espresso': return 'You’re doing great.';
    case 'hike': return 'Thanks. Just one more situation:';
    case 'topic': return total < 7 ? 'Good news: one question fewer than we thought.' : 'Lovely. Now, what interests you?';
    case 'classes': return 'Last one. You’re nearly there!';
  }
}

// ── The welcome screen ───────────────────────────────────────────────

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <div data-fit-intro className="text-center">
      <div className="df-rise flex justify-center">
        <img src={sizedAsset(fullLogoAsset.url, 320)} width={320} height={320} alt="Minerva Investment Management Society" className="card-lockup" style={{ '--lockup-h': '104px' } as CSSProperties} />
      </div>
      <h1 className="df-rise mt-7 font-serif text-3xl text-accent sm:text-4xl" style={{ animationDelay: '120ms' }}>{FIT_INTRO_TITLE}</h1>
      {/* Step 127: the second sentence always starts its own line. */}
      <p className="df-rise mx-auto mt-4 max-w-[30rem] font-body text-base leading-relaxed text-muted-foreground" style={{ animationDelay: '170ms' }} data-fit-intro-line>
        <span className="block">Your talent has a place at Minerva.</span>
        <span className="block">Find the division that fits the way you think.</span>
      </p>
      <p className="df-rise mt-5 inline-flex items-center gap-1.5 font-body text-sm text-foreground" style={{ animationDelay: '220ms' }}>
        <Clock className="h-4 w-4 text-accent" aria-hidden="true" /> Less than 3 minutes
      </p>
      <div className="df-rise mt-9" style={{ animationDelay: '280ms' }}>
        <button type="button" data-fit-start className="cta-link-invert df-cta inline-flex w-full items-center justify-center gap-2 sm:w-auto" onClick={onStart}>
          Let’s begin
        </button>
      </div>
      <p className="df-rise mx-auto mt-7 max-w-[30rem] font-body text-xs leading-relaxed text-muted-foreground" style={{ animationDelay: '340ms' }}>
        This test aims to improve guidance throughout the application process. Its answers are not a selection
        criterion. Media &amp; Communication and Operations are not part of the test: <Link to="/join" className="text-accent underline underline-offset-4">read about them on the Join page</Link>.
      </p>
    </div>
  );
}

// ── The matching moment ──────────────────────────────────────────────

const MATCH_LINES = ['Reading your everyday choices', 'Weighing the topic you picked', 'Adding the class you’d enjoy'];

function Matching({ headingRef }: { headingRef: React.RefObject<HTMLHeadingElement> }) {
  return (
    <div data-fit-matching aria-busy="true">
      <span className="mb-6 flex h-14 w-14 items-center justify-center border border-accent text-accent" aria-hidden="true">
        <Compass className="h-7 w-7 motion-safe:animate-[spin_3s_linear_infinite]" />
      </span>
      <h2 id="fit-heading" ref={headingRef} tabIndex={-1} className="font-serif text-[1.5rem] leading-snug text-accent outline-none sm:text-[1.75rem]" aria-live="polite">
        Thank you. Finding your match
      </h2>
      <ul className="mt-6 grid gap-2">
        {MATCH_LINES.map((l, i) => (
          <li key={l} className="df-shine df-tick flex items-center gap-3 border border-separator px-4 py-3 font-body text-sm text-foreground" style={{ animationDelay: `${i * 350}ms` }}>
            <span className="df-pop flex h-5 w-5 items-center justify-center bg-accent text-accent-foreground" style={{ animationDelay: `${250 + i * 350}ms` }} aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" /></svg>
            </span>
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}
