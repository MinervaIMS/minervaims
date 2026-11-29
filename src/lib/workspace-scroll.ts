// =====================================================================
// WHAT SCROLLS THE WORKSPACE PAGE (Step 113).
// ---------------------------------------------------------------------
// On a computer the page scrolls inside its pane (`#ws-content`, which
// scrolls on its own). On a phone, since Step 113, the document itself
// scrolls (MobileWorkspaceShell): iOS 26 Safari shows the page through its
// floating bar only then. Code that scrolls the page, or asks how much of
// it is on screen, asks here rather than assuming either.
// =====================================================================

const scrolls = (el: HTMLElement) => {
  const oy = getComputedStyle(el).overflowY;
  return oy === 'auto' || oy === 'scroll';
};

/** The element that scrolls the workspace page around `from` (or the page being read). */
export function workspaceScroller(from?: Element | null): HTMLElement {
  const pane = from?.closest<HTMLElement>('[data-ws-pane]')
    ?? document.getElementById('ws-content')
    ?? document.getElementById('mobile-ws-content');
  if (pane && scrolls(pane)) return pane;
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** Whether the scroller is the document rather than a pane. */
export function isDocumentScroller(el: HTMLElement): boolean {
  return el === document.scrollingElement || el === document.documentElement || el === document.body;
}

/** The part of the screen the scroller shows, in window coordinates. */
export function scrollerViewport(el: HTMLElement): { top: number; bottom: number; height: number } {
  if (isDocumentScroller(el)) return { top: 0, bottom: window.innerHeight, height: window.innerHeight };
  const r = el.getBoundingClientRect();
  return { top: r.top, bottom: r.top + el.clientHeight, height: el.clientHeight };
}

/** Back to the head of the workspace page. */
export function scrollWorkspaceToTop(behavior: ScrollBehavior = 'auto', from?: Element | null): void {
  workspaceScroller(from).scrollTo({ top: 0, behavior });
}
