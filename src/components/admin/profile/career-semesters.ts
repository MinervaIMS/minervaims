import { semesterOrdinal, type CareerEntry, type CareerHistory } from '@/lib/profile-api';

// =====================================================================
// A member's semesters, from the Time Machine (Step 97B; its own file
// since Step 124, so the semester's story on My Profile > Membership and
// the page itself read it without importing each other).
// =====================================================================

export interface SemesterGroup {
  semester: string;
  label: string;
  roles: CareerEntry[];
  current: boolean;
  status?: string;
}

/** Every semester with its roles, newest first, current one included. */
export function careerSemesters(history: CareerHistory | null): SemesterGroup[] {
  if (!history) return [];
  const map = new Map<string, SemesterGroup>();
  const add = (e: CareerEntry, current: boolean) => {
    const g = map.get(e.semester) ?? { semester: e.semester, label: e.label, roles: [], current, status: e.status };
    if (!g.roles.some((r) => r.role === e.role && r.division === e.division)) g.roles.push(e);
    map.set(e.semester, g);
  };
  if (history.current) add(history.current, true);
  for (const e of history.entries) add(e, false);
  return [...map.values()].sort((a, b) => semesterOrdinal(b.semester) - semesterOrdinal(a.semester));
}

/** The roles of a semester, as one key: two semesters with the same key are the same chapter. */
export function roleKey(g: Pick<SemesterGroup, 'roles'>): string {
  return g.roles.map((r) => `${r.role}|${r.division}`).sort().join(';');
}
