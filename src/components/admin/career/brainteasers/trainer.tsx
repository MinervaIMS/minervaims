import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { pct } from './model';

// =====================================================================
// THE TRAINER'S PIECES (Step 120), for Career > Brainteasers and IB
// Questions. The President asked for the layout of a study trainer he
// found clear: the page's progress in one meter at the top, the views as
// round tabs, the question in one large card with where you are in the
// list as a thin bar over it and Back and Continue under it, and the
// list beside it as numbered rows. Same data, same rules, same words as
// before: only the way the page is laid out and read changes.
// =====================================================================

/** The views of the page (Questions, Practice, My progress) as round tabs. */
export function TrainerTabs<T extends string>({ value, onChange, options, label }: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap items-center gap-2" data-trainer-tabs>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            data-ro
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-10 items-center rounded-full px-4 font-body text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
              on ? 'bg-accent text-accent-foreground shadow-sm' : 'border border-separator bg-background text-foreground hover:border-accent/50 hover:text-accent'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** One meter for the whole bank: done, of which right first, of which needed help, and flagged. */
export function ProgressStrip({ total, solved, needed, flagged, words }: {
  total: number;
  solved: number;
  needed: number;
  flagged: number;
  words: { done: string; solved: string; needed: string; flagged: string; notDone: string };
}) {
  const done = solved + needed;
  const ticks = [0, 25, 50, 75, 100];
  return (
    <section aria-label="Your progress" className="rounded-2xl border border-separator bg-muted/30 px-5 py-4 sm:px-6" data-trainer-progress>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <p className="font-body text-sm text-muted-foreground">
          <span className="mr-1.5 font-serif text-[2rem] leading-none text-foreground tabular-nums">{done}</span>
          <span className="tabular-nums">of {total}</span> {words.done.toLowerCase()}
          <span className="ml-1.5 tabular-nums">({pct(done, total)}%)</span>
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 font-body text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />{words.solved}: <span className="tabular-nums text-foreground">{solved}</span></span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />{words.needed}: <span className="tabular-nums text-foreground">{needed}</span></span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent/60" aria-hidden="true" />{words.flagged}: <span className="tabular-nums text-foreground">{flagged}</span></span>
        </p>
      </div>
      <div className="relative mt-3" aria-hidden="true">
        <span className="flex h-2.5 w-full overflow-hidden rounded-full bg-background ring-1 ring-separator">
          <span className="h-full bg-emerald-600 transition-[width] duration-500" style={{ width: `${pct(solved, total)}%` }} />
          <span className="h-full bg-amber-400 transition-[width] duration-500" style={{ width: `${pct(needed, total)}%` }} />
        </span>
        <span className="mt-1.5 flex justify-between font-body text-[10px] tabular-nums text-muted-foreground">
          {ticks.map((t) => <span key={t}>{t}%</span>)}
        </span>
      </div>
    </section>
  );
}

/**
 * The question's card: what kind of question it is and where it comes
 * from, where you are in the list (a thin bar and "Question 3 of 48"), its
 * title, the question itself, and Back and Continue at its foot.
 */
export function TrainerCard({ eyebrow, meta, index, count, title, actions, children, onBack, onContinue, scroll = true, compact = false }: {
  eyebrow: ReactNode;
  meta?: ReactNode;
  index: number;
  count: number;
  title?: ReactNode;
  /** Flag, Edit: small, at the top right. */
  actions?: ReactNode;
  children: ReactNode;
  onBack: () => void;
  onContinue: () => void;
  scroll?: boolean;
  /** In a phone's sheet: no card of its own. */
  compact?: boolean;
}) {
  const at = index >= 0 ? index + 1 : 0;
  const head = (
    <div className="shrink-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-body text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">{eyebrow}</span>
        {meta && <span className="min-w-0 truncate font-body text-xs text-muted-foreground">{meta}</span>}
        <span className="ml-auto flex items-center gap-1">
          <span className="font-body text-xs tabular-nums text-muted-foreground" aria-live="polite">
            {at ? `Question ${at} of ${count}` : `${count} questions`}
          </span>
          {actions}
        </span>
      </div>
      <span className="mt-2.5 block h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className="block h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${count ? (at / count) * 100 : 0}%` }} />
      </span>
      {title && <h2 className="mt-4 font-serif text-[1.5rem] leading-snug text-foreground sm:text-[1.75rem]">{title}</h2>}
    </div>
  );
  const foot = (
    <div className="flex shrink-0 items-center gap-2 border-t border-separator pt-4">
      <Button data-ro type="button" variant="outline" onClick={onBack} disabled={index <= 0} className="h-11 lg:h-10">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />Back
      </Button>
      <Button data-ro type="button" variant="solid" onClick={onContinue} disabled={index < 0 || index >= count - 1} className="h-11 lg:h-10" data-trainer-continue>
        Continue<ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
  if (compact) {
    return (
      <div className="flex flex-col gap-5 font-body" data-trainer-card>
        {head}
        <div className="text-[16px] leading-relaxed">{children}</div>
        {foot}
      </div>
    );
  }
  return (
    <section className="flex w-full min-w-0 flex-col gap-5 rounded-2xl border border-separator bg-background p-6 font-body shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:h-full lg:min-h-0 lg:p-7" data-trainer-card>
      {head}
      <div className={`min-w-0 flex-1 text-[16px] leading-relaxed ${scroll ? 'lg:min-h-0 lg:ws-card-scroll lg:-mr-3 lg:pr-3' : ''}`}>{children}</div>
      {foot}
    </section>
  );
}
