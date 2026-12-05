// =====================================================================
// THE EXPULSION MARK (Step 119). The member record of an expelled member
// is deleted thirty days after the expulsion (Privacy Policy, section
// 15), so the fact is kept on the person: the semester of the expulsion
// (Statute, Art. 9), recorded by the President or the Vice-President in
// the person's record (admin-rosters `set-expelled`), or by itself when
// a member is set to Expelled in People > Members. These helpers name the
// semesters it can be recorded in. No network and no browser access here.
// =====================================================================

const KEY = /^(\d{4})-(fall|spring)$/;

/** "2025-fall" as "Fall 2025"; anything else as it is. */
export function semesterLabelOf(key: string | null | undefined): string {
  const m = KEY.exec(String(key ?? ''));
  if (!m) return '';
  return `${m[2] === 'fall' ? 'Fall' : 'Spring'} ${m[1]}`;
}

/**
 * The semesters an expulsion can be recorded in: those the person's
 * career shows, newest first, then the current semester when it is not
 * among them. The newest is offered first, as the usual answer.
 */
export function expulsionSemesters(career: { semester: string }[], current: string): string[] {
  const keys = new Set<string>();
  for (const c of career) if (KEY.test(c.semester)) keys.add(c.semester);
  if (KEY.test(current)) keys.add(current);
  const ord = (k: string) => { const m = KEY.exec(k)!; return Number(m[1]) * 2 + (m[2] === 'fall' ? 1 : 0); };
  return [...keys].filter((k) => ord(k) <= ord(current)).sort((a, b) => ord(b) - ord(a));
}
