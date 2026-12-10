// =====================================================================
// A column that orders the register when its name is pressed (Step 127).
// ---------------------------------------------------------------------
// The name is a button: pressed once it orders the rows by that column,
// pressed again it turns the order round. A small mark beside the name
// says how the rows stand: an up or down triangle on the column that
// orders them, a double arrow on the others. The header cell says the
// same to a screen reader through `aria-sort`, which `sortState` gives.
// Used with `ColumnFilter` in the same header row, so a register can be
// filtered and ordered from its first row.
// =====================================================================

import { nextSort, type SortDirection, type SortState } from './sort';

export function SortHeader<K extends string>({ label, column, sort, onSort, first = 'asc', align = 'left' }: {
  label: string;
  column: K;
  sort: SortState<K>;
  onSort: (next: SortState<K>) => void;
  /** The direction a first press orders by (counts read best largest first). */
  first?: SortDirection;
  align?: 'left' | 'right';
}) {
  const on = sort.key === column;
  const mark = on ? (sort.dir === 'asc' ? '▲' : '▼') : '↕';
  return (
    <button
      type="button"
      data-ro
      data-sort-column={column}
      onClick={() => onSort(nextSort(sort, column, first))}
      className={`inline-flex items-center gap-1 underline-offset-4 hover:underline ${on ? 'text-accent' : ''} ${align === 'right' ? 'flex-row-reverse' : ''}`}
      title={`Order by ${label.toLowerCase()}`}
    >
      {label}
      <span aria-hidden="true" className="text-[10px]">{mark}</span>
    </button>
  );
}

export default SortHeader;
