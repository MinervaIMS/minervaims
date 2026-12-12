// =====================================================================
// THE MOBILE RULE, AND THERE IS ONLY ONE.
// ---------------------------------------------------------------------
// WHERE IT STANDS NOW (Step 130, so this note and the list below agree):
// every page of the workspace opens on a phone; every page listed in
// MOBILE_FULL_SUBSECTIONS can also be changed from one, as the reader's
// role allows; the Dashboard and the Calendar are read only on a phone;
// and a page added tomorrow starts read only until it has been checked at
// 360 and 390 pixels wide for every role that opens it. The history below
// is how it got here: it began as "nothing can be changed on a phone" and
// was opened page by page in Step 98.
//
// This used to be a table with a line per subsection and three possible
// answers: 'full' (works as on a computer), 'view' (opens, read-only) and
// 'no' (listed in the navigation but refused, with a card explaining that
// it needs a desktop). Nineteen subsections were on 'no', which meant a
// member who happened to be away from their computer could not so much as
// LOOK at the recruiting pipeline, the treasury, the user list or the
// activity log. Reading is not the risky half of any of those pages.
//
// So the table is gone and the answer is the same everywhere:
//
//   * WHAT YOU MAY OPEN is decided by your role, exactly as on the
//     desktop. This rule adds nothing and takes nothing away there: a
//     page your role cannot see stays invisible on a phone too.
//   * WHAT YOU MAY DO on a phone is: read. Every write is withheld,
//     for every role, on every page, including the President's.
//
// IT IS A CAP AND NEVER A GRANT. It can only ever lower an access level
// (`useAccess` reduces 'edit' and 'manage' to 'view' below the desktop
// breakpoint); it can never raise one. That is what makes "role
// permissions still apply, and editing is never allowed" a single
// sentence rather than two rules that could disagree.
//
// A subsection added tomorrow is covered without being listed, because
// there is no list left to forget it in.
//
// ---------------------------------------------------------------------
// ONE EXCEPTION, AND IT IS THE PAGE THE RULE WAS ALWAYS WRONG ABOUT.
//
// TAKING ATTENDANCE IS A PHONE TASK. It is done standing at a door with
// a queue in front of you, ticking people off as they arrive and adding
// the ones who turned up without registering. There is no desktop at the
// door. "Read-only on mobile" meant the one job that cannot be done at a
// computer was the one job the workspace would not let you do away from
// one, and the association took the register on paper instead and typed
// it up afterwards.
//
// So `events-attendance` is 'full'. Everything else is unchanged, and the
// exception is narrow on purpose: it is a list of one, in one place, and
// a page is added to it only when it is genuinely done away from a desk.
//
// THE GPA CONVERTER IS THE SECOND, for a different reason: what it saves
// is the member's OWN averages, in rows only they can reach, not anything
// of the association's. Working out "what do I need in the next exam" is
// done on the way out of one, and a phone that could compute an average
// but not keep it would be the rule getting in the way of nothing.
//
// BRAINTEASERS IS THE THIRD, for the same reason as the GPA Converter:
// marking a question solved, flagging it or writing a note changes only
// the member's own training record, and a brainteaser is exactly the kind
// of thing done on a phone between lectures.
//
// THE SEMESTER COMMITMENT IS THE FOURTH (Step 97B). Its request arrives
// by email, and the email is most often opened on a phone; answering it
// signs the member's own commitment and changes nothing of anybody
// else's. The rest of My Profile (the phone number, the LinkedIn link,
// the picture) stays read-only on a phone, as before.
//
// STEP 98: EVERYTHING, PAGE BY PAGE. The association has decided that
// every page should work on a phone. Each Step 98 batch makes its pages
// work at 360 and 390 px wide, checks them for every role, and only then
// adds them to the list below; the last batch replaces the list with
// "every page". Until a page is on the list it stays read-only on a phone
// and says so, rather than offering controls that do not fit the screen.
// Batch 1 adds the rest of My Profile: Personal Information and
// Membership (the phone number, the LinkedIn link, the picture and the
// membership certificate are the member's own). Batch 2 adds the six
// Recruiting pages of the Board and the divisions: their registers become
// cards on a phone and their filters a sheet. Batch 3 adds the rest of
// Events: My Events, Create Event, Registration Forms, the Event Archive and
// Association on Display. Batch 4 adds People (Members, the Time Machine,
// Alumni, Invites) and Settings (Users, Role Permissions, the
// Activity Log, Certificates, Declarations). Batch 5 adds Reports (Upload
// Report, the Report Archive, Templates & Repositories, Fund Performances,
// Division Pages) and the rest of Career; the CV and the cover letter keep
// a permission each, so both tab keys are listed with their page.
// Batch 6 adds Social Media (Editorial Calendar, Social Templates and its
// three tabs, MIMS Graphics, Design System, Ads & Spending) and Operations
// (Membership Fees, Treasury, Forms, External Relations, Statute &
// Documents): the forms members and guests fill in are not these pages and
// do not change. Batch 7 adds the Website pages (Pages, Readings,
// Testimonials, History, FAQs, Newsletter, Automatic Emails) and How To Use,
// and with them every page of the workspace is on the list.
//
// TWO PAGES ARE LEFT AS THEY WERE APPROVED: the Dashboard and the Calendar
// stay read only on a phone (since Step 106 without a ribbon), because Step 98 changes
// nothing on them. Opening them for editing on a phone is the Board's call,
// and would be one line here.
//
// A PAGE ADDED TOMORROW starts read only on a phone, which is why the rule
// below stays 'view': it joins the list once it has been checked at 360
// and 390 px wide for every role that opens it (AGENTS.md).
//
// THE ROLE STILL DECIDES. This is still a cap and still never a grant:
// 'full' means the mobile cap does not lower the level, not that anybody
// gets one. A reader with 'view' on Attendance still only reads it, on a
// phone exactly as on a computer, and the edge function checks again.
// =====================================================================

/**
 * What a subsection offers on a phone.
 *
 * `'view'` for everything except the subsections listed below, which are
 * done away from a desk and keep their writes on a phone.
 */
export type MobilePolicy = 'full' | 'view';

/** The rule, for every subsection there is and every one still to come. */
export const MOBILE_POLICY: MobilePolicy = 'view';

/**
 * The subsections that are done away from a desk, and so keep their
 * writes on a phone. See the exception above before adding to it.
 */
export const MOBILE_FULL_SUBSECTIONS = new Set<string>([
  'events-attendance', 'career-gpa', 'career-brainteasers',
  // My Profile, all three pages (Step 97B: Commitment; Step 98: the other two).
  'my-role', 'my-membership', 'my-commitment',
  // Recruiting, every page the Board and the divisions work in (Step 98,
  // Batch 2). The candidate window they open is unchanged.
  'applications-website', 'applications-screening', 'applications-interview-calendar',
  'applications-calls', 'applications-joiners', 'applications-form',
  // Step 110: the page that now holds Application Page and Form & Questions.
  'applications-setup',
  // Step 106: Applicant Preview, checked at 360 and 390 pixels for every
  // role that opens it (it saves nothing, so nothing on it is withheld).
  'applications-preview',
  // Step 125: Past Rounds (Earlier Rounds until Step 125b), checked at 360
  // and 390 pixels: on a phone it reads, checks against the register and
  // deletes; importing is a computer's (folders of documents).
  'applications-archive',
  // Events, every page (Step 98, Batch 3). Attendance was already here.
  'events-mine', 'events-create', 'events-forms', 'events-archive', 'events-on-display',
  // The alumni calls a Head of Division creates and edits from Events keep
  // a permission of their own; listed with Events (Step 98, Batch 4).
  'events-alumni-calls',
  // People and Settings (Step 98, Batch 4).
  'people-members', 'people-rosters', 'people-alumni', 'people-invites',
  // Step 111: People > Network, checked at 360 and 390 pixels for the
  // President, an alumnus, a head of division and an advisor.
  'people-network',
  'settings-users', 'settings-roles', 'settings-activity', 'settings-certificates', 'settings-declarations',
  // Step 131: Settings, System health (read only; checked at 360 and 390
  // pixels for the four roles that open it).
  'settings-health',
  // Reports and the rest of Career (Step 98, Batch 5). GPA Converter and
  // Brainteasers were already here.
  'reports-upload', 'reports-archive', 'reports-templates', 'reports-funds', 'reports-divisions',
  'career-templates', 'career-cv', 'career-cl', 'career-linkedin', 'career-smart', 'career-gmat', 'career-ib',
  // Social Media and Operations (Step 98, Batch 6). Social Templates keeps a
  // permission per tab, so the three tab keys are listed with their page.
  'smm-editorial', 'smm-social', 'smm-ig', 'smm-li', 'smm-other', 'smm-graphics', 'smm-brand', 'smm-ads',
  'ops-fee', 'ops-treasury', 'ops-forms', 'ops-external', 'ops-docs',
  // The Website pages and How To Use (Step 98, Batch 7).
  'website-pages', 'website-readings', 'website-testimonials', 'website-history', 'website-faqs',
  'ops-newsletter', 'ops-auto-emails', 'welcome',
  // Step 110: Settings, Sent Emails (the register, from Automatic Emails).
  'settings-sent-emails',
  // Step 116: Settings > Emails, the page that holds the three tabs above
  // (Automatic Emails, Sent Emails, Newsletter Subscribers), each already full.
  'settings-emails',
  // Website > Partnerships (Step 105), built with the kit and checked at
  // 360 and 390 pixels for the roles that manage it.
  'website-partnerships',
]);

/** What the given subsection offers on a phone. */
export function mobilePolicyFor(key?: string | null): MobilePolicy {
  return key && MOBILE_FULL_SUBSECTIONS.has(key) ? 'full' : MOBILE_POLICY;
}
