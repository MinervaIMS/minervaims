import { ChevronRight, Eye, EyeOff, Flag, Loader2, Pencil, Shuffle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import type { Brainteaser, BtProgress, BtStatus } from '@/lib/brainteasers-api';
import { MathText } from './MathText';
import { NO_FIRM_LABEL } from './model';
import { NoteSection } from './NoteSection';
import { TrainerCard } from './trainer';

// =====================================================================
// One question: read it, try it, then open the solution and say how it
// went. The order is deliberate, and the one a coach would set: the
// solution is behind a button, so the first thing the eye meets is the
// question, not the answer to it.
//
// What the member records here is theirs alone: how it went (solved on
// their own, or needed the solution), a "hard" flag to come back to, and
// a note. Nobody else sees any of it.
//
// Step 120: drawn as the trainer's card (trainer.tsx): the type and the
// firms above, where you are in the list as a thin bar, the title large,
// and Back and Continue at the foot, on a computer and in a phone's sheet.
// =====================================================================

export function ProblemPanel({
  problem, progress, answer, revealing, revealError, onReveal, onStatus, onFlag, onNote,
  index, count, onPrev, onNext, onRandom, canManage, onEdit, perHour, compact = false,
}: {
  problem: Brainteaser | null;
  progress?: BtProgress;
  answer?: string;
  revealing: boolean;
  revealError?: string | null;
  onReveal: () => void;
  onStatus: (s: BtStatus | null) => void;
  onFlag: (f: boolean) => void;
  /** Saves the note of the question it was written for; resolves when it is stored. */
  onNote: (id: string, note: string) => Promise<void>;
  index: number;
  count: number;
  onPrev: () => void;
  onNext: () => void;
  onRandom: () => void;
  canManage: boolean;
  onEdit: () => void;
  perHour: number;
  /** In a phone's sheet: no card chrome of its own. */
  compact?: boolean;
}) {
  if (!problem) {
    const empty = (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 text-center font-body">
        <p className="font-serif text-2xl text-foreground">Choose a question</p>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">Pick one from the list, or let the page choose one you have not done yet.</p>
        <Button data-ro type="button" className="mt-5" onClick={onRandom} disabled={!count}><Shuffle className="h-4 w-4" />A random question</Button>
      </div>
    );
    return compact ? empty : <section className="flex w-full min-w-0 flex-col rounded-2xl border border-separator bg-background p-6 lg:h-full lg:min-h-0" data-trainer-card>{empty}</section>;
  }

  const status = progress?.status ?? null;
  const flagged = !!progress?.flagged;
  const firms = problem.firms.length ? problem.firms.join(', ') : NO_FIRM_LABEL;

  const actions = (
    <>
      <Button data-ro type="button" size="sm" variant={flagged ? 'outline' : 'ghost'} onClick={() => onFlag(!flagged)} aria-pressed={flagged}
        title={flagged ? 'Flagged as hard: press to unflag' : 'Flag as hard, to come back to it'}
        className={`h-8 px-2 ${flagged ? 'border-amber-500/60 text-amber-800' : ''}`}>
        <Flag className={`h-4 w-4 ${flagged ? 'fill-amber-500 text-amber-600' : ''}`} /><span className="hidden sm:inline">{flagged ? 'Flagged' : 'Flag as hard'}</span>
      </Button>
      {canManage && (
        <Button data-ro type="button" size="sm" variant="ghost" className="h-8 px-2" onClick={onEdit} aria-label="Edit this question"><Pencil className="h-4 w-4" /></Button>
      )}
    </>
  );

  const body = (
    <div className="space-y-6 font-body">
      {problem.hidden && (
        <p className="inline-flex items-center gap-1.5 border border-separator bg-muted px-2 py-1 text-xs text-muted-foreground"><EyeOff className="h-3.5 w-3.5" />Hidden from members</p>
      )}
      <section aria-label="The question">
        <MathText text={problem.question} />
      </section>

      <section aria-labelledby="bt-solution" className="border-t border-separator pt-5">
        <h3 id="bt-solution" className="mb-3 flex items-center gap-2 font-body text-xs font-semibold uppercase tracking-wider text-accent">Solution <HelpDot page="career-brainteasers" topic="solutions" /></h3>
        {answer ? (
          <div className="bt-protect bt-print-hide rounded-xl border-l-4 border-accent bg-muted/40 px-4 py-3" onCopy={(e) => e.preventDefault()}>
            <MathText text={answer} />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-separator px-4 py-5 text-center">
            <p className="text-sm text-muted-foreground">Give it a real try first: work it out on paper, then compare.</p>
            <Button data-ro type="button" variant="outline" className="mt-3" onClick={onReveal} disabled={revealing}>
              {revealing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}Show the solution
            </Button>
            {revealError && <p role="alert" className="mt-3 text-sm text-destructive">{revealError}</p>}
            <p className="mt-3 text-xs text-muted-foreground">Solutions open one at a time, up to {perHour} new ones an hour. One you have opened stays open.</p>
          </div>
        )}
      </section>

      <section aria-labelledby="bt-how" className="border-t border-separator pt-5">
        <h3 id="bt-how" className="mb-3 font-body text-xs font-semibold uppercase tracking-wider text-accent">How did it go?</h3>
        <div role="group" aria-labelledby="bt-how" className="flex flex-wrap gap-2">
          <Button data-ro type="button" size="sm" variant={status === 'solved' ? 'solid' : 'outline'} aria-pressed={status === 'solved'}
            onClick={() => onStatus(status === 'solved' ? null : 'solved')}>Solved on my own</Button>
          <Button data-ro type="button" size="sm" variant={status === 'needed_help' ? 'solid' : 'outline'} aria-pressed={status === 'needed_help'}
            onClick={() => onStatus(status === 'needed_help' ? null : 'needed_help')}>Needed the solution</Button>
          {status && <button type="button" data-ro onClick={() => onStatus(null)} className="text-sm text-muted-foreground underline-offset-4 hover:text-accent hover:underline">Clear</button>}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {status === 'needed_help' ? 'It stays in "Needed the solution", so you can try it again later.' : 'Be honest with yourself: the ones you needed help with are the ones worth a second go.'}
        </p>
        {/* On to the next one as soon as this one is recorded (Step 113). */}
        {status && index >= 0 && index < count - 1 && (
          <Button data-ro type="button" className="mt-3" onClick={onNext} data-next-question>
            Next question<ChevronRight className="h-4 w-4" />
          </Button>
        )}
      </section>

      <NoteSection pid={problem.id} initial={progress?.note} onNote={onNote} />
    </div>
  );

  return (
    <TrainerCard
      eyebrow={problem.field}
      meta={firms}
      index={index}
      count={count}
      title={compact ? undefined : problem.title}
      actions={actions}
      onBack={onPrev}
      onContinue={onNext}
      compact={compact}
    >
      {body}
    </TrainerCard>
  );
}

export default ProblemPanel;
