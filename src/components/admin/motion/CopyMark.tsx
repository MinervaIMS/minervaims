import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, type LucideIcon } from 'lucide-react';

// =====================================================================
// COPIED (Step 124; proposal Q of Step 123), on every copy button.
// ---------------------------------------------------------------------
// One answer for every copy button of the workspace: the icon turns into a
// tick and the word rolls over to "Copied", on the button that was
// pressed, for a moment and back. Where a copy used to answer only with a
// message in the corner (a form's link, an event's link), the button now
// answers too. Transform and opacity only; under reduced motion the words
// simply change.
// =====================================================================

/** `copied` is true for `ms` after `mark()`; call `mark` once the copy has succeeded. */
export function useCopied(ms = 1800): [boolean, () => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>();
  const mark = useCallback(() => {
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), ms);
  }, [ms]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [copied, mark];
}

/** The icon and the word of a copy button, turning to a tick and "Copied". */
export function CopyMark({ copied, icon: Icon = Copy, label = 'Copy', done = 'Copied', labelClassName = '', iconOnly = false }: {
  copied: boolean;
  icon?: LucideIcon;
  label?: string;
  done?: string;
  labelClassName?: string;
  /** An icon button: the icon turns into a tick, with no word beside it. */
  iconOnly?: boolean;
}) {
  const on = copied ? '' : undefined;
  return (
    <>
      <span aria-hidden className="copy-mark relative inline-grid h-4 w-4 shrink-0 place-items-center" data-copied={on} data-motion>
        <Icon className="copy-mark__from col-start-1 row-start-1 h-4 w-4" data-motion />
        <Check className="copy-mark__to col-start-1 row-start-1 h-4 w-4" data-motion />
      </span>
      {iconOnly ? <span className="sr-only" aria-live="polite">{copied ? done : ''}</span> : (
      <span className={`copy-label inline-grid ${labelClassName}`} data-copied={on} data-motion>
        <span className="copy-label__from col-start-1 row-start-1" aria-hidden={copied} data-motion>{label}</span>
        <span className="copy-label__to col-start-1 row-start-1" aria-hidden={!copied} data-motion>{done}</span>
      </span>
      )}
    </>
  );
}

export default CopyMark;
