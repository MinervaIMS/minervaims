import { useEffect, useRef, type ReactNode } from 'react';
import { CheckCircle2, Circle, EyeOff, Flag, LifeBuoy, Plus, Search, Shuffle, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import type { Brainteaser, BtProgress } from '@/lib/brainteasers-api';
import { SELECT_CLASS } from '../gpa/format';
import { MultiPick } from './MultiPick';
import { EMPTY_FILTERS, STATUS_OPTIONS, firmsText, isFiltered, type Facet, type Filters, type StatusFilter } from './model';

// =====================================================================
// The list of questions, and the filters that narrow it: search, type,
// firm and where the reader stands with each.
//
// STEP 113: THE FILTERS ARE A BAR ACROSS THE PAGE (ListFilters), above the
// list and the question, no longer the head of the list's own card. In the
// card they took most of its height, and on a laptop the list scrolled in
// a window two questions high. The card now holds the list alone.
//
// Career > IB Questions uses the same list (Step 101) with its own words:
// subject and subsection for type and firm, right and wrong for solved
// and needed. `vocab` carries them; without it, the list is Brainteasers'.
// =====================================================================

export interface ListVocab {
  /** The help page the list's help dot opens. */
  helpPage: string;
  typeLabel: string;
  typeAll: string;
  firmLabel: string;
  firmAll: string;
  search: string;
  emptyHint: string;
  /** The words of the "where you stand" filter. */
  status: Record<StatusFilter, string>;
  solved: string;
  needed: string;
  /** The mark of a "needed" question; Brainteasers' lifebuoy when not given. */
  neededIcon?: LucideIcon;
  notDone: string;
  flagged: string;
  randomTitle: string;
  /** The line under a question's title. */
  meta: (p: Brainteaser) => ReactNode;
  /** Two lines for a question's title rather than one. */
  twoLines?: boolean;
}

export const BRAINTEASER_VOCAB: ListVocab = {
  helpPage: 'career-brainteasers',
  typeLabel: 'Type',
  typeAll: 'All types',
  firmLabel: 'Firm',
  firmAll: 'All firms',
  search: 'Search titles and questions',
  emptyHint: 'Widen the type, firm or status, or clear the search.',
  status: Object.fromEntries(STATUS_OPTIONS.map((o) => [o.value, o.label])) as Record<StatusFilter, string>,
  solved: 'Solved on my own',
  needed: 'Needed the solution',
  notDone: 'Not done yet',
  flagged: 'Flagged as hard',
  randomTitle: 'A question from this list you have not done yet',
  // Three text nodes, as the list has always drawn it: one string would shift the letters after the dot.
  meta: (p) => <>{p.field} · {firmsText(p.firms)}</>,
};

export function StatusIcon({ pr, className = 'h-4 w-4', vocab = BRAINTEASER_VOCAB }: { pr?: BtProgress; className?: string; vocab?: ListVocab }) {
  if (pr?.status === 'solved') return <CheckCircle2 aria-label={vocab.solved} className={`${className} text-emerald-700`} />;
  if (pr?.status === 'needed_help') {
    const Needed = vocab.neededIcon ?? LifeBuoy;
    return <Needed aria-label={vocab.needed} className={`${className} text-amber-700`} />;
  }
  return <Circle aria-label={vocab.notDone} className={`${className} text-muted-foreground/50`} />;
}

/**
 * The bar above the list and the question (Step 113): search, type, firm,
 * where the reader stands, Clear all, how many match, and Random (and Add,
 * for those who correct the questions).
 */
export function ListFilters({
  filters, setFilters, types, firms, count, total, canManage, onAdd, onRandom, vocab = BRAINTEASER_VOCAB,
}: {
  filters: Filters;
  setFilters: (f: Filters) => void;
  types: Facet[];
  firms: Facet[];
  /** Questions shown, and in the whole bank. */
  count: number;
  total: number;
  canManage: boolean;
  onAdd: () => void;
  onRandom: () => void;
  vocab?: ListVocab;
}) {
  const filtered = isFiltered(filters);
  return (
    <div className="mb-4 flex flex-col gap-2 lg:shrink-0 xl:flex-row xl:items-center" role="search" aria-label="Find questions" data-question-filters>
      <label className="flex h-10 min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring xl:flex-1">
        <Search aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          data-ro value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          placeholder={vocab.search} aria-label={vocab.search}
          className="h-full w-full min-w-0 bg-transparent font-body text-base outline-none md:text-sm"
        />
        {filters.q && (
          <button type="button" data-ro onClick={() => setFilters({ ...filters, q: '' })} aria-label="Clear the search" className="text-muted-foreground hover:text-accent">
            <X className="h-4 w-4" />
          </button>
        )}
      </label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:flex xl:shrink-0 xl:items-center">
        <MultiPick label={vocab.typeLabel} all={vocab.typeAll} options={types} selected={filters.types} onChange={(v) => setFilters({ ...filters, types: v })} className="xl:w-44" />
        <MultiPick label={vocab.firmLabel} all={vocab.firmAll} options={firms} selected={filters.firms} onChange={(v) => setFilters({ ...filters, firms: v })} searchable className="xl:w-44" />
        <select
          data-ro value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as StatusFilter })}
          aria-label="Show" className={`${SELECT_CLASS} !h-10 col-span-2 sm:col-span-1 xl:w-48`}
        >
          {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{vocab.status[o.value]}</option>)}
        </select>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="font-body text-sm text-muted-foreground tabular-nums" aria-live="polite">
          {filtered ? `${count} of ${total} match` : `${total} questions`}
        </span>
        {filtered && (
          <button type="button" data-ro onClick={() => setFilters(EMPTY_FILTERS)} className="shrink-0 font-body text-sm text-accent underline-offset-4 hover:underline">
            Clear all
          </button>
        )}
        <span className="ml-auto flex items-center gap-2 xl:ml-2">
          <HelpDot page={vocab.helpPage} topic="filters" />
          <Button data-ro type="button" size="sm" variant="outline" className="h-10" onClick={onRandom} disabled={!count} title={vocab.randomTitle}>
            <Shuffle className="h-4 w-4" />Random
          </Button>
          {canManage && (
            <Button data-ro type="button" size="sm" variant="ghost" className="h-10" onClick={onAdd} aria-label="Add a question">
              <Plus className="h-4 w-4" />Add
            </Button>
          )}
        </span>
      </div>
    </div>
  );
}

/** The list itself, in its card: every question that matches, the one on screen marked. */
export function ProblemList({
  problems, total, progress, selectedId, onSelect, filters, vocab = BRAINTEASER_VOCAB,
}: {
  problems: Brainteaser[];
  total: number;
  progress: Record<string, BtProgress>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Only to say whether the list is narrowed. */
  filters: Filters;
  vocab?: ListVocab;
}) {
  const rows = useRef(new Map<string, HTMLButtonElement>());
  // The question on screen stays in view as Previous and Next move through the list.
  useEffect(() => {
    if (selectedId) rows.current.get(selectedId)?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);
  const filtered = isFiltered(filters);

  // A plain frame (Step 113: no card header taking the height of two
  // questions). Step 120: the trainer's list, every question a numbered
  // row, the number's circle telling where you stand with it, the one on
  // screen lit in the Society's colour.
  return (
    <section
      aria-label={filtered ? `Questions, ${problems.length} of ${total} match` : `Questions, ${total}`}
      className="flex w-full min-w-0 flex-col rounded-2xl border border-separator bg-background px-3 py-3 lg:h-full lg:min-h-0"
    >
      <div className="mb-2 flex items-baseline justify-between gap-3 px-1.5">
        <h2 className="font-serif text-lg text-accent">Questions</h2>
        <span className="font-body text-xs tabular-nums text-muted-foreground">{filtered ? `${problems.length} of ${total}` : total}</span>
      </div>
      <div className="min-h-0 flex-1 lg:ws-card-scroll lg:-mr-2 lg:pr-2" data-question-list>
        {problems.length === 0 ? (
          <div className="px-1 py-8 text-center font-body">
            <p className="font-serif text-lg text-foreground">No question matches</p>
            <p className="mt-1 text-sm text-muted-foreground">{vocab.emptyHint}</p>
          </div>
        ) : (
          <ul aria-label="Questions" className="space-y-1.5">
            {problems.map((p, i) => {
              const pr = progress[p.id];
              const on = p.id === selectedId;
              const ring = pr?.status === 'solved'
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : pr?.status === 'needed_help'
                  ? 'border-amber-500 bg-amber-50 text-amber-800'
                  : on ? 'border-accent text-accent' : 'border-separator text-muted-foreground';
              return (
                <li key={p.id}>
                  <button
                    ref={(el) => { if (el) rows.current.set(p.id, el); else rows.current.delete(p.id); }}
                    type="button" data-ro onClick={() => onSelect(p.id)} aria-current={on ? 'true' : undefined}
                    className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${on ? 'border-accent bg-accent/[0.05] shadow-[inset_3px_0_0_hsl(var(--accent))]' : 'border-transparent hover:border-separator hover:bg-muted/40'}`}
                  >
                    <span className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-body text-[11px] tabular-nums ${ring}`}>
                      <span className="sr-only">{pr?.status === 'solved' ? vocab.solved : pr?.status === 'needed_help' ? vocab.needed : vocab.notDone}: </span>
                      <span aria-hidden="true">{i + 1}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block ${vocab.twoLines ? 'line-clamp-2' : 'truncate'} font-body text-[15px] font-medium leading-snug ${on ? 'text-accent' : 'text-foreground'}`}>{p.title}</span>
                      <span className="block truncate font-body text-[12px] leading-snug text-muted-foreground">{vocab.meta(p)}</span>
                    </span>
                    {pr?.flagged && <Flag aria-label={vocab.flagged} className="mt-1.5 h-3.5 w-3.5 shrink-0 fill-amber-500 text-amber-600" />}
                    {p.hidden && <EyeOff aria-label="Hidden from members" className="mt-1.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export default ProblemList;
