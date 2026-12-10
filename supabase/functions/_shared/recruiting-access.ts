// =====================================================================
// THE RECRUITING PAGES IN ROLE PERMISSIONS (Step 127).
// ---------------------------------------------------------------------
// Candidates Screening, Technical Interviews and Phone Interviews used to
// be fixed in Settings > Role Permissions: their functions kept their own
// lists of roles. Since Step 127 the President can change them for a role
// (for example, Media & Communication and Operations analysts helping in a
// round). Each function still keeps its list, and a role the President
// has NOT changed on the page is answered from it, exactly as before; a
// role the President changed is answered from the change:
//
//   Hidden  the role does not count on the page at all;
//   View    it reads the candidates (or the calendar, or the calls) and
//           leaves notes, as a Team Leader does;
//   Full    it also moves candidates through the process and books, within
//           its own division's intake (Media & Communication and
//           Operations share one), as a Head of Division does.
//
// What stays out of reach whatever is set: sending or withdrawing an
// offer (Offers is locked and the President's), rejecting the remaining
// candidates and deleting an application (the President, the Vice
// President and the association account), and a round whose fee
// collection has closed (Step 122). The workspace draws the page from the
// same changes (src/lib/access/role-access.ts), so the menu and the
// server agree.
// =====================================================================

import { roleChange, type Level } from './access.ts';
import { JOINT_INTAKE, intakeOf } from './recruiting.ts';

export interface RoleRow { role: string; division: string | null }

/** The roles whose intake is the joint one of Media & Communication and Operations. */
export const JOINT_INTAKE_ROLES = ['head_of_media', 'head_of_operations', 'media_analyst', 'operations_analyst'];

/** The President's change for this role on this page, or null: the function's own list then decides. */
export function pageChange(role: string, resource: string): Level | null {
  return roleChange(role, resource);
}

/** The rows of a caller that still count on a page: a role hidden from it is left out. */
export function rowsOnPage<T extends { role: string }>(rows: T[], resource: string): T[] {
  return rows.filter((r) => pageChange(r.role, resource) !== 'none');
}

/** The rows the President raised onto a page: a change of View or Full on a role outside the page's own lists. */
export function raisedRows<T extends { role: string }>(rows: T[], resource: string, lists: readonly string[]): T[] {
  return rows.filter((r) => {
    const c = pageChange(r.role, resource);
    return (c === 'view' || c === 'manage') && !lists.includes(r.role);
  });
}

/** The intake a role works on: its own division's, or the joint one. */
export function intakeOfRow(r: RoleRow): string | null {
  return JOINT_INTAKE_ROLES.includes(r.role) ? JOINT_INTAKE : intakeOf(r.division);
}

/**
 * May this row act (move, book, run) on the page? A changed role by its
 * change (Full only); an unchanged one by the function's own rule.
 */
export function actsOnPage(r: { role: string }, resource: string, byDefault: (role: string) => boolean): boolean {
  const c = pageChange(r.role, resource);
  if (c) return c === 'manage';
  return byDefault(r.role);
}
