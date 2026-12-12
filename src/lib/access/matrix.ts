// =====================================================================
// Access-control matrix — SINGLE SOURCE OF TRUTH
// ---------------------------------------------------------------------
// This module encodes who can do what, where. It is authored from the
// society's role-permissions matrix (roles x subsections) and it is the
// SAME data that (a) enforces access across the workspace and (b) renders
// the "Role access permissions" table in Settings, so the two can never
// drift apart again.
//
//   Levels:   none  <  view  <  edit  <  manage
//     none   — Hidden: the subsection never appears for the role.
//     view   — "Interact only": open + read + light actions (register,
//              preview, download), but no create / edit / delete.
//     manage — "Full interact": everything, incl. create / edit / delete.
//   (`edit` exists for completeness but the matrix only uses none/view/manage.)
//
// Nuances that don't fit a single level are expressed as SPECIAL_RULES and
// as division scoping (see below), mirroring the "Special permissions"
// sheet of the source workbook.
// =====================================================================

import type { AppRole } from '@/lib/roles';
import { normalizeRole } from '@/lib/roles';

export type AccessLevel = 'none' | 'view' | 'edit' | 'manage';

const LEVEL_ORDER: Record<AccessLevel, number> = { none: 0, view: 1, edit: 2, manage: 3 };

export function atLeast(level: AccessLevel, required: AccessLevel): boolean {
  return LEVEL_ORDER[level] >= LEVEL_ORDER[required];
}

function maxLevel(a: AccessLevel, b: AccessLevel): AccessLevel {
  return LEVEL_ORDER[a] >= LEVEL_ORDER[b] ? a : b;
}

// Resource keys mirror the workspace navigation keys in MinervaWorkspace.
export type ResourceKey = string;

// Baseline pages every authorised (non-candidate) user can at least view.
export const BASELINE_RESOURCES: ResourceKey[] = ['my-role', 'welcome', 'dashboard', 'calendar'];

// Candidates may ONLY ever reach these. Enforced here, in the workspace
// route guard, and again in the database via RLS (defence in depth).
// A candidate's profile is READ-ONLY: personal data is captured by the
// application form and cannot be changed afterwards.
export const CANDIDATE_RESOURCES: Record<ResourceKey, AccessLevel> = {
  'my-role': 'view',
  'applications-status': 'view',
  // The applicant's two conditional pages. WHETHER THEY ARE OFFERED is
  // decided by `candidateNav` from the application row (invited to
  // interview / offer sent); whether they may be OPENED at all is decided
  // here. The two are deliberately different questions: a page that has
  // nothing on it yet says so, which is true, rather than refusing the
  // applicant access to their own application, which would not be.
  'applications-interview': 'view',
  // Step 97: the phone call, offered by `candidateNav` once they are invited.
  'applications-call': 'view',
  'applications-offer': 'view',
  // The address the Interview page used to have. Kept so an old link or
  // bookmark still resolves; the workspace redirects it to the new one.
  'applications-interview-calendar': 'view',
  // The admissions FAQ, inside the workspace. Candidate-only by construction:
  // it appears in no other role's grants and in no other navigation, so
  // `canView('applications-faqs')` is false for every member role.
  'applications-faqs': 'view',
};

type RoleGrants = Record<ResourceKey, AccessLevel>;

// '*' grants a level to every resource (used by full-access roles).
const FULL: RoleGrants = { '*': 'manage' };

// Per-role grants by normalised role. Anything not listed = none (Hidden).
// admin/president are association-wide full access; every other role is
// granted explicitly from the matrix. Members, pending and candidates have
// no general grants (candidates are governed by CANDIDATE_RESOURCES).
/** Step 128: the merged alumni role (former advisors included). */
const ALUMNI_GRANTS: RoleGrants = {
  'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
  'reports-archive': 'view', 'reports-templates': 'view', 'reports-funds': 'view',
  'events-archive': 'view', 'events-mine': 'view',
  'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view',
  'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view',
  'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
};

export const DEFAULT_MATRIX: Partial<Record<AppRole, RoleGrants>> = {
  admin: FULL,
  president: FULL,
  vice_president: { 'my-role': 'manage', 'settings-health': 'view', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'manage', 'reports-upload': 'manage', 'reports-archive': 'manage', 'reports-templates': 'manage', 'reports-funds': 'manage', 'reports-divisions': 'manage', 'applications-website': 'manage', 'applications-screening': 'manage', 'applications-interview-calendar': 'manage', 'applications-calls': 'manage', 'applications-joiners': 'view', 'applications-form': 'manage', 'applications-archive': 'manage', 'events-create': 'manage', 'events-forms': 'manage', 'events-attendance': 'manage', 'events-archive': 'manage', 'events-alumni-calls': 'manage', 'events-on-display': 'manage', 'events-mine': 'view', 'people-members': 'manage', 'people-invites': 'view', 'people-alumni': 'view', 'people-rosters': 'manage', 'people-network': 'manage', 'smm-editorial': 'manage', 'smm-ig': 'manage', 'smm-li': 'manage', 'smm-graphics': 'manage', 'smm-other': 'manage', 'smm-brand': 'manage', 'smm-ads': 'manage', 'ops-fee': 'manage', 'ops-treasury': 'manage', 'ops-external': 'manage', 'ops-docs': 'manage', 'website-pages': 'view', 'website-readings': 'manage', 'website-testimonials': 'manage', 'website-partnerships': 'manage', 'website-history': 'manage', 'website-faqs': 'manage', 'ops-newsletter': 'view', 'ops-auto-emails': 'view', 'settings-users': 'view', 'settings-roles': 'view', 'settings-activity': 'view', 'settings-certificates': 'manage', 'settings-declarations': 'manage', 'career-cv': 'manage', 'career-cl': 'manage', 'career-linkedin': 'manage', 'career-gpa': 'view', 'career-brainteasers': 'manage', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'manage', 'ops-forms': 'manage' },
  head_of_asset_management: { 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view', 'reports-upload': 'manage', 'reports-archive': 'manage', 'reports-templates': 'manage', 'reports-funds': 'manage', 'reports-divisions': 'manage', 'applications-screening': 'manage', 'applications-interview-calendar': 'manage', 'applications-joiners': 'view', 'applications-form': 'manage', 'events-attendance': 'view', 'events-archive': 'view', 'events-alumni-calls': 'manage', 'events-on-display': 'view', 'events-mine': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view', 'smm-editorial': 'view', 'smm-ig': 'view', 'smm-li': 'view', 'smm-graphics': 'view', 'smm-other': 'view', 'smm-brand': 'view', 'smm-ads': 'view', 'ops-treasury': 'view', 'ops-external': 'view', 'ops-docs': 'view', 'website-readings': 'manage', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view' },
  head_of_division: { 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view', 'reports-upload': 'manage', 'reports-archive': 'manage', 'reports-templates': 'manage', 'reports-funds': 'manage', 'reports-divisions': 'manage', 'applications-screening': 'manage', 'applications-interview-calendar': 'manage', 'applications-joiners': 'view', 'applications-form': 'manage', 'events-attendance': 'view', 'events-archive': 'view', 'events-alumni-calls': 'manage', 'events-on-display': 'view', 'events-mine': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view', 'ops-treasury': 'view', 'ops-external': 'view', 'ops-docs': 'view', 'website-readings': 'manage', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view' },
  portfolio_manager: { 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view', 'reports-archive': 'view', 'reports-templates': 'manage', 'reports-funds': 'manage', 'applications-screening': 'view', 'applications-interview-calendar': 'view', 'applications-joiners': 'view', 'events-archive': 'view', 'events-on-display': 'view', 'events-mine': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'website-readings': 'manage', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view' },
  team_leader: { 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view', 'reports-archive': 'view', 'reports-templates': 'manage', 'applications-screening': 'view', 'applications-interview-calendar': 'view', 'applications-joiners': 'view', 'events-archive': 'view', 'events-on-display': 'view', 'events-mine': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'website-readings': 'manage', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view' },
  senior_analyst: { 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view', 'reports-archive': 'view', 'reports-templates': 'manage', 'events-on-display': 'view', 'events-mine': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'website-readings': 'view', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view' },
  analyst: { 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view', 'reports-archive': 'view', 'reports-templates': 'view', 'events-on-display': 'view', 'events-mine': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'website-readings': 'view', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view' },
  // The Head of Media manages External relations and Statute & documents.
  // Those two subsections hold the partnership contacts and the signed
  // agreements the media output is built on: an announcement of a
  // partnership cannot be drafted from a summary of it. The Media Analyst
  // is deliberately NOT granted either - the analyst produces the posts,
  // the Head holds the counterpart relationships and the paperwork.
  // THE HEAD OF MEDIA & COMMUNICATION AND THE HEAD OF OPERATIONS RECRUIT.
  // Their two divisions take candidates as one intake ("Media &
  // Communication and Operations"), and running that intake - screening
  // it, opening its interview slots, inviting and interviewing its
  // candidates - is theirs exactly as a Head of Division runs theirs. The
  // grants below are the Head of Division's recruiting grants, word for
  // word; the calendar and the endpoint scope both of them to the joint
  // intake. Offers stay read-only, as for every Head: sending one is the
  // President's. Mirrored in supabase/functions/_shared/access.ts.
  head_of_media: { 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'applications-screening': 'manage', 'applications-interview-calendar': 'manage', 'applications-joiners': 'view', 'calendar': 'view', 'events-attendance': 'manage', 'events-archive': 'manage', 'events-alumni-calls': 'view', 'events-on-display': 'view', 'events-mine': 'view', 'smm-editorial': 'manage', 'smm-ig': 'manage', 'smm-li': 'manage', 'smm-graphics': 'manage', 'smm-other': 'manage', 'smm-brand': 'manage', 'smm-ads': 'manage', 'ops-external': 'manage', 'ops-docs': 'manage', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view' },
  media_analyst: { 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view', 'events-on-display': 'view', 'events-mine': 'view', 'events-attendance': 'manage', 'smm-editorial': 'manage', 'smm-ig': 'manage', 'smm-li': 'manage', 'smm-graphics': 'manage', 'smm-other': 'manage', 'smm-brand': 'view', 'smm-ads': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view' },
  // Exactly the Media & Communication Analyst's access, plus the whole of
  // Operations > Forms, which the Operations Analyst runs, and the whole of
  // Operations > Membership Fees (Step 103): opening a collection, marking
  // fees paid and closing it, as the Head of Operations does; and, since
  // Step 116, People > Network, to read only (no exclusions).
  operations_analyst: { 'people-invites': 'manage', 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view', 'events-on-display': 'view', 'events-mine': 'view', 'events-attendance': 'manage', 'smm-editorial': 'manage', 'smm-ig': 'manage', 'smm-li': 'manage', 'smm-graphics': 'manage', 'smm-other': 'manage', 'smm-brand': 'view', 'smm-ads': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view', 'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view', 'ops-forms': 'manage', 'ops-fee': 'manage' },
  head_of_operations: { 'people-invites': 'manage', 'settings-health': 'view', 'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'applications-screening': 'manage', 'applications-interview-calendar': 'manage', 'applications-joiners': 'view', 'calendar': 'manage', 'events-create': 'manage', 'events-forms': 'manage', 'events-attendance': 'manage', 'events-archive': 'manage', 'events-alumni-calls': 'manage', 'events-on-display': 'manage', 'events-mine': 'view', 'people-members': 'manage', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view', 'smm-editorial': 'view', 'smm-brand': 'view', 'smm-ads': 'view', 'ops-fee': 'manage', 'ops-treasury': 'manage', 'ops-external': 'manage', 'ops-docs': 'manage', 'website-pages': 'view', 'website-readings': 'view', 'website-testimonials': 'manage', 'website-partnerships': 'manage', 'website-history': 'manage', 'website-faqs': 'manage', 'ops-newsletter': 'view', 'ops-auto-emails': 'view', 'career-cv': 'manage', 'career-cl': 'manage', 'career-linkedin': 'manage', 'career-gpa': 'view', 'career-brainteasers': 'manage', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'manage', 'ops-forms': 'manage' },
  // =================================================================
  // ALUMNI, FORMER ADVISORS INCLUDED (Step 128).
  // -----------------------------------------------------------------
  // The President merged the advisor role into the alumni role: an
  // advisor is now an alumnus, and every alumnus reads the same pages.
  //
  //   * Their own record: My Profile (Personal Information and
  //     Membership; Commitment is not theirs, see ROLE_DENY), the
  //     Dashboard and How To Use.
  //   * Career in full use: every page, without changing its content.
  //   * Read-only: the Calendar (registering for events stays open to
  //     them), Reports (Report Archive, published reports only, Templates
  //     & Repositories, Fund Performances), Events (Event Archive without
  //     the alumni calls, My Events; never Registration Forms,
  //     Attendance or Association on Display), People (the Members
  //     directory without telephone or email, Alumni, Time Machine,
  //     Network Analysis).
  //   * Nothing in Social Media, Operations, Website, Recruiting or
  //     Settings.
  //
  // The advisor row is kept, equal to this one, so an account that still
  // carries the old role reads exactly what an alumnus reads.
  // =================================================================
  advisor: ALUMNI_GRANTS,
  alumni: ALUMNI_GRANTS,
  // member / pending / candidate intentionally have no general grants.
};

// =====================================================================
// SPECIAL rules — nuances that a single level cannot express.
// These parallel the "Special permissions" sheet of the source workbook.
// Components consult them; the Settings table lists them under the grid.
// =====================================================================
export type SpecialRule =
  // Offers: open the page READ-ONLY to understand the offer flow; every
  // action is disabled and the page explains why.
  | 'offers_readonly'
  // Candidate screening: sees candidates from EVERY division, regardless of
  // the applicant's division preference.
  | 'candidates_all_divisions'
  // Candidate screening: may view candidates and add notes, but may NOT
  // change a candidate's status.
  | 'candidates_notes_only'
  // Step 125b: Past Rounds is these roles' page (and the association
  // account's): reading, importing, checking against the register and
  // deleting. Every reviewer still reads a candidate's earlier applications
  // from the candidate's window in Candidates Screening.
  | 'archive_keepers'
  // Treasury: the register is READABLE in full, but no entry can be added.
  // The two research Heads consult the association's position; recording a
  // movement belongs to the Board and to Operations.
  | 'treasury_readonly'
  // Attendance: the list can be changed until the end of the event's
  // semester; after that only the President and the Vice President can
  // correct it (supabase/functions/_shared/attendance-window.ts).
  | 'attendance_semester_close'
  // My Profile: a former member among the alumni can download a certificate
  // of the last semester they served (membership-certificate).
  | 'alumni_certificate'
  // Alumni calls are events (Step 91): those who plan them without full
  // Create Event create and change alumni calls only.
  | 'alumni_calls_only'
  // Company visits (Step 93B): the President and the Vice President select
  // the participants in Attendance; the others with Attendance see only
  // that the visit selects, and the people invited.
  | 'company_visit_selection'
  | 'company_visit_summary'
  // Time Machine (Steps 94 and 94B): members from Analyst up read their
  // own division in every past semester, and nothing else.
  | 'rosters_own_division'
  // Time Machine: the internal person code is shown only to the roles
  // that manage people.
  | 'rosters_person_codes'
  // Step 97: the semester commitment of each member, in People > Members,
  // for the Board (the President and the admin account hold it by full access).
  | 'commitment_status'
  // Step 105: in Membership Fees, the President (and the admin account)
  // exempts somebody from the open collection; admin-fees refuses it to
  // every other role.
  | 'fee_exemption'
  // Step 113: in People > Alumni, the President (and the admin account)
  // imports a file of alumni; admin-alumni refuses it to every other role.
  | 'alumni_import'
  // Step 114: the partner companies' codes, in My Profile > Membership,
  // for the members on the register (member_benefits() answers nobody else).
  | 'member_benefits'
  // Step 119: the expulsion mark (Statute, Art. 9), kept on the person.
  | 'expulsion_mark'
  // Step 119: a PDF receipt on a Treasury entry.
  | 'treasury_receipts';

export interface SpecialEntry {
  rule: SpecialRule;
  resource: ResourceKey;
  roles: AppRole[];
  /** Short human explanation, shown in the table and to affected users. */
  label: string;
}

export const SPECIAL_RULES: SpecialEntry[] = [
  {
    rule: 'fee_exemption',
    resource: 'ops-fee',
    roles: ['president'],
    label: 'Exempts somebody from the open fee collection, or lifts the exemption, with the admin account: the person owes nothing, gets no reminder or fee deadline, and is not written into that semester\'s member register when the collection closes. The server refuses it to every other role, the Vice President and Operations included.',
  },
  {
    rule: 'member_benefits',
    resource: 'my-role',
    roles: ['vice_president', 'head_of_asset_management', 'head_of_division', 'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'head_of_media', 'media_analyst', 'head_of_operations', 'operations_analyst', 'alumni'],
    label: 'Sees Member exclusive benefits in My Profile, Membership (with the President and the association account): the discount codes the partner companies give members, and how to use them, while on the register for the semester. Since Step 128 alumni with a Workspace account keep them too (the former advisors among them). Applicants never see them, and the codes are never on the website.',
  },
  {
    rule: 'alumni_import',
    resource: 'people-alumni',
    roles: ['president'],
    label: 'Imports a file of alumni (Import CSV), with the admin account: sees every change, addition and row it cannot take before anything is written, then applies them in one go, with a copy of every row kept first. The server refuses it to every other role, the Vice President included.',
  },
  {
    rule: 'offers_readonly',
    resource: 'applications-joiners',
    roles: ['vice_president', 'head_of_asset_management', 'head_of_division', 'head_of_media', 'head_of_operations', 'portfolio_manager', 'team_leader'],
    label: 'View-only: can open Offers to understand the process, but cannot perform any action. Sending, resending and editing an offer is reserved for the President and the Admin, on the server as well as in the interface.',
  },
  {
    rule: 'candidates_all_divisions',
    resource: 'applications-screening',
    roles: ['head_of_asset_management', 'head_of_division', 'head_of_media', 'head_of_operations'],
    label: "Sees candidates from every division, regardless of the applicant's division preference.",
  },
  {
    rule: 'archive_keepers',
    resource: 'applications-archive',
    roles: ['president', 'vice_president'],
    label: 'Past Rounds (Step 125b): with the association account, reads the rounds before the website, imports them, checks them against the member register and deletes an application (a request for deletion, or the end of its four years). Every role that reads Candidates Screening, at view or edit, still sees a candidate\'s earlier applications in the candidate\'s window (Re-app. since Step 126), with their documents and notes. Since Step 126 they also read, in a person\'s record (People, Members, Alumni and Time Machine, or Open the person file in Past Rounds), Joining Minerva: who referred the person, how many times they applied and each application with its outcome and documents; the record\'s other sections stay as each role reads them. Since Step 126b an earlier application\'s window shows every document it keeps, the email a referral was sent as included, to every role that opens it.',
  },
  {
    rule: 'candidates_notes_only',
    resource: 'applications-screening',
    roles: ['portfolio_manager', 'team_leader'],
    label: 'May view candidates and add notes, but cannot change a candidate\'s status.',
  },
  {
    rule: 'treasury_readonly',
    resource: 'ops-treasury',
    roles: ['head_of_asset_management', 'head_of_division'],
    label: 'Reads the whole cash-flow register, including the balance, every semester and each entry\'s receipt, but cannot record an entry, attach a receipt or export the register. Membership Fees is a separate subsection and is not open to these roles.',
  },
  {
    rule: 'attendance_semester_close',
    resource: 'events-attendance',
    roles: ['head_of_operations', 'operations_analyst', 'head_of_media', 'media_analyst'],
    label: "Can change an event's list until the end of its semester, and never less than two weeks after the event. After that the list is read-only; only the President and the Vice President can still correct it, and each correction is recorded in Activity tracking.",
  },
  {
    rule: 'alumni_certificate',
    resource: 'my-role',
    roles: ['alumni'],
    label: 'Can download a certificate of membership for the last semester they served as a member. It reads "was a member" and stays valid while they are listed among the alumni.',
  },
  {
    rule: 'alumni_calls_only',
    resource: 'events-create',
    roles: ['head_of_asset_management', 'head_of_division'],
    label: 'Create Event opens on alumni calls only: they create alumni calls there and change or delete them in Event Archive, where every other event stays read-only. An alumni call is an event like any other, with no separate page.',
  },
  {
    rule: 'company_visit_selection',
    resource: 'events-attendance',
    roles: ['president', 'vice_president'],
    label: 'Selects the participants of a company visit in Attendance (with the admin account): reads who asked to take part, with their participation record and CV, drafts and sends the decisions, records withdrawals, offers a freed place to a reserve, and downloads the invited CVs for a host that asks for them. The server refuses all of this to every other role.',
  },
  {
    rule: 'company_visit_summary',
    resource: 'events-attendance',
    roles: ['head_of_operations', 'operations_analyst', 'head_of_media', 'media_analyst'],
    label: 'For a company visit, sees that the visit selects its participants and, on the door list, the people invited; not who else asked to take part, their CVs or the decisions.',
  },
  {
    rule: 'rosters_own_division',
    resource: 'people-rosters',
    roles: ['portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'media_analyst'],
    label: "Reads their own division only, in every past semester; the Board, the other divisions and the person records are not shown. Enforced by the database.",
  },
  {
    rule: 'rosters_person_codes',
    resource: 'people-rosters',
    roles: ['vice_president', 'head_of_operations'],
    label: "Sees each person's internal code in the Time Machine and the person record (with the President and the association account). The code is never exported, printed or published. Only the President and the Vice-President can correct a past semester.",
  },
  {
    rule: 'commitment_status',
    resource: 'people-members',
    roles: ['vice_president', 'head_of_asset_management', 'head_of_division', 'head_of_media', 'head_of_operations'],
    label: "Sees each member's semester commitment (Confirmed, Pending, Declined), filters and exports it, and reads the completion by division above the register. Every other member sees only their own, in My Profile.",
  },
  {
    rule: 'expulsion_mark',
    resource: 'people-rosters',
    roles: ['vice_president'],
    label: "Records or removes, with the President, that a person was expelled (Statute, Art. 9) and in which semester, from the person's record or from Alumni, To complete. Everybody who can see that person's past semesters sees the mark; it never reaches the website.",
  },
  {
    rule: 'treasury_receipts',
    resource: 'ops-treasury',
    roles: ['vice_president', 'head_of_operations'],
    label: 'Attaches a PDF receipt to an entry, when it is recorded or later, and replaces one attached by mistake (the earlier file is kept). The amounts never change. Every reader of the register can open the receipts.',
  },
];

/** Active special rules for a set of (raw) roles on a resource. */
export function specialRulesFor(roles: AppRole[], resource: ResourceKey): SpecialRule[] {
  const norm = roles.map(normalizeRole);
  return SPECIAL_RULES.filter((s) => s.resource === resource && s.roles.some((r) => norm.includes(r))).map((s) => s.rule);
}

// =====================================================================
// Division scoping — research areas whose DATA is limited to the viewer's
// own division. The section-level matrix decides whether a role can open
// these; this list decides whose data they see inside.
//   - analyst / senior_analyst / team_leader / portfolio_manager: own division, locked.
//   - head_of_division: own division by default, may switch to view others.
//   - head_of_asset_management + full access: all divisions.
// =====================================================================
export const DIVISION_SCOPED_RESOURCES: ResourceKey[] = [
  'reports-upload', 'reports-archive', 'reports-funds', 'reports-templates',
];

// Roles allowed to look beyond their own division on the scoped areas.
export const CROSS_DIVISION_VIEW_ROLES: AppRole[] = ['head_of_division', 'head_of_asset_management'];

// People > Members: these roles open the register in view-only mode limited
// to the people of their OWN division (name lists, search and filters only).
// Kept for the history of the rule: since Step 127 every member reads the
// directory of every division (MEMBERS_FULL_READ_ROLES below).
export const MEMBERS_DIVISION_VIEW_ROLES: AppRole[] = [
  'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst',
];

// =====================================================================
// STEP 127: THE MEMBER DIRECTORY AND THE WHOLE RECORD.
// ---------------------------------------------------------------------
// Every member reads the directory of every division: name, photograph,
// division, role, telephone, email, LinkedIn and the semester they joined
// (`member_directory()` in the database). The whole record (participation,
// emails received, membership status, visibility on the website) is read
// only by the Board of Directors and Operations: these roles, the
// association account, and a role the President set to Full on People >
// Members (`members_full_read`, migration 20270305090200; a role the page
// was hidden from counts for nothing). Privacy Policy, section 8.
// =====================================================================
export const MEMBERS_FULL_READ_ROLES: AppRole[] = [
  'admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
  'head_of_media', 'head_of_operations', 'operations_analyst',
];

/** Does this reader see the whole member record (the database's members_full_read)? */
export function readsMembersInFull(roles: readonly string[], changes: AccessChanges | null | undefined): boolean {
  return roles.some((raw) => {
    const role = normalizeRole(raw as AppRole);
    const change = changes?.[role]?.['people-members'];
    if (change === 'none') return false;
    return MEMBERS_FULL_READ_ROLES.includes(role) || change === 'manage';
  });
}

/**
 * Resolve the effective access level for a set of (normalised) roles on a
 * given resource. Candidate isolation is handled by the caller (useAccess)
 * before this is consulted.
 */
// =====================================================================
// Carve-outs from a wildcard grant.
// ---------------------------------------------------------------------
// A role granted `'*'` needs a way to say "everything EXCEPT". Listing
// the forty-odd subsections an advisor may see, in order to omit four,
// would be a list that silently goes stale the next time a subsection is
// added: the whole point of the wildcard is that it does not.
//
// A denial is scoped to the ROLE that carries it, not to the person. If
// somebody holds two roles and the other one grants the resource, they
// keep it: the deny removes what this role would have given, and nothing
// more. That is what stops an advisor appointment quietly stripping
// access from a president who is also listed as one.
// =====================================================================
const ROLE_DENY: Partial<Record<AppRole, ResourceKey[]>> = {
  // Step 128: an alumnus (a former advisor included) has no semester
  // commitment to confirm: Commitment is a member's page.
  alumni: ['my-commitment'],
  advisor: ['my-commitment'],
};

/** Is this resource explicitly withheld from this role? */
export function isDeniedForRole(role: AppRole, resource: ResourceKey): boolean {
  return ROLE_DENY[normalizeRole(role)]?.includes(resource) ?? false;
}

// =====================================================================
// Pages made of other subsections.
// ---------------------------------------------------------------------
// Social Templates is one page with three tabs, Instagram, LinkedIn and
// Other Resources, and each tab keeps its own row in the matrix: those rows
// are what the Role permissions table shows and what the server enforces.
// The page itself opens for anybody who may open at least one of them, at
// the highest level they hold on any, and each tab then applies its own.
// It grants nothing a role did not already have. CV & Cover Letter, in
// Career, is built the same way from its two tabs.
// =====================================================================
export const COMBINED_RESOURCES: Record<ResourceKey, ResourceKey[]> = {
  'smm-social': ['smm-ig', 'smm-li', 'smm-other'],
  'career-templates': ['career-cv', 'career-cl'],
  // Step 110: Recruiting > Application Setup, from Application Page and Form & Questions.
  'applications-setup': ['applications-website', 'applications-form'],
  // Step 116: Settings > Emails, from Automatic Emails, Sent Emails and the
  // Newsletter's subscribers. Each tab keeps its own row.
  'settings-emails': ['ops-auto-emails', 'settings-sent-emails', 'ops-newsletter'],
};

// =====================================================================
// Pages that share another page's permission (Step 97B).
// ---------------------------------------------------------------------
// My Profile is three pages now: Personal Information keeps the key
// `my-role`, and Membership and Commitment are the same record, the
// member's own, so they open for exactly the roles that open My Profile,
// at the same level. They grant nothing `my-role` does not. Applicants
// are not covered: their access comes from CANDIDATE_RESOURCES alone, and
// their profile stays one page.
// =====================================================================
export const SHARED_RESOURCES: Record<ResourceKey, ResourceKey> = {
  'my-membership': 'my-role',
  'my-commitment': 'my-role',
  // Step 106: Recruiting, Applicant Preview shows the applicant's side of
  // the process with a sample applicant, to every role that can open
  // Candidates Screening, at the same level. It reads nobody's data and
  // saves nothing, so it grants nothing Screening does not.
  'applications-preview': 'applications-screening',
  // Step 125b: Past Rounds no longer shares Screening's permission: it is
  // the President's and the Vice President's page (their own rows), and a
  // candidate's earlier applications reach every reviewer through the
  // candidate's window instead.
  // Step 110: Settings, Sent Emails is the register of what Automatic
  // Emails sent, split onto a page of its own: it opens for the roles that
  // open Automatic Emails, at the same level, and grants nothing more.
  'settings-sent-emails': 'ops-auto-emails',
};

// =====================================================================
// THE PRESIDENT'S CHANGES (Step 124).
// ---------------------------------------------------------------------
// Settings > Role Permissions lets the President and the association
// account change, for a role, the level of a page (src/lib/access/
// role-access.ts says which roles and pages, and how). The changes are
// kept in the database (public.role_access_changes) as the cells that
// differ from this table, which stays the default: with no change saved,
// everything below answers exactly as it did.
//
// A change replaces what THAT ROLE gives on THAT PAGE, wildcard,
// carve-out and baseline included, and nothing else: another role the
// same person holds still gives what it gives. The same rule is applied
// on the server (supabase/functions/_shared/access.ts) and in the
// database (public.ws_role_level), so the menu, the functions and the
// data always agree.
// =====================================================================
export type AccessChanges = Partial<Record<string, Partial<Record<ResourceKey, AccessLevel>>>>;

/** What one role gives on one page, with the President's change if there is one. */
export function roleLevel(raw: AppRole | string, resource: ResourceKey, changes?: AccessChanges | null): AccessLevel {
  const role = normalizeRole(raw as AppRole);
  const changed = changes?.[role]?.[resource];
  if (changed) return changed;
  const grants = DEFAULT_MATRIX[role];
  if (!grants) return 'none';
  // This role contributes nothing at all on a resource it is denied,
  // wildcard included. Another role the same person holds still can.
  if (isDeniedForRole(role, resource)) return 'none';
  let level: AccessLevel = 'none';
  if (grants['*']) level = maxLevel(level, grants['*']);
  if (grants[resource]) level = maxLevel(level, grants[resource]);
  // Baseline view for a role that has at least one grant somewhere.
  if (level === 'none' && BASELINE_RESOURCES.includes(resource) && Object.keys(grants).length > 0) return 'view';
  return level;
}

export function resolveLevel(roles: AppRole[], resource: ResourceKey, changes?: AccessChanges | null): AccessLevel {
  const shared = SHARED_RESOURCES[resource];
  if (shared) {
    // Step 128: a page that follows another's permission can still be
    // withheld from a role (Commitment, from alumni); another role the
    // same person holds still opens it.
    const open = roles.filter((r) => !isDeniedForRole(r, resource));
    return open.length ? resolveLevel(open, shared, changes) : 'none';
  }
  const parts = COMBINED_RESOURCES[resource];
  if (parts) return parts.reduce<AccessLevel>((lvl, part) => maxLevel(lvl, resolveLevel(roles, part, changes)), 'none');
  let level: AccessLevel = 'none';
  for (const raw of roles) level = maxLevel(level, roleLevel(raw, resource, changes));
  return level;
}
