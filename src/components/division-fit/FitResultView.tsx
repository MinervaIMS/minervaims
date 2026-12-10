import type { RefObject } from 'react';
import { Link } from 'react-router-dom';
import { Compass, RotateCcw } from 'lucide-react';
import { fitPlaceTitle, type FitPlace, type FitResult } from '@/lib/division-fit';

// =====================================================================
// THE RESULT, REVEALED (Step 118, lighter since Step 119). The first
// choice arrives as a card with a small burst from its badge, its
// description and the way to apply with it; a second choice, when there
// is one, follows with its description alone. Less is more: no score, no
// count of the answers that pointed there and no label of strength. Since
// Step 127 each place reads "... at Minerva", and no button carries an
// arrow (arrows are not in the Society's design language).
// =====================================================================

/** A dozen fixed directions for the burst, so it looks the same every time. */
const BURST = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 + 0.3;
  const d = 46 + (i % 3) * 14;
  return { dx: `${Math.round(Math.cos(a) * d)}px`, dy: `${Math.round(Math.sin(a) * d)}px`, r: `${(i % 2 ? 1 : -1) * (90 + i * 20)}deg`, soft: i % 2 === 1 };
});

function SecondChoice({ place }: { place: FitPlace }) {
  return (
    <div className="df-rise border-t border-separator/80 pt-6" style={{ animationDelay: '600ms' }} data-fit-second>
      <p className="font-body text-xs uppercase tracking-wider text-muted-foreground">Your second choice</p>
      <h3 className="mt-2 font-serif text-xl text-accent">{fitPlaceTitle(place.name)}</h3>
      <p className="mt-2 font-body text-sm leading-relaxed text-foreground">{place.description}</p>
      <Link to={place.href} className="mt-3 inline-flex items-center gap-1.5 font-body text-sm text-accent underline underline-offset-4">
        Read about {place.name}
      </Link>
    </div>
  );
}

interface Props {
  result: FitResult;
  headingRef: RefObject<HTMLHeadingElement>;
  onRestart: () => void;
}

export function FitResultView({ result, headingRef, onRestart }: Props) {
  if (result.noMatch || !result.first) {
    return (
      <div data-fit-result="none">
        <span className="df-pop mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-accent/[0.07] text-accent" aria-hidden="true">
          <Compass className="h-7 w-7" />
        </span>
        <h2 id="fit-heading" ref={headingRef} tabIndex={-1} className="font-serif text-[1.5rem] leading-snug text-accent outline-none sm:text-[1.75rem]">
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
          <Link to="/join" className="cta-link-invert df-cta inline-flex items-center gap-2">Read about the divisions</Link>
          <button type="button" className="inline-flex items-center gap-2 px-3 py-3 font-body text-sm text-accent underline-offset-4 hover:underline" onClick={onRestart}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Take the test again
          </button>
        </div>
      </div>
    );
  }

  const first = result.first;
  return (
    <div data-fit-result="match">
      <h2 id="fit-heading" ref={headingRef} tabIndex={-1} className="df-rise font-serif text-[1.5rem] leading-snug text-accent outline-none sm:text-[1.75rem]" style={{ animationDelay: '60ms' }}>
        Here’s where we think you’d feel at home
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
            <p className="mt-1 font-serif text-[1.375rem] leading-tight text-accent sm:text-[1.5rem]" aria-hidden="true">{fitPlaceTitle(first.name)}</p>
          </div>
        </div>
        <p className="mt-4 font-body leading-relaxed text-foreground">{first.description}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to={`/apply?fit=${first.id}`} className="cta-link-invert df-cta inline-flex items-center gap-2" data-fit-apply>
            Apply with this choice
          </Link>
          <Link to={first.href} className="py-2 font-body text-sm text-accent underline underline-offset-4 sm:px-3 sm:py-3">Read about {first.name}</Link>
        </div>
      </div>

      {result.second && (
        <div className="mt-8">
          <SecondChoice place={result.second} />
        </div>
      )}

      <p className="mt-8 font-body text-xs leading-relaxed text-muted-foreground" data-fit-guidance>
        This result is not a selection criterion: it is purely guidance for prospective applicants.
      </p>
      <button type="button" className="mt-3 inline-flex items-center gap-2 py-2 font-body text-sm text-accent underline-offset-4 hover:underline" onClick={onRestart}>
        <RotateCcw className="h-4 w-4" aria-hidden="true" /> Take the test again
      </button>
    </div>
  );
}
