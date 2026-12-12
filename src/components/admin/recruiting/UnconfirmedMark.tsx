/**
 * Step 128 (security review S-12): an application whose account has not
 * confirmed its email address yet. Anyone can type an address on the public
 * form, so until the account confirms it the address may not belong to the
 * applicant. The President chose to keep such applications in the list with
 * this mark rather than hide them; nothing else about the candidate changes.
 */
export const UNCONFIRMED_TITLE =
  'This applicant has not confirmed their email address yet, so the address may not be theirs.';

/** `explained`: the sentence is already written beside it, so it is not repeated to a screen reader. */
export function UnconfirmedMark({ className = 'text-xs', explained = false }: { className?: string; explained?: boolean }) {
  return (
    <span
      data-unconfirmed-mark
      title={UNCONFIRMED_TITLE}
      className={`inline-block px-1.5 py-0.5 uppercase tracking-wide border border-separator text-muted-foreground ${className}`}
    >
      Not confirmed{!explained && <span className="sr-only">: {UNCONFIRMED_TITLE}</span>}
    </span>
  );
}

export default UnconfirmedMark;
