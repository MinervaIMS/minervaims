// =====================================================================
// EVERY ROW OF A LIST THAT CAN OUTGROW ONE ANSWER (Step 129).
// ---------------------------------------------------------------------
// The data API answers at most 1,000 rows to one request and says nothing
// when it stops there: a register, a list of accounts or a count built
// from more rows than that comes back short, and looks complete. This
// asks for the list a thousand rows at a time until a shorter page says
// it is all there.
//
// The query must have a stable order that ends on a unique column (add
// `.order('id')` last), or a row can be skipped or repeated between two
// pages. One file in two places, src/lib/read-all.ts for the pages and
// supabase/functions/_shared/read-all.ts for the functions, kept
// identical (scripts/step129.test.mjs).
// =====================================================================

/** The most rows the data API returns to one request. */
export const API_ROW_CAP = 1000;

type PageResult<T> = { data: T[] | null; error: unknown };

/** Reads `page(from, to)` until every row has arrived. */
export async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  size: number = API_ROW_CAP,
): Promise<{ data: T[]; error: unknown }> {
  const rows: T[] = [];
  // A backstop, never a budget: no list here comes near it.
  for (let from = 0; from < 500 * size; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) return { data: rows, error };
    const got = data ?? [];
    rows.push(...got);
    if (got.length < size) break;
  }
  return { data: rows, error: null };
}
