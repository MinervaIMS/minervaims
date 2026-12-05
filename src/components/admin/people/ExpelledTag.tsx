import { semesterLabelOf } from '@/lib/expulsion';

// =====================================================================
// THE EXPULSION MARK (Step 119): a small tag beside a person's name in
// People > Time Machine, the person's record, Members and Alumni. It
// says the semester when known. The fact is kept on the person by the
// President and the Vice-President (Statute, Art. 9) and is visible only
// to those who can see that person's past semesters (Privacy Policy,
// section 8); it never reaches the public website.
// =====================================================================

export function ExpelledTag({ semester, className = '' }: { semester: string | null | undefined; className?: string }) {
  if (!semester) return null;
  const label = semesterLabelOf(semester);
  return (
    <span
      data-expelled={semester}
      title={`Expelled${label ? ` in ${label}` : ''} (Statute, Art. 9)`}
      className={`inline-flex items-center whitespace-nowrap border border-destructive/40 bg-destructive/[0.06] px-1.5 py-0.5 align-middle font-body text-[10px] uppercase tracking-wide text-destructive ${className}`}
    >
      Expelled{label ? ` · ${label}` : ''}
    </span>
  );
}
