import { ChevronRight, Flag, Pencil, Shuffle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { IbLetter, IbProgress, IbQuestion } from '@/lib/ib-questions-api';
import { NoteSection } from '../brainteasers/NoteSection';
import { TrainerCard } from '../brainteasers/trainer';
import { sourceOf } from './ib-model';
import { QuestionBody, type Checked } from './QuestionBody';

// =====================================================================
// The question on screen in IB Questions > Questions, as Brainteasers'
// question panel is: the question and its answers, a flag to come back
// to it, a private note, Previous and Next through the list, and Edit
// for those who correct the questions. On a phone it is drawn without a
// card of its own, in the sheet that opens over the list.
//
// Step 120: drawn as the trainer's card (brainteasers/trainer.tsx), as
// Brainteasers' question is: the subject and the guide's page above, where
// you are in the list as a thin bar, and Back and Continue at the foot.
// =====================================================================

export function QuestionPanel({
  question, order, progress, checked, onCheck, onRetry, onFlag, onNote,
  index, count, onPrev, onNext, onRandom, canManage, onEdit, perHour, compact = false,
}: {
  question: IbQuestion | null;
  order: number[];
  progress?: IbProgress;
  checked?: Checked;
  onCheck: (choice: IbLetter) => Promise<void>;
  onRetry: () => void;
  onFlag: (f: boolean) => void;
  onNote: (id: string, note: string) => Promise<void>;
  index: number;
  count: number;
  onPrev: () => void;
  onNext: () => void;
  onRandom: () => void;
  canManage: boolean;
  onEdit: () => void;
  perHour: number;
  compact?: boolean;
}) {
  if (!question) {
    const empty = (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 text-center font-body">
        <p className="font-serif text-2xl text-foreground">Choose a question</p>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">Pick one from the list, or let the page choose one you have not answered yet.</p>
        <Button data-ro type="button" className="mt-5" onClick={onRandom} disabled={!count}><Shuffle className="h-4 w-4" />A random question</Button>
      </div>
    );
    return compact ? empty : <section className="flex w-full min-w-0 flex-col rounded-2xl border border-separator bg-background p-6 lg:h-full lg:min-h-0" data-trainer-card>{empty}</section>;
  }

  const flagged = !!progress?.flagged;
  const actions = (
    <>
      <Button data-ro type="button" size="sm" variant={flagged ? 'outline' : 'ghost'} onClick={() => onFlag(!flagged)} aria-pressed={flagged}
        title={flagged ? 'Flagged: press to unflag' : 'Flag it, to come back to it'}
        className={`h-8 px-2 max-lg:min-w-11 ${flagged ? 'border-amber-500/60 text-amber-800' : ''}`}>
        <Flag className={`h-4 w-4 ${flagged ? 'fill-amber-500 text-amber-600' : ''}`} /><span className="hidden sm:inline">{flagged ? 'Flagged' : 'Flag'}</span>
      </Button>
      {canManage && (
        <Button data-ro type="button" size="sm" variant="ghost" className="h-8 px-2 max-lg:min-w-11" onClick={onEdit} aria-label="Edit this question"><Pencil className="h-4 w-4" /></Button>
      )}
    </>
  );

  const body = (
    <div className="space-y-6 font-body">
      <QuestionBody question={question} order={order} progress={progress} checked={checked} onCheck={onCheck} onRetry={onRetry} perHour={perHour} />
      {/* On to the next one as soon as this one is checked (Step 113). */}
      {checked && index >= 0 && index < count - 1 && (
        <Button data-ro type="button" onClick={onNext} data-next-question>
          Next question<ChevronRight className="h-4 w-4" />
        </Button>
      )}
      <NoteSection pid={question.id} initial={progress?.note} onNote={onNote} idPrefix="ib" placeholder="The idea to remember, a formula, where you went wrong..." />
    </div>
  );

  return (
    <TrainerCard
      eyebrow={question.subject}
      meta={[question.section, sourceOf(question.bank, question.page)].filter(Boolean).join(' · ')}
      index={index}
      count={count}
      actions={actions}
      onBack={onPrev}
      onContinue={onNext}
      compact={compact}
    >
      {body}
    </TrainerCard>
  );
}

export default QuestionPanel;
