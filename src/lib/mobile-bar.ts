// =====================================================================
// The bottom bar of the workspace on a phone (Step 98).
// ---------------------------------------------------------------------
// The workspace has ten sections and a phone has room for five buttons,
// so the bar holds the places people go most and leaves the rest to the
// Menu, which opens the full navigation. A button the reader's
// navigation does not offer is not drawn: the bar is built from the same
// navigation the menu shows, so it can never lead anywhere the role, or
// an applicant's stage, does not already open.
//
//   Members     Menu · My Profile · My Events · Search
//
// FOUR BUTTONS FOR MEMBERS (Step 106). The Dashboard is reached from the
// Menu like any other section: on a phone it is read rather than used,
// and the three that stay are the ones a member opens to do something
// (their own record, their events, finding a page). Four buttons are also
// wider targets than five on a 360 pixel screen.
//   Applicants  Menu · Profile · Status · FAQs, or, once a stage opens,
//               Menu · Profile · Status · Interview, Phone Call or Offer
//
// Step 116: THE APPLICANT'S DOCK STARTS WITH MENU, as a member's does, and
// always has four buttons. Its last is FAQs until the applicant is invited
// to a stage; from then it is their latest stage page instead (the
// Interview, then the Phone Call, then the Offer), and FAQs, like the
// earlier stage pages, stays one tap away in the Menu and in the chips at
// the top. Search stays at the top of the applicant's screen.
//
// An applicant's second button is the latest of their stage pages that
// exists for them now: Offer once an offer is sent, else Phone Call once
// they are invited to one, else Interview once a division has invited
// them, else nothing. The earlier pages stay in the chips at the top.
// =====================================================================

export interface BarNavSection {
  key: string;
  label: string;
  subItems: { key: string; label: string }[];
}

export type BarItem =
  | { kind: 'menu'; id: 'menu'; label: string }
  | { kind: 'search'; id: 'search'; label: string }
  | {
    kind: 'page'; id: string; label: string; sectionKey: string; subKey: string | null;
    /** Step 115: the page the button opens when it stands for a whole section (its first, as the menu opens). */
    opens?: string | null;
  };

const page = (id: string, label: string, sectionKey: string, subKey: string | null, opens?: string | null): BarItem =>
  ({ kind: 'page', id, label, sectionKey, subKey, ...(opens ? { opens } : {}) });

/** The bar for a member, an advisor or an alumnus: only what their navigation offers. */
export function memberBar(nav: BarNavSection[]): BarItem[] {
  const items: BarItem[] = [{ kind: 'menu', id: 'menu', label: 'Menu' }];
  // Step 115: My Profile opens its first page, Membership, as the menu does.
  const profile = nav.find((s) => s.key === 'my-role');
  if (profile) items.push(page('my-role', 'My Profile', 'my-role', null, profile.subItems[0]?.key ?? null));
  const events = nav.find((s) => s.key === 'events');
  if (events?.subItems.some((si) => si.key === 'events-mine')) items.push(page('events-mine', 'My Events', 'events', 'events-mine'));
  items.push({ kind: 'search', id: 'search', label: 'Search' });
  return items;
}

/** The stage pages, latest first. */
const STAGE_PAGES = ['applications-offer', 'applications-call', 'applications-interview'];

/** The bar for an applicant: only the pages their stage has opened. */
export function applicantBar(nav: BarNavSection[]): BarItem[] {
  const items: BarItem[] = [{ kind: 'menu', id: 'menu', label: 'Menu' }];
  const application = nav.find((s) => s.key === 'applications');
  const subs = application?.subItems ?? [];
  if (nav.some((s) => s.key === 'my-role')) items.push(page('my-role', 'Profile', 'my-role', null));
  if (subs.some((si) => si.key === 'applications-status')) items.push(page('applications-status', 'Status', 'applications', 'applications-status'));
  // The last button: the latest stage page once one is open, else FAQs.
  const stage = STAGE_PAGES.map((k) => subs.find((si) => si.key === k)).find(Boolean);
  if (stage) items.push(page(stage.key, stage.label, 'applications', stage.key));
  else if (nav.some((s) => s.key === 'applications-faqs')) items.push(page('applications-faqs', 'FAQs', 'applications-faqs', null));
  return items;
}

/** Is this button the page being read? A section button covers its subsections. */
export function isBarItemActive(item: BarItem, activeSectionKey: string | null, activeSubKey: string | null): boolean {
  if (item.kind !== 'page') return false;
  if (item.sectionKey !== activeSectionKey) return false;
  return item.subKey === null || item.subKey === activeSubKey;
}

/**
 * The pages the shell leaves exactly as they are: the Dashboard and the
 * Calendar keep their own layout, so no spacing or touch rule of Step 98
 * reaches them, directly or through the shell.
 */
export function isProtectedPage(activeSectionKey: string | null): boolean {
  return activeSectionKey === 'dashboard' || activeSectionKey === 'calendar';
}
