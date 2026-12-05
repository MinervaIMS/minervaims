// =====================================================================
// THE TREASURY REGISTER'S SEARCH, FILTERS AND ORDER (Step 119).
// ---------------------------------------------------------------------
// Operations > Treasury reads its entries through this file: what the
// search finds, what each filter offers (only values the register holds,
// so no option ever selects nothing) and the order of the rows. No
// network and no browser access here, so the tests run it as it is.
// =====================================================================

export interface TreasuryRegisterEntry {
  id: string;
  amount: number | string;
  flow: 'in' | 'out';
  description: string;
  source: string | null;
  execution_date: string;
  academic_semester: string | null;
  is_auto: boolean;
  created_at: string;
  receipt_path?: string | null;
  receipt_name?: string | null;
}

export interface TreasuryFilters {
  flow: string[];
  source: string[];
  semester: string[];
  kind: string[];
  receipt: string[];
}

export type TreasurySort = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

export const TREASURY_SORTS: { value: TreasurySort; label: string }[] = [
  { value: 'date-desc', label: 'Newest first' },
  { value: 'date-asc', label: 'Oldest first' },
  { value: 'amount-desc', label: 'Largest amount first' },
  { value: 'amount-asc', label: 'Smallest amount first' },
];

const NO_SOURCE = '(none)';
const sourceOf = (e: TreasuryRegisterEntry) => (e.source ?? '').trim() || NO_SOURCE;
const semesterOfEntry = (e: TreasuryRegisterEntry) => (e.academic_semester ?? '').trim() || NO_SOURCE;

/** The options each filter offers, from the entries themselves. */
export function treasuryFilterOptions(entries: TreasuryRegisterEntry[]) {
  const sources = [...new Set(entries.map(sourceOf))].sort((a, b) => a.localeCompare(b));
  // Semesters newest first, as the register reads.
  const semesterDate = new Map<string, string>();
  for (const e of entries) {
    const k = semesterOfEntry(e);
    const d = semesterDate.get(k);
    if (!d || e.execution_date > d) semesterDate.set(k, e.execution_date);
  }
  const semesters = [...semesterDate.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([k]) => k);
  return {
    flow: [{ value: 'in', label: 'Inflow' }, { value: 'out', label: 'Outflow' }],
    source: sources.map((s) => ({ value: s, label: s === NO_SOURCE ? 'No source' : s })),
    semester: semesters.map((s) => ({ value: s, label: s === NO_SOURCE ? 'No semester' : s })),
    kind: [{ value: 'manual', label: 'Manual' }, { value: 'auto', label: 'Automatic' }],
    receipt: [{ value: 'with', label: 'With receipt' }, { value: 'without', label: 'Without receipt' }],
  };
}

/** Whether an entry answers the search: description, source, semester, date, amount or receipt name. */
export function treasuryMatches(e: TreasuryRegisterEntry, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const amount = Number(e.amount);
  const hay = [
    e.description, e.source ?? '', e.academic_semester ?? '', e.execution_date,
    amount.toFixed(2), Math.abs(amount).toFixed(2), String(Math.abs(amount)),
    e.receipt_name ?? '', e.is_auto ? 'automatic' : 'manual',
  ].join(' ').toLowerCase();
  // Every word must be found, in any order.
  return q.split(/\s+/).every((w) => hay.includes(w.replace(/^€/, '').replace(',', '.')));
}

/** The rows the search and the filters leave, in the order chosen. */
export function treasuryRows<T extends TreasuryRegisterEntry>(entries: T[], search: string, f: TreasuryFilters, sort: TreasurySort): T[] {
  const rows = entries.filter((e) =>
    (f.flow.length === 0 || f.flow.includes(e.flow))
    && (f.source.length === 0 || f.source.includes(sourceOf(e)))
    && (f.semester.length === 0 || f.semester.includes(semesterOfEntry(e)))
    && (f.kind.length === 0 || f.kind.includes(e.is_auto ? 'auto' : 'manual'))
    && (f.receipt.length === 0 || f.receipt.includes(e.receipt_path ? 'with' : 'without'))
    && treasuryMatches(e, search));
  const byDate = (a: T, b: T) => a.execution_date.localeCompare(b.execution_date) || a.created_at.localeCompare(b.created_at);
  const byAmount = (a: T, b: T) => Number(a.amount) - Number(b.amount) || byDate(a, b);
  const sorted = [...rows];
  switch (sort) {
    case 'date-asc': sorted.sort(byDate); break;
    case 'amount-desc': sorted.sort((a, b) => byAmount(b, a)); break;
    case 'amount-asc': sorted.sort(byAmount); break;
    default: sorted.sort((a, b) => byDate(b, a));
  }
  return sorted;
}
