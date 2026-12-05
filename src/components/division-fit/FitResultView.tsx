import type { RefObject } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Compass, RotateCcw } from 'lucide-react';
import { explainEvidence, type FitEvidence, type FitPlace, type FitResult } from '@/lib/division-fit';

// =====================================================================
// THE RESULT, REVEALED (Step 118). The first choice arrives as a card
// with a small burst from its badge, then what pointed to it: the
// everyday situations as dots (filled for each answer that pointed
// there), the topic and the class as ticks. These are the same three
// facts the sentence under them gives in words; there is no score.
// =====================================================================

/** A dozen fixed directions for the burst, so it looks the same every time. */
const BURST = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 + 0.3;
  const d = 46 + (i % 3) * 14;
  return { dx: `${Math.round(Math.cos(a) * d)}px`, dy: `${Math.round(Math.sin(a) * d)}px`, r: `${(i % 2 ? 1 : -1) * (90 + i * 20)}deg`, soft: i % 2 === 1 };
});

function Signals({ evidence, situations }: { evidence: FitEvidence | null; situations: number }) {
  if (!evidence) return null;
  const n = Math.max(0, Math.min(situations, evidence.everyday));
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 font-body text-sm text-muted-foreground" data-fit-signals>
      <li className="flex items-center gap-2">
        <span className="flex gap-1" aria-hidden="true">
          {Array.from({ length: situations }, (_, i) => (
            <span key={i} style={{ animationDelay: `${450 + i * 90}ms` }} className={`df-pop block h-2 w-2 rounded-full ${i < n ? 'bg-accent' : 'border border-separator'}`} />
          ))}
        </span>
        <span>{n} of {situations} situations</span>
      </li>
      <li className={`flex items-center gap-1.5 ${evidence.topic ? 'text-foreground' : ''}`}>
        {evidence.topic ? <Check className="h-4 w-4 text-accent" aria-hidden="true" /> : <span aria-hidden="true" className="inline-block h-px w-3 bg-separator" />}
        <span>Your topic{evidence.topic ? '' : <span className="sr-only"> pointed elsewhere</span>}</span>
      </li>
      <li className={`flex items-center gap-1.5 ${evidence.classes ? 'text-foreground' : ''}`}>
        {evidence.classes ? <Check className="h-4 w-4 text-accent" aria-hidden="true" /> : <span aria-hidden="true" className="inline-block h-px w-3 bg-separator" />}
        <span>Your class{evidence.classes ? '' : <span className="sr-only"> pointed elsewhere</span>}</span>
      </li>
    </ul>
  );
}

function SecondChoice({ place, strength, evidence, situations }: { place: FitPlace; strength: FitResult['secondStrength']; evidence: FitEvidence | null; situations: number }) {
  return (
    <div className="df-rise border-t border-separator/80 pt-6" style={{ animationDelay: '600ms' }} data-fit-second data-situations={situations}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-body text-xs uppercase tracking-wider text-muted-foreground">Your second choice</p>
        {strength && <span className="rounded-full bg-accent/[0.07] px-2.5 py-0.5 font-body text-xs text-accent">{strength}</span>}
      </div>
      <h3 className="mt-2 font-serif text-xl text-accent">{place.name}</h3>
      <p className="mt-2 font-body text-sm leading-relaxed text-foreground">{place.description}</p>
      <p className="mt-2 font-body text-sm text-muted-foreground">
        {strength === 'Supported' ? 'Your answers support it too.' : 'The evidence for it is lighter.'} {explainEvidence(evidence)}
      </p>
      <Link to={place.href} className="mt-3 inline-flex items-center gap-1.5 font-body text-sm text-accent underline underline-offset-4">
        Read about {place.name}
      </Link>
    </div>
  );
}

interface Props {
  result: FitResult;
  situations: number;
  headingRef: RefObject<HTMLHeadingElement>;
  onRestart: () => void;
}

export function FitResultView({ result, situations, headingRef, onRestart }: Props) {
  if (result.noMatch || !result.first) {
    return (
      <div data-fit-result="none">
        <span className="df-pop mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-accent/[0.07] text-accent" aria-hidden="true">
          <Compass className="h-7 w-7" />
        </span>
        <h2 id="fit-heading" ref={headingRef} tabIndex={-1} className="font-serif text-2xl text-accent outline-none sm:text-[1.75rem]">
          No single match, and that’s perfectly fine
        </h2>
        <p className="mt-4 font-body text-base leading-relaxed text-muted-foreground">
          Thank you for your answers. They point in several directions, so we can’t suggest one division with
          confidence. Often that simply means more than one kind of work appeals to you.
        </p>
        <p className="mt-4 font-body text-foreground">
          Have a look at what each division and fund does on the Join page, or come and meet us at one of our events,
          then choose the division you’d most like to join. We’d love to meet you.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link to="/join" className="cta-link-invert inline-flex items-center gap-2">Read about the divisions <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          <button type="button" className="inline-flex items-center gap-2 px-3 py-3 font-body text-sm text-accent underline-offset-4 hover:underline" onClick={onRestart}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Take the test again
          </button>
        </div>
      </div>
    );
  }

  const first = result.first;
  const why = explainEvidence(result.firstEvidence);
  return (
    <div data-fit-result="match">
      <p className="df-rise font-body text-xs uppercase tracking-[0.18em] text-muted-foreground">Your match</p>
      <h2 id="fit-heading" ref={headingRef} tabIndex={-1} className="df-rise mt-2 font-serif text-2xl text-accent outline-none sm:text-[1.75rem]" style={{ animationDelay: '60ms' }}>
        Thank you. Here’s where we think you’d feel at home
      </h2>

      <div className="df-rise relative mt-6 bg-accent/[0.045] p-5 sm:p-7" style={{ animationDelay: '120ms' }} data-fit-first>
        <div className="flex items-center gap-4">
          <span className="relative flex h-11 w-11 flex-none items-center justify-center rounded-full bg-accent text-accent-foreground">
            <span className="df-burst" aria-hidden="true">
              {BURST.map((b, i) => (
                <i key={i} className={b.soft ? 'bg-accent-soft' : 'bg-accent'} style={{ ['--dx' as string]: b.dx, ['--dy' as string]: b.dy, ['--r' as string]: b.r, animationDelay: '380ms' }} />
              ))}
            </span>
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" className="df-draw" style={{ ['--len' as string]: '22', animationDelay: '260ms' }} />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="font-body text-xs uppercase tracking-wider text-accent">Your first choice</p>
            <p className="mt-1 font-serif text-heading leading-tight text-accent" aria-hidden="true">{first.name}</p>
          </div>
        </div>
        <p className="mt-4 font-body leading-relaxed text-foreground">{first.description}</p>
        <div className="mt-5">
          <p className="mb-2.5 font-body text-xs uppercase tracking-wider text-muted-foreground">What led us here</p>
          <Signals evidence={result.firstEvidence} situations={situations} />
          {why && <p className="mt-2.5 font-body text-sm text-muted-foreground">{why}</p>}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to={`/apply?fit=${first.id}`} className="cta-link-invert inline-flex items-center gap-2" data-fit-apply>
            Apply with this choice <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link to={first.href} className="py-2 font-body text-sm text-accent underline underline-offset-4 sm:px-3 sm:py-3">Read about {first.name}</Link>
        </div>
      </div>

      <div className="mt-8 space-y-5">
        {result.second && (
          <SecondChoice place={result.second} strength={result.secondStrength} evidence={result.secondEvidence} situations={situations} />
        )}
        {result.secondOmitted && (
          <p className="df-rise font-body text-sm text-muted-foreground" style={{ animationDelay: '700ms' }}>
            Your answers do not support a reliable second suggestion, so only your first choice is shown.
          </p>
        )}
      </div>

      <p className="mt-8 font-body text-xs leading-relaxed text-muted-foreground">
        This is a friendly suggestion, not a selection. On the application form your first choice is filled in for
        you, and you can change it to any division. We’d love to meet you.
      </p>
      <button type="button" className="mt-3 inline-flex items-center gap-2 py-2 font-body text-sm text-accent underline-offset-4 hover:underline" onClick={onRestart}>
        <RotateCcw className="h-4 w-4" aria-hidden="true" /> Take the test again
      </button>
    </div>
  );
}
