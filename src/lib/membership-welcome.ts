import { rosterDivisionLabel } from './rosters';

// =====================================================================
// THE WELCOME ON MY PROFILE, MEMBERSHIP (Step 115).
// ---------------------------------------------------------------------
// The words under "Welcome back": where the member is in their path
// through the Society, read from the same semesters the timeline draws
// (newest first, the current one marked). Pure, so the tests read it as
// the page does.
// =====================================================================

export interface WelcomeSemester {
  label: string;
  current: boolean;
  roles: { role: string; division: string }[];
}

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** "fourth", or "11th" past ten. */
export function semesterOrdinalWord(n: number): string {
  if (n >= 1 && n <= ORDINAL.length) return ORDINAL[n - 1];
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const tail = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${tail}`;
}

/** The line under the greeting: where the member is in their path. */
export function journeyLine(groups: WelcomeSemester[]): string {
  if (groups.length === 0) return 'Good to have you with us. Your path through the Society starts here.';
  const now = groups.find((g) => g.current);
  if (now) {
    const r = now.roles[0];
    const division = r ? rosterDivisionLabel(r.division) : '';
    const as = r ? `, as ${r.role}${division ? ` in ${division}` : ''}` : '';
    return `Your ${semesterOrdinalWord(groups.length)} semester with Minerva${as}.`;
  }
  const first = groups[groups.length - 1]?.label;
  const last = groups[0]?.label;
  return groups.length === 1
    ? `One semester with Minerva, ${last}.`
    : `${groups.length} semesters with Minerva, from ${first} to ${last}.`;
}
