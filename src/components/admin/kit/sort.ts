// The order of a register, chosen from its header row (Step 127): see SortHeader.tsx.

export type SortDirection = 'asc' | 'desc';
export interface SortState<K extends string> { key: K; dir: SortDirection }

/** The `aria-sort` of a header cell, for the column `key`. */
export function sortState<K extends string>(sort: SortState<K>, key: K): 'ascending' | 'descending' | 'none' {
  if (sort.key !== key) return 'none';
  return sort.dir === 'asc' ? 'ascending' : 'descending';
}

/** The next order after pressing `key`: that column first in its natural direction, then the other way. */
export function nextSort<K extends string>(sort: SortState<K>, key: K, first: SortDirection = 'asc'): SortState<K> {
  if (sort.key !== key) return { key, dir: first };
  return { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' };
}
