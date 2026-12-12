import type { MouseEvent } from 'react';

// =====================================================================
// SKIP TO CONTENT (Step 130, WCAG 2.4.1).
// ---------------------------------------------------------------------
// The first thing a keyboard reaches on every page: invisible until it is
// focused, then a small button in the top left corner that moves focus
// past the navigation to the page itself. The target is focused directly
// (it carries tabIndex -1) rather than through the address, so the
// address never gains a #fragment and the router is never involved.
// No browser access when loaded: the homepage's first screen draws it too.
// =====================================================================

export function SkipLink({ target, label = 'Skip to content' }: { target: string; label?: string }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    const el = document.getElementById(target);
    if (!el) return;
    e.preventDefault();
    el.focus({ preventScroll: false });
  };
  return (
    <a href={`#${target}`} className="skip-link" onClick={onClick}>
      {label}
    </a>
  );
}

export default SkipLink;
