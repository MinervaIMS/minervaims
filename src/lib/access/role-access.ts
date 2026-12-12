// =====================================================================
// WHAT THE PRESIDENT CAN CHANGE IN ROLE PERMISSIONS (Step 124).
// ---------------------------------------------------------------------
// Settings > Role Permissions lets the President and the association
// account change, for a role, the level of a page: Hidden, View or Full.
// This file says which roles and pages, and how far. The same rules are
// enforced by the database when a change is saved (public.role_access_
// apply, migration 20270122090000; scripts/step124.test.mjs keeps the two
// identical), so the page can never offer what the server would refuse.
//
//   * LOCKED ROLES. The President and the association account hold
//     everything, always. Members, accounts waiting for approval and
//     applicants are fixed by design: what an applicant sees is their own
//     application, and a member's pages come with being a member.
//   * FIXED PAGES, the same for every role whatever is set: My Profile
//     (with its Membership and Commitment pages) and the Dashboard, which
//     the commitment and fee emails link to; How to use; Users, Invites,
//     the Activity Log and Declarations, the machinery that decides who
//     may do what and the records people sign; the applicant's own pages;
//     Offers, which are the President's; and Past Rounds, the President's
//     and the Vice President's (Privacy Policy, section 15).
//   * STEP 127: RECRUITING OPENS. Candidates Screening, Technical
//     Interviews and Phone Interviews can be changed for a role (Media &
//     Communication and Operations analysts helping in a round, say): View
//     reads the candidates and leaves notes, Full also moves them and
//     books, within the role's own division's intake. Their functions
//     apply the change (_shared/recruiting-access.ts). People > Members
//     opens too: every member reads the directory (Step 127), and Full
//     manages the register. Invites closes: it gives accounts access.
//   * A CHANGE COUNTS ONLY ON A PAGE THAT CAN BE CHANGED. A change saved
//     on a page that has since been locked stays in the history but is no
//     longer applied, on any layer (`changesFromRows` here, EDITABLE_PAGES
//     in _shared/access.ts, ws_page_rule in the database).
//   * ROLE PERMISSIONS ITSELF can be shown to a role (View) or hidden,
//     never Full: only the President and the association account change
//     permissions.
//   * PAGES THAT CAN ONLY BE HIDDEN. On pages whose data is scoped to a
//     role's division or whose server keeps its own list (People >
//     Members and Time Machine, Reports > Upload Report and Report
//     Archive, Website > Pages and Division pages, Settings > Newsletter)
//     a role's page can be hidden, or a level taken down, and given back,
//     but not raised above what the role has by default, because what a
//     raised role would see there is decided by rules the server holds.
//   * EVERY OTHER PAGE can be set to any level, for any role above.
// =====================================================================

import type { AppRole } from '@/lib/roles';
import { normalizeRole } from '@/lib/roles';
import { atLeast, roleLevel, type AccessChanges, type AccessLevel, type ResourceKey } from '@/lib/access/matrix';

/** The levels offered: the matrix's Hidden, View and Full. */
export const EDIT_LEVELS: AccessLevel[] = ['none', 'view', 'manage'];
export const LEVEL_NAMES: Record<AccessLevel, string> = { none: 'Hidden', view: 'View', edit: 'Edit', manage: 'Full' };

/** The roles whose pages can be changed, in the order the editor lists them. */
export const EDITABLE_ROLES: AppRole[] = [
  'vice_president', 'head_of_asset_management', 'head_of_division', 'portfolio_manager', 'team_leader',
  'senior_analyst', 'analyst', 'head_of_media', 'media_analyst', 'head_of_operations', 'operations_analyst',
  // Step 128: the advisor role merged into the alumni role.
  'alumni',
];

/** The roles that cannot be changed, and why (shown beside them). */
export const LOCKED_ROLES: Partial<Record<AppRole, string>> = {
  admin: 'The association account holds every page, always.',
  president: 'The President holds every page, always.',
  member: 'A member\'s pages come with being a member.',
  pending: 'An account waiting for approval sees nothing until it is approved.',
  candidate: 'An applicant sees only their own application.',
};

export type PageRule = 'any' | 'hide' | 'view_max';

/** How far each page can be changed. A page not listed here is fixed. */
export const PAGE_RULES: Record<ResourceKey, PageRule> = {
  calendar: 'any',
  'career-smart': 'any', 'career-cv': 'any', 'career-cl': 'any', 'career-linkedin': 'any',
  'career-gpa': 'any', 'career-brainteasers': 'any', 'career-gmat': 'any', 'career-ib': 'any',
  'reports-archive': 'hide', 'reports-upload': 'hide', 'reports-templates': 'any', 'reports-funds': 'any',
  'applications-website': 'any', 'applications-form': 'any',
  // Step 127: the selection pages, applied on the server by their functions.
  'applications-screening': 'any', 'applications-interview-calendar': 'any', 'applications-calls': 'any',
  'events-mine': 'any', 'events-create': 'any', 'events-forms': 'any', 'events-attendance': 'any',
  'events-archive': 'any', 'events-alumni-calls': 'any', 'events-on-display': 'any',
  'people-members': 'any', 'people-alumni': 'any', 'people-rosters': 'hide', 'people-network': 'any',
  'smm-editorial': 'any', 'smm-ig': 'any', 'smm-li': 'any', 'smm-other': 'any', 'smm-graphics': 'any',
  'smm-brand': 'any', 'smm-ads': 'any',
  'ops-fee': 'any', 'ops-treasury': 'any', 'ops-forms': 'any', 'ops-external': 'any', 'ops-docs': 'any',
  'website-pages': 'hide', 'reports-divisions': 'hide', 'website-readings': 'any', 'website-testimonials': 'any',
  'website-partnerships': 'any', 'website-history': 'any', 'website-faqs': 'any',
  'settings-roles': 'view_max', 'ops-auto-emails': 'any', 'ops-newsletter': 'hide',
  'settings-certificates': 'any',
};

/** Each editable page's name, as the menu shows it: the editor, the
 *  history and the Activity Log say the same words (the database's
 *  ws_page_label is written from this list). */
export const PAGE_NAMES: Record<ResourceKey, string> = {
  calendar: 'General > Calendar',
  'career-smart': 'Career > Smart Tracker',
  'career-cv': 'Career > CV & Cover Letter, CV',
  'career-cl': 'Career > CV & Cover Letter, Cover Letter',
  'career-linkedin': 'Career > LinkedIn',
  'career-gpa': 'Career > GPA Converter',
  'career-brainteasers': 'Career > Brainteasers',
  'career-gmat': 'Career > GMAT Resources',
  'career-ib': 'Career > IB Questions',
  'reports-archive': 'Reports > Report Archive',
  'reports-upload': 'Reports > Upload Report',
  'reports-templates': 'Reports > Templates & Repositories',
  'reports-funds': 'Reports > Fund Performances',
  'applications-website': 'Recruiting > Application Setup, Dates and Divisions',
  'applications-form': 'Recruiting > Application Setup, Division Questions',
  'applications-screening': 'Recruiting > Candidates Screening',
  'applications-interview-calendar': 'Recruiting > Technical Interviews',
  'applications-calls': 'Recruiting > Phone Interviews',
  'events-mine': 'Events > My Events',
  'events-create': 'Events > Create Event',
  'events-forms': 'Events > Registration Forms',
  'events-attendance': 'Events > Attendance',
  'events-archive': 'Events > Event Archive',
  'events-alumni-calls': 'Events > Alumni Calls',
  'events-on-display': 'Events > Association On Display',
  'people-members': 'People > Members',
  'people-alumni': 'People > Alumni',
  'people-rosters': 'People > Time Machine',
  'people-network': 'People > Network Analysis',
  'smm-editorial': 'Media & Communication > Editorial Calendar',
  'smm-ig': 'Media & Communication > Social Templates, Instagram',
  'smm-li': 'Media & Communication > Social Templates, LinkedIn',
  'smm-other': 'Media & Communication > Social Templates, Other Resources',
  'smm-graphics': 'Media & Communication > MIMS Graphics',
  'smm-brand': 'Media & Communication > Design System',
  'smm-ads': 'Media & Communication > Ads & Spending',
  'ops-fee': 'Operations > Membership Fees',
  'ops-treasury': 'Operations > Treasury',
  'ops-forms': 'Operations > Forms',
  'ops-external': 'Operations > External Relations',
  'ops-docs': 'Operations > Statute & Documents',
  'website-pages': 'Website > Pages',
  'reports-divisions': 'Website > Division Pages',
  'website-readings': 'Website > Readings',
  'website-testimonials': 'Website > Testimonials',
  'website-partnerships': 'Website > Partnerships',
  'website-history': 'Website > History',
  'website-faqs': 'Website > FAQs',
  'settings-roles': 'Settings > Role Permissions',
  'ops-auto-emails': 'Settings > Emails, Automatic Emails',
  'ops-newsletter': 'Settings > Emails, Newsletter',
  'settings-certificates': 'Settings > Certificates',
};

/** The fixed pages' names, as the menu shows them. */
export const FIXED_NAMES: Record<ResourceKey, string> = {
  'my-role': 'General > My Profile',
  dashboard: 'General > Dashboard',
  welcome: 'General > How To Use',
  'applications-joiners': 'Recruiting > Offers',
  'applications-preview': 'Recruiting > Applicant Preview',
  'applications-archive': 'Recruiting > Past Rounds',
  'settings-users': 'Settings > Users',
  'people-invites': 'Settings > Invites',
  'settings-activity': 'Settings > Activity Log',
  'settings-declarations': 'Settings > Declarations',
  'settings-health': 'Settings > System health',
};

/** An applicant's own pages: not listed when changing a member role. */
export const APPLICANT_PAGES: ResourceKey[] = ['applications-status', 'applications-interview', 'applications-offer', 'applications-faqs'];

/** A page's name, as the menu shows it ("Events > Event Archive"). */
export function pageName(resource: ResourceKey): string {
  return PAGE_NAMES[resource] ?? FIXED_NAMES[resource] ?? resource;
}

/** Why a page is fixed, shown in its row. */
export const FIXED_REASONS: Record<ResourceKey, string> = {
  'my-role': 'Everyone keeps their own profile.',
  'my-membership': 'Follows My Profile.',
  'my-commitment': 'Follows My Profile.',
  dashboard: 'Everyone keeps the Dashboard.',
  welcome: 'Everyone keeps the guide.',
  'settings-users': 'Accounts stay with the roles that manage them today.',
  'people-invites': 'An invitation gives an account access: it is sent by the President, the association account and Operations (Step 128).',
  'settings-activity': 'The audit trail stays with the roles that read it today.',
  'settings-declarations': 'The signed declarations stay with the roles that keep them today.',
  'settings-health': 'The association account, the President, the Vice President and the Head of Operations (Step 131).',
  'applications-joiners': 'Offers are the President\'s.',
  'applications-preview': 'Follows Candidates Screening.',
  'applications-archive': 'The President\'s and the Vice President\'s: the applications of the rounds before the website (Privacy Policy, section 15).',
  'applications-status': 'An applicant\'s own page.',
  'applications-interview': 'An applicant\'s own page.',
  'applications-offer': 'An applicant\'s own page.',
  'applications-faqs': 'An applicant\'s own page.',
};

/** Pages that hold people's personal or financial data, marked in the editor. */
export const SENSITIVE_PAGES: ResourceKey[] = [
  'people-members', 'people-rosters', 'people-alumni', 'ops-fee', 'ops-treasury', 'ops-forms',
  'events-attendance', 'events-forms', 'ops-auto-emails', 'ops-newsletter',
  // Step 127: the candidates' applications, documents and notes.
  'applications-screening', 'applications-interview-calendar', 'applications-calls',
];

export function isLockedRole(role: AppRole | string): boolean {
  return Object.prototype.hasOwnProperty.call(LOCKED_ROLES, normalizeRole(role as AppRole));
}

export function isEditableRole(role: AppRole | string): boolean {
  return EDITABLE_ROLES.includes(normalizeRole(role as AppRole));
}

/** The code's level for a role on a page, with no change applied. */
export function defaultLevel(role: AppRole | string, resource: ResourceKey): AccessLevel {
  return roleLevel(role, resource, null);
}

/** The levels this role may be given on this page (empty: not editable). */
export function allowedLevels(role: AppRole | string, resource: ResourceKey): AccessLevel[] {
  if (!isEditableRole(role)) return [];
  const rule = PAGE_RULES[resource];
  if (!rule) return [];
  if (rule === 'any') return [...EDIT_LEVELS];
  if (rule === 'view_max') return ['none', 'view'];
  // 'hide': from nothing up to what the role has by default.
  const d = defaultLevel(role, resource);
  return EDIT_LEVELS.filter((l) => atLeast(d, l));
}

/** May the cell be changed at all (more than one level to choose from)? */
export function isEditableCell(role: AppRole | string, resource: ResourceKey): boolean {
  return allowedLevels(role, resource).length > 1;
}

/** Changes in the shape the access functions take, from the database's rows. */
export function changesFromRows(rows: readonly { role: string; resource: string; level: string }[] | null | undefined): AccessChanges {
  const out: AccessChanges = {};
  for (const r of rows ?? []) {
    if (!r || !EDIT_LEVELS.includes(r.level as AccessLevel)) continue;
    // Step 127: a change counts only on a page that can still be changed.
    if (!PAGE_RULES[r.resource as ResourceKey]) continue;
    const role = normalizeRole(r.role as AppRole);
    (out[role] ??= {})[r.resource] = r.level as AccessLevel;
  }
  return out;
}
