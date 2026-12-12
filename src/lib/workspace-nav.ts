// =====================================================================
// The workspace's navigation model, and the URLs it maps onto.
// ---------------------------------------------------------------------
// This used to live inside `MinervaWorkspace.tsx`, where the active
// section and subsection were two pieces of React state and the address
// bar said `/admin` no matter where you were. Nothing could be linked to,
// nothing could be bookmarked, the back button left the workspace
// entirely, and a reload always landed on the Dashboard.
//
// The structure moves here because it is now shared: the workspace shell
// renders from it, and other pages build links into the workspace with it
// without importing the (very large) workspace module.
//
// TWO KINDS OF NAME, AND THEY ARE DELIBERATELY DIFFERENT.
//
//   `key`:  the INTERNAL identifier. It drives the permission matrix,
//            the render switch, the help system, the search index and the
//            dashboard's shortcuts. Not one of them has changed, and not
//            one of them may: they are load-bearing in a dozen files.
//
//   `slug`: the identifier IN THE URL, and nothing else. It exists so
//            that `/workspace/reports/upload` reads as what it is, rather
//            than `/workspace/reports/reports-upload`.
//
// Keeping them separate is what makes this change safe. The URL is a new
// surface written on top of the existing model; the model itself is
// untouched, so every permission check, every render case and every
// existing caller behaves exactly as it did.
// =====================================================================

import type { ComponentType } from 'react';
import {
  BarChart3, Briefcase, CalendarDays, ClipboardList, FileBarChart2, HelpCircle,
  Image as ImageIcon, LayoutTemplate, Presentation, Settings as SettingsIcon,
  Star, User as UserIcon, Users as UsersIcon,
} from 'lucide-react';
import type { Permissions } from '@/hooks/usePermissions';
import { WORKSPACE_BASE, LEGACY_WORKSPACE_BASE } from '@/lib/workspace-base';

// Re-exported so anything that needs the navigation as well can take both
// from one place; the definitions themselves live in a module with no
// imports, so the eagerly-loaded site chrome can have the strings without
// the tree. See lib/workspace-base.ts.
export { WORKSPACE_BASE, LEGACY_WORKSPACE_BASE } from '@/lib/workspace-base';

export type SubItem = {
  key: string;
  /** The segment this subsection occupies in the URL. Unique in its section. */
  slug: string;
  label: string;
  /** Permission predicate. If omitted, always available to anyone with hasAnyAccess. */
  allowed?: (p: Permissions) => boolean;
  /**
   * Step 116: a page reached from a button on another page rather than from
   * the menu (Upload Report from the Report Archive, Create Event from the
   * Event Archive). It keeps its address, its permission and its help; the
   * menus leave it out and mark `parent` as the page being read.
   */
  hidden?: boolean;
  /** The menu entry marked while a hidden page is open. */
  parent?: string;
};

export type NavSection = {
  key: string;
  /** The segment this section occupies in the URL. Unique across sections. */
  slug: string;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  subItems: SubItem[];
  /**
   * Step 115: the page the section's bare address opens, when it is not the
   * first one. My Profile lists Membership first, while its bare address
   * (/workspace/my-profile, in every "Complete your profile" email and the
   * getting-started list) still opens Personal Information.
   */
  landing?: string;
};

// Workspace navigation. Internal `key`s are intentionally unchanged (they drive
// routing, permissions and render cases); only labels, grouping and order are
// reorganised. NOTE: "Calendar" and "People" are kept even though they were not
// in the requested 10-section list, because removing them would remove real
// functionality (the shared calendar; members/advisors/alumni management).
export const NAV: NavSection[] = [
  {
    key: 'dashboard', slug: 'dashboard', label: 'Dashboard', Icon: BarChart3,
    subItems: [],
  },
  {
    // MY PROFILE HAS THREE PAGES (Step 97B): who you are, your path through
    // the Society, and what you have committed to and signed. The first
    // keeps the key `my-role`, so every link, help entry and shortcut that
    // pointed at My Profile still opens it; the other two share its
    // permission (SHARED_RESOURCES in the access matrix), because all three
    // are the member's own record. Applicants keep their single page
    // (CANDIDATE_NAV below).
    // Step 115: Membership first, the page that welcomes a member back; the
    // menu and the phone's dock open it. The bare address still opens
    // Personal Information (`landing`), where the emails and the
    // getting-started list send a member to complete their details.
    key: 'my-role', slug: 'my-profile', label: 'My Profile', Icon: UserIcon,
    landing: 'my-role',
    subItems: [
      { key: 'my-membership', slug: 'membership', label: 'Membership' },
      { key: 'my-role', slug: 'personal-information', label: 'Personal Information' },
      // Step 128: a member's page; an alumnus has no semester commitment (ROLE_DENY).
      { key: 'my-commitment', slug: 'commitment', label: 'Commitment', allowed: (p) => p.can('my-commitment') },
    ],
  },
  {
    // CAREER: tools for the member's own applications - the association's
    // CV and cover letter templates, LinkedIn guidance, a GPA converter, and
    // two pages announced for the end of the semester. Open to every member
    // role, advisors and alumni; never to applicants. It sits right under
    // My Profile because it is about the member, not about the association.
    key: 'career', slug: 'career', label: 'Career', Icon: Briefcase,
    subItems: [
      // Step 110: in the order a member prepares an application: the
      // documents, the profile, the interview (technical, then the
      // puzzles), the grades and the test, and the tracker last.
      // The CV and the cover letter templates are one page with two tabs,
      // each keeping its own permission; see MERGED_SUBSECTIONS.
      { key: 'career-templates', slug: 'cv-and-cover-letter', label: 'CV & Cover Letter', allowed: (p) => p.can('career-templates') },
      { key: 'career-linkedin', slug: 'linkedin', label: 'LinkedIn', allowed: (p) => p.can('career-linkedin') },
      { key: 'career-ib', slug: 'ib-questions', label: 'IB Questions', allowed: (p) => p.can('career-ib') },
      { key: 'career-brainteasers', slug: 'brainteasers', label: 'Brainteasers', allowed: (p) => p.can('career-brainteasers') },
      { key: 'career-gpa', slug: 'gpa-converter', label: 'GPA Converter', allowed: (p) => p.can('career-gpa') },
      { key: 'career-gmat', slug: 'gmat-resources', label: 'GMAT Resources', allowed: (p) => p.can('career-gmat') },
      { key: 'career-smart', slug: 'smart-tracker', label: 'Smart Tracker', allowed: (p) => p.can('career-smart') },
    ],
  },
  {
    key: 'calendar', slug: 'calendar', label: 'Calendar', Icon: CalendarDays,
    subItems: [],
  },
  {
    key: 'reports', slug: 'reports', label: 'Reports', Icon: FileBarChart2,
    subItems: [
      // Step 116: the archive first; Upload Report is its "Upload report"
      // button (a page of its own, out of the menu), and Division Pages
      // moved to Website, with the rest of what the website shows.
      { key: 'reports-archive', slug: 'archive', label: 'Report Archive', allowed: (p) => p.can('reports-archive') },
      { key: 'reports-templates', slug: 'templates', label: 'Templates & Repositories', allowed: (p) => p.can('reports-templates') },
      { key: 'reports-funds', slug: 'fund-performances', label: 'Fund Performances', allowed: (p) => p.can('reports-funds') },
      { key: 'reports-upload', slug: 'upload', label: 'Upload Report', allowed: (p) => p.can('reports-upload'), hidden: true, parent: 'reports-archive' },
    ],
  },
  {
    // The section is labelled "Recruiting" for members and "My Application"
    // for applicants, so the slug is the one word that is true of both.
    key: 'applications', slug: 'applications', label: 'Recruiting', Icon: ClipboardList,
    subItems: [
      // Step 110: the order a round is worked in. Candidates Screening
      // first (where the Board spends the round), then the interview, the
      // call and the offer; Application Setup (Application Page and Form &
      // Questions, now one page of two tabs: see MERGED_SUBSECTIONS) after
      // the offers; Applicant Preview last.
      { key: 'applications-screening', slug: 'screening', label: 'Candidates Screening', allowed: (p) => p.can('applications-screening') },
      // Step 116: Interview Calendar is Technical Interviews and Phone Calls
      // is Phone Interviews (their keys, and so their permissions, are
      // unchanged; the old addresses open them: RENAMED_PAGES).
      { key: 'applications-interview-calendar', slug: 'technical-interviews', label: 'Technical Interviews', allowed: (p) => p.can('applications-interview-calendar') },
      // Step 97: the call with the President or the Vice President, after the interview.
      { key: 'applications-calls', slug: 'phone-interviews', label: 'Phone Interviews', allowed: (p) => p.can('applications-calls') },
      { key: 'applications-joiners', slug: 'offers', label: 'Offers', allowed: (p) => p.can('applications-joiners') },
      { key: 'applications-setup', slug: 'application-setup', label: 'Application Setup', allowed: (p) => p.can('applications-setup') },
      // Step 106: what an applicant sees and receives, with a sample
      // applicant. It shares the permission of Candidates Screening
      // (SHARED_RESOURCES in the access matrix).
      { key: 'applications-preview', slug: 'applicant-preview', label: 'Applicant Preview', allowed: (p) => p.can('applications-preview') },
      // Step 125b: Past Rounds, the rounds before the website's form (Fall
      // 2023 to Spring 2026), in the menu, for the President, the Vice
      // President and the association account (its own row in the access
      // matrix). Its Step 125 address still opens it (RENAMED_PAGES).
      { key: 'applications-archive', slug: 'past-rounds', label: 'Past Rounds', allowed: (p) => p.can('applications-archive') },
    ],
  },
  {
    key: 'events', slug: 'events', label: 'Events', Icon: Presentation,
    subItems: [
      { key: 'events-mine', slug: 'my-events', label: 'My Events', allowed: (p) => p.can('events-mine') },
      { key: 'events-forms', slug: 'registration-forms', label: 'Registration Forms', allowed: (p) => p.can('events-forms') },
      { key: 'events-attendance', slug: 'attendance', label: 'Attendance', allowed: (p) => p.can('events-attendance') },
      { key: 'events-archive', slug: 'archive', label: 'Event Archive', allowed: (p) => p.can('events-archive') },
      { key: 'events-on-display', slug: 'association-on-display', label: 'Association On Display', allowed: (p) => p.can('events-on-display') },
      // Alumni calls are created here (Step 91): whoever plans them sees the page, on that one type.
      // Step 116: opened from the Event Archive's "New event" button, out of the menu.
      { key: 'events-create', slug: 'create', label: 'Create Event', allowed: (p) => p.can('events-create') || p.can('events-alumni-calls', 'manage'), hidden: true, parent: 'events-archive' },
    ],
  },
  {
    key: 'people', slug: 'people', label: 'People', Icon: UsersIcon,
    subItems: [
      // Step 120: Members, Alumni, Time Machine, Network, as the President asked.
      { key: 'people-members', slug: 'members', label: 'Members', allowed: (p) => p.can('people-members') },
      { key: 'people-alumni', slug: 'alumni', label: 'Alumni', allowed: (p) => p.can('people-alumni') },
      { key: 'people-rosters', slug: 'time-machine', label: 'Time Machine', allowed: (p) => p.can('people-rosters') },
      { key: 'people-network', slug: 'network', label: 'Network Analysis', allowed: (p) => p.can('people-network') },
      // Step 116: Invites moved to Settings, beside Users (MOVED_PAGES).
    ],
  },
  {
    key: 'smm', slug: 'social-media', label: 'Social Media', Icon: ImageIcon,
    subItems: [
      { key: 'smm-editorial', slug: 'editorial-calendar', label: 'Editorial Calendar', allowed: (p) => p.can('smm-editorial') },
      // Instagram, LinkedIn and Other Resources are one page with three
      // tabs. Each tab keeps its own permission; see MERGED_SUBSECTIONS.
      { key: 'smm-social', slug: 'social-templates', label: 'Social Templates', allowed: (p) => p.can('smm-social') },
      { key: 'smm-graphics', slug: 'graphics', label: 'MIMS Graphics', allowed: (p) => p.can('smm-graphics') },
      { key: 'smm-brand', slug: 'design-system', label: 'Design System', allowed: (p) => p.can('smm-brand') },
      { key: 'smm-ads', slug: 'ads-and-spending', label: 'Ads & Spending', allowed: (p) => p.can('smm-ads') },
    ],
  },
  {
    key: 'operations', slug: 'operations', label: 'Operations', Icon: Star,
    subItems: [
      { key: 'ops-fee', slug: 'membership-fees', label: 'Membership Fees', allowed: (p) => p.can('ops-fee') },
      { key: 'ops-treasury', slug: 'treasury', label: 'Treasury', allowed: (p) => p.can('ops-treasury') },
      { key: 'ops-forms', slug: 'forms', label: 'Forms', allowed: (p) => p.can('ops-forms') },
      { key: 'ops-external', slug: 'external-relations', label: 'External Relations', allowed: (p) => p.can('ops-external') },
      { key: 'ops-docs', slug: 'statute-and-documents', label: 'Statute & Documents', allowed: (p) => p.can('ops-docs') },
    ],
  },

  {
    key: 'website', slug: 'website', label: 'Website', Icon: LayoutTemplate,
    subItems: [
      { key: 'website-pages', slug: 'pages', label: 'Pages', allowed: (p) => p.can('website-pages') },
      // Step 116: from Reports; its key and permission are unchanged.
      { key: 'reports-divisions', slug: 'division-pages', label: 'Division Pages', allowed: (p) => p.can('reports-divisions') },
      { key: 'website-readings', slug: 'readings', label: 'Readings', allowed: (p) => p.can('website-readings') },
      { key: 'website-testimonials', slug: 'testimonials', label: 'Testimonials', allowed: (p) => p.can('website-testimonials') },
      // Step 105: the agreements with other student associations.
      { key: 'website-partnerships', slug: 'partnerships', label: 'Partnerships', allowed: (p) => p.can('website-partnerships') },
      { key: 'website-history', slug: 'history', label: 'History', allowed: (p) => p.can('website-history') },
      { key: 'website-faqs', slug: 'faqs', label: 'FAQs', allowed: (p) => p.can('website-faqs') },
      // Step 116: the newsletter's subscribers are a tab of Settings > Emails.
    ],
  },

  {
    key: 'settings', slug: 'settings', label: 'Settings', Icon: SettingsIcon,
    subItems: [
      { key: 'settings-users', slug: 'users', label: 'Users', allowed: (p) => p.can('settings-users') },
      // Step 116: from People; adding a person's account belongs with Users.
      { key: 'people-invites', slug: 'invites', label: 'Invites', allowed: (p) => p.can('people-invites') },
      { key: 'settings-roles', slug: 'role-permissions', label: 'Role Permissions', allowed: (p) => p.can('settings-roles') },
      { key: 'settings-activity', slug: 'activity-log', label: 'Activity Log', allowed: (p) => p.can('settings-activity') },
      // Step 116: ONE page for the emails, in three tabs: Automatic Emails
      // (Step 110, from Website), Sent Emails (Step 110) and Newsletter
      // Subscribers (the Newsletter page, from Website). Each tab keeps its
      // own key and permission (MERGED_SUBSECTIONS, COMBINED_RESOURCES).
      { key: 'settings-emails', slug: 'emails', label: 'Emails', allowed: (p) => p.can('settings-emails') },
      { key: 'settings-certificates', slug: 'certificates', label: 'Certificates', allowed: (p) => p.can('settings-certificates') },
      // Step 97: the one-association declaration and the semester commitment.
      { key: 'settings-declarations', slug: 'declarations', label: 'Declarations', allowed: (p) => p.can('settings-declarations') },
      // Step 131: the scheduled jobs, the emails and the errors people met, to read.
      { key: 'settings-health', slug: 'system-health', label: 'System health', allowed: (p) => p.can('settings-health') },
    ],
  },
  {
    key: 'welcome', slug: 'how-to-use', label: 'How To Use', Icon: HelpCircle,
    subItems: [],
  },
];

// =====================================================================
// SUBSECTIONS THAT BECAME TABS.
// ---------------------------------------------------------------------
// Instagram, LinkedIn and Other Resources were three subsections of Social
// Media; they are now the three tabs of Social Templates. In Career, the
// CV Template and the Cover Letter Template are the two tabs of CV & Cover
// Letter (Step 89). Their keys stay,
// because they are what the access matrix, the server, the search index
// and the Role permissions table speak in, and their old addresses stay,
// because they have been bookmarked and sent. Both lead to the new page
// with the right tab open.
// =====================================================================
export interface MergedSubsection {
  /** The page that now holds it. */
  key: string;
  /** Its tab on that page, as written in `?tab=`. */
  tab: string;
  /** The section it lived in, and its old URL segment. */
  sectionKey: string;
  slug: string;
  label: string;
}

export const MERGED_SUBSECTIONS: Record<string, MergedSubsection> = {
  'smm-ig': { key: 'smm-social', tab: 'instagram', sectionKey: 'smm', slug: 'instagram', label: 'Instagram' },
  'smm-li': { key: 'smm-social', tab: 'linkedin', sectionKey: 'smm', slug: 'linkedin', label: 'LinkedIn' },
  'smm-other': { key: 'smm-social', tab: 'other-resources', sectionKey: 'smm', slug: 'other-resources', label: 'Other Resources' },
  'career-cv': { key: 'career-templates', tab: 'cv', sectionKey: 'career', slug: 'cv-template', label: 'CV' },
  'career-cl': { key: 'career-templates', tab: 'cover-letter', sectionKey: 'career', slug: 'cover-letter-template', label: 'Cover letter' },
  // Step 110: Application Page and Form & Questions are the two tabs of
  // Recruiting > Application Setup; their old addresses open their tab.
  'applications-website': { key: 'applications-setup', tab: 'dates-and-divisions', sectionKey: 'applications', slug: 'application-page', label: 'Dates and divisions' },
  'applications-form': { key: 'applications-setup', tab: 'questions', sectionKey: 'applications', slug: 'form', label: 'Division questions' },
  // Step 116: Settings > Emails, three tabs. Their old addresses open their
  // tab: Settings' own two here, the Newsletter's (in Website) through
  // MOVED_PAGES.
  'ops-auto-emails': { key: 'settings-emails', tab: 'automatic', sectionKey: 'settings', slug: 'automatic-emails', label: 'Automatic Emails' },
  'settings-sent-emails': { key: 'settings-emails', tab: 'sent', sectionKey: 'settings', slug: 'sent-emails', label: 'Sent Emails' },
  'ops-newsletter': { key: 'settings-emails', tab: 'subscribers', sectionKey: 'settings', slug: 'newsletter-subscribers', label: 'Newsletter Subscribers' },
};

/**
 * Addresses a page had before it was renamed: section key, old segment,
 * new page key. Brand & Social (Instagram, LinkedIn and the Design System)
 * became Social Templates (Instagram, LinkedIn and Other Resources) with the
 * Design System on its own; its address still opens Social Templates, and
 * the workspace sends `?tab=design-system` on to the Design System page.
 */
const RENAMED_PAGES: { sectionKey: string; slug: string; key: string; query?: string }[] = [
  { sectionKey: 'smm', slug: 'brand-and-social', key: 'smm-social' },
  // Step 84 called it Social Template, singular.
  { sectionKey: 'smm', slug: 'social-template', key: 'smm-social' },
  // Internal Forms became Forms when forms opened to guests (Step 89).
  { sectionKey: 'operations', slug: 'internal-forms', key: 'ops-forms' },
  // Alumni Calls became a type of event (Step 91): its address opens the
  // Event Archive showing alumni calls only.
  { sectionKey: 'events', slug: 'alumni-calls', key: 'events-archive', query: 'type=alumni_call' },
  // Settings > Mobile View was removed in Step 110: its rule is told in the
  // help of Role Permissions, where an old link to it now opens.
  { sectionKey: 'settings', slug: 'mobile-view', key: 'settings-roles' },
  // Rosters became the Time Machine (Step 94B); its key is unchanged.
  { sectionKey: 'people', slug: 'rosters', key: 'people-rosters' },
  // Step 116: Interview Calendar and Phone Calls, renamed.
  { sectionKey: 'applications', slug: 'interview-calendar', key: 'applications-interview-calendar' },
  { sectionKey: 'applications', slug: 'phone-calls', key: 'applications-calls' },
  // Step 125b: Earlier Rounds became Past Rounds; its key is unchanged.
  { sectionKey: 'applications', slug: 'earlier-rounds', key: 'applications-archive' },
];

/**
 * Pages that moved to ANOTHER SECTION (Step 110): their old address opens
 * them where they are now. Automatic Emails moved from Website to Settings.
 */
const MOVED_PAGES: { fromSection: string; slug: string; sectionKey: string; key: string }[] = [
  { fromSection: 'website', slug: 'automatic-emails', sectionKey: 'settings', key: 'ops-auto-emails' },
  // Step 116.
  { fromSection: 'website', slug: 'newsletter', sectionKey: 'settings', key: 'ops-newsletter' },
  { fromSection: 'people', slug: 'invites', sectionKey: 'settings', key: 'people-invites' },
  { fromSection: 'reports', slug: 'division-pages', sectionKey: 'website', key: 'reports-divisions' },
];

type MenuEntry = { key: string; hidden?: boolean; parent?: string };

/** Step 116: the entries a menu shows (a hidden page is opened from a button). */
export function menuItems<T extends MenuEntry>(section: { subItems: T[] } | null | undefined): T[] {
  return (section?.subItems ?? []).filter((si) => !si.hidden);
}

/**
 * Is this menu entry the page being read? A hidden page marks the entry
 * it is opened from (Upload Report marks Report Archive).
 */
export function isMenuItemActive(section: { subItems: MenuEntry[] } | null | undefined, item: MenuEntry, activeSubKey: string | null): boolean {
  if (item.key === activeSubKey) return true;
  const open = section?.subItems.find((si) => si.key === activeSubKey);
  return !!open?.hidden && open.parent === item.key;
}

/** The tabs of a merged page, in order: `{ tab, resource }`. */
export function tabsOf(pageKey: string): { tab: string; resource: string; label: string }[] {
  return Object.entries(MERGED_SUBSECTIONS)
    .filter(([, m]) => m.key === pageKey)
    .map(([resource, m]) => ({ tab: m.tab, resource, label: m.label }));
}

/** The resource key behind a tab of a merged page, or null. */
export function resourceForTab(pageKey: string, tab: string | null | undefined): string | null {
  return tabsOf(pageKey).find((t) => t.tab === tab)?.resource ?? null;
}

export function filterNav(permissions: Permissions): NavSection[] {
  return NAV
    .map((s) => ({ ...s, subItems: s.subItems.filter((si) => !si.allowed || si.allowed(permissions)) }))
    .filter((s) => s.key === 'my-role' || s.key === 'welcome' || s.key === 'dashboard' || s.key === 'calendar' || s.subItems.length > 0);
}

// Candidates are hard-isolated: they may only ever reach their own profile and
// their application status. This is enforced here, plus by the render guard in
// the workspace, plus by row-level security in the database (defence in depth).
// The candidate's whole workspace. It exists ONLY here: none of these keys
// appears in the member navigation, and `applications-faqs` is granted only by
// CANDIDATE_RESOURCES, so no member role can view it however it is reached.
export const CANDIDATE_NAV: NavSection[] = [
  { key: 'my-role', slug: 'my-profile', label: 'My Profile', Icon: UserIcon, subItems: [] },
  {
    key: 'applications', slug: 'applications', label: 'My Application', Icon: ClipboardList,
    subItems: [
      { key: 'applications-status', slug: 'status', label: 'Status' },
      { key: 'applications-interview', slug: 'interview', label: 'Interview' },
      // Step 97: after the interview, before the offer.
      { key: 'applications-call', slug: 'phone-call', label: 'Phone Call' },
      { key: 'applications-offer', slug: 'offer', label: 'Offer' },
    ],
  },
  { key: 'applications-faqs', slug: 'faqs', label: 'FAQs', Icon: HelpCircle, subItems: [] },
];

// =====================================================================
// A NAVIGATION THAT FOLLOWS THE APPLICATION.
// ---------------------------------------------------------------------
// An applicant used to be shown "Interview Calendar" from the moment
// they submitted the form, and it said, for most of the process, that
// they had not been invited yet. A permanent link to an empty page is a
// question the applicant keeps asking and the workspace keeps declining
// to answer, and it made the rail look like a form with a section left
// blank rather than a journey with stages still to come.
//
// The two conditional sections now appear when they have content:
//
//   Interview - once a division has invited them; it holds the booking,
//               the confirmed slot and the rules around it.
//   Offer     - once an offer has actually been sent; it holds the
//               offer, the deadline and the accept/decline decision.
//
// Status and FAQs are unconditional, because both say something useful
// from the first day. `my-role` is unconditional for the same reason.
//
// THE FILTER IS NOT A PERMISSION. Access is decided by
// CANDIDATE_RESOURCES in the access matrix and again by row-level
// security; this only decides what is worth OFFERING. An applicant who
// types the Offer address before an offer exists is told the page has
// nothing on it yet, which is true, rather than that they may not open
// it, which would not be.
// =====================================================================

export interface CandidateJourney {
  /** A division has invited this applicant to interview. */
  invited: boolean;
  /** Step 97: the President or the Vice President has invited them to a phone call. */
  called?: boolean;
  /** An offer has been sent to this applicant. */
  offered: boolean;
}

export function candidateNav(journey: CandidateJourney): NavSection[] {
  return CANDIDATE_NAV.map((section) => {
    if (section.key !== 'applications') return section;
    return {
      ...section,
      subItems: section.subItems.filter((si) => {
        if (si.key === 'applications-interview') return journey.invited;
        if (si.key === 'applications-call') return !!journey.called;
        if (si.key === 'applications-offer') return journey.offered;
        return true;
      }),
    };
  });
}

// =====================================================================
// URLs
// =====================================================================

/**
 * Every section and subsection that EXISTS, regardless of who may see it.
 *
 * Both navigations are merged, because existence is a global fact while
 * permission is a per-role one. That distinction is the whole reason a
 * reader who follows a link to a section they cannot open is told "not
 * available for your role" rather than "no such page": the first is true
 * and useful, the second would be a lie.
 */
const ALL_SECTIONS: NavSection[] = (() => {
  const merged: NavSection[] = [...NAV];
  for (const c of CANDIDATE_NAV) {
    const existing = merged.find((s) => s.key === c.key);
    if (!existing) { merged.push(c); continue; }
    // Same section, extra subsections (the applicant's Status page).
    const subs = [...existing.subItems];
    for (const si of c.subItems) if (!subs.some((x) => x.key === si.key)) subs.push(si);
    merged[merged.indexOf(existing)] = { ...existing, subItems: subs };
  }
  return merged;
})();

/** key -> the section that owns it, across both navigations. */
const SECTION_BY_KEY = new Map(ALL_SECTIONS.map((s) => [s.key, s]));
/** subsection key -> its owning section, across both navigations. */
const SECTION_BY_SUB_KEY = new Map<string, NavSection>();
for (const s of ALL_SECTIONS) for (const si of s.subItems) if (!SECTION_BY_SUB_KEY.has(si.key)) SECTION_BY_SUB_KEY.set(si.key, s);

/**
 * The canonical URL for a section, and optionally one of its subsections.
 *
 * Falls back to the key when a slug is somehow missing, so a mistake here
 * produces an ugly URL rather than a broken one.
 */
export function workspacePath(sectionKey: string, subKey?: string | null): string {
  const merged = subKey ? MERGED_SUBSECTIONS[subKey] : undefined;
  if (merged) return `${workspacePath(merged.sectionKey, merged.key)}?tab=${merged.tab}`;
  // Step 116: a page that moved section is found where it is now, whatever
  // section a caller names (Invites, now in Settings; Division Pages, now
  // in Website).
  const owner = subKey ? SECTION_BY_SUB_KEY.get(subKey) : undefined;
  if (owner && owner.key !== sectionKey && !SECTION_BY_KEY.get(sectionKey)?.subItems.some((si) => si.key === subKey)) {
    return workspacePath(owner.key, subKey);
  }
  const section = SECTION_BY_KEY.get(sectionKey);
  const sectionSlug = section?.slug ?? sectionKey;
  if (!subKey) return `${WORKSPACE_BASE}/${sectionSlug}`;
  const sub = section?.subItems.find((si) => si.key === subKey);
  return `${WORKSPACE_BASE}/${sectionSlug}/${sub?.slug ?? subKey}`;
}

/**
 * The canonical URL for a target expressed the way the OLD query string
 * expressed it: a section, a subsection, or a subsection alone. Used by the
 * `/admin` compatibility route, which still has to understand
 * `?section=…&sub=…` links sent out in emails months ago.
 */
export function workspacePathForKeys(sectionKey?: string | null, subKey?: string | null): string {
  if (subKey && MERGED_SUBSECTIONS[subKey]) return workspacePath(MERGED_SUBSECTIONS[subKey].sectionKey, subKey);
  if (subKey) {
    const owner = SECTION_BY_SUB_KEY.get(subKey);
    if (owner) return workspacePath(owner.key, subKey);
  }
  if (sectionKey && SECTION_BY_KEY.has(sectionKey)) return workspacePath(sectionKey, subKey ?? null);
  return WORKSPACE_BASE;
}

/**
 * The two path segments after the workspace base, if any.
 *
 * Deliberately forgiving in three ways, because these are addresses people
 * type, paste and forward: a trailing slash is ignored, anything beyond the
 * second segment is ignored (and the canonicalising redirect then tidies the
 * address bar), and case is folded, so a link capitalised by a mail client
 * or a chat app still opens the page it names.
 */
export function parseWorkspaceUrl(pathname: string): { sectionSlug: string | null; subSlug: string | null } {
  const clean = pathname.replace(/\/+$/, '');
  for (const base of [WORKSPACE_BASE, LEGACY_WORKSPACE_BASE]) {
    if (clean === base) return { sectionSlug: null, subSlug: null };
    if (clean.startsWith(`${base}/`)) {
      const [sectionSlug, subSlug] = clean.slice(base.length + 1).split('/');
      return {
        sectionSlug: sectionSlug ? sectionSlug.toLowerCase() : null,
        subSlug: subSlug ? subSlug.toLowerCase() : null,
      };
    }
  }
  return { sectionSlug: null, subSlug: null };
}

export type WorkspaceResolution =
  /** The viewer may open this, and here is what to render. `tab` is set
   *  when an old address named what is now a tab of a merged page. */
  | { status: 'ok'; sectionKey: string; subKey: string | null; tab?: string; query?: string }
  /** It exists, but not for this role. `label` names it, for the notice. */
  | { status: 'forbidden'; label: string }
  /** No such section or subsection, for anybody. */
  | { status: 'unknown' }
  /** The URL names nothing at all: bare `/workspace`. */
  | { status: 'empty' };

/**
 * Resolve a URL against the navigation THIS VIEWER HAS.
 *
 * The order of the checks is the point. A slug is looked up first in the
 * viewer's own navigation, which is already permission-filtered; only if it
 * is missing there is it looked up in the complete set, and finding it there
 * is exactly what "exists but not for you" means. Nothing about the
 * permission model is re-implemented here - `visibleNav` has already applied
 * it - so this can never grant access the navigation would not.
 */
export function resolveWorkspaceTarget(
  visibleNav: NavSection[],
  sectionSlug: string | null,
  subSlug: string | null,
): WorkspaceResolution {
  if (!sectionSlug) return { status: 'empty' };

  // A page that moved to another section, by its old address.
  const moved = MOVED_PAGES.find((m) => m.fromSection === sectionSlug && m.slug === subSlug);
  if (moved) {
    const home = visibleNav.find((s) => s.key === moved.sectionKey);
    // Step 116: a page that moved AND became a tab opens on its tab.
    const asTab = MERGED_SUBSECTIONS[moved.key];
    if (asTab) {
      const page = home?.subItems.find((si) => si.key === asTab.key);
      if (home && page) return { status: 'ok', sectionKey: home.key, subKey: page.key, tab: asTab.tab };
      return { status: 'forbidden', label: asTab.label };
    }
    const page = home?.subItems.find((si) => si.key === moved.key);
    if (home && page) return { status: 'ok', sectionKey: home.key, subKey: page.key };
    const label = ALL_SECTIONS.find((s) => s.key === moved.sectionKey)?.subItems.find((si) => si.key === moved.key)?.label ?? subSlug ?? '';
    return { status: 'forbidden', label };
  }

  const section = visibleNav.find((s) => s.slug === sectionSlug);
  if (section) {
    if (!subSlug) {
      const landing = section.landing ? section.subItems.find((si) => si.key === section.landing) : undefined;
      return { status: 'ok', sectionKey: section.key, subKey: (landing ?? section.subItems[0])?.key ?? null };
    }
    const sub = section.subItems.find((si) => si.slug === subSlug);
    if (sub) return { status: 'ok', sectionKey: section.key, subKey: sub.key };
    // A page's address from before it was renamed.
    const renamed = RENAMED_PAGES.find((r) => r.sectionKey === section.key && r.slug === subSlug);
    const renamedPage = renamed ? section.subItems.find((si) => si.key === renamed.key) : undefined;
    if (renamedPage) return { status: 'ok', sectionKey: section.key, subKey: renamedPage.key, ...(renamed?.query ? { query: renamed.query } : {}) };
    if (renamed) {
      const label = ALL_SECTIONS.find((s) => s.key === section.key)?.subItems.find((si) => si.key === renamed.key)?.label ?? subSlug;
      return { status: 'forbidden', label: `${section.label} / ${label}` };
    }
    // An old address of what is now a tab: open the page on that tab.
    const merged = Object.values(MERGED_SUBSECTIONS).find((m) => m.sectionKey === section.key && m.slug === subSlug);
    if (merged) {
      const page = section.subItems.find((si) => si.key === merged.key);
      if (page) return { status: 'ok', sectionKey: section.key, subKey: page.key, tab: merged.tab };
      return { status: 'forbidden', label: `${section.label} / ${merged.label}` };
    }
    // The section is open to this viewer; the subsection inside it is not.
    const full = ALL_SECTIONS.find((s) => s.slug === sectionSlug);
    const known = full?.subItems.find((si) => si.slug === subSlug);
    return known ? { status: 'forbidden', label: `${section.label} / ${known.label}` } : { status: 'unknown' };
  }

  const full = ALL_SECTIONS.find((s) => s.slug === sectionSlug);
  if (!full) return { status: 'unknown' };
  if (!subSlug) return { status: 'forbidden', label: full.label };
  const renamedHere = RENAMED_PAGES.find((r) => r.sectionKey === full.key && r.slug === subSlug);
  const renamedLabel = renamedHere ? full.subItems.find((si) => si.key === renamedHere.key)?.label : undefined;
  if (renamedLabel) return { status: 'forbidden', label: `${full.label} / ${renamedLabel}` };
  const mergedHere = Object.values(MERGED_SUBSECTIONS).find((m) => m.sectionKey === full.key && m.slug === subSlug);
  if (mergedHere) return { status: 'forbidden', label: `${full.label} / ${mergedHere.label}` };
  const known = full.subItems.find((si) => si.slug === subSlug);
  return known
    ? { status: 'forbidden', label: `${full.label} / ${known.label}` }
    : { status: 'forbidden', label: full.label };
}

// Slugs are the URL, so a duplicate would silently make one page
// unreachable. This runs once, in development only, and is dropped from the
// production bundle along with the `import.meta.env.DEV` branch.
if (import.meta.env.DEV) {
  const sectionSlugs = ALL_SECTIONS.map((s) => s.slug);
  const dupSection = sectionSlugs.filter((s, i) => sectionSlugs.indexOf(s) !== i);
  if (dupSection.length) console.error('[workspace-nav] duplicate section slugs:', dupSection);
  for (const s of ALL_SECTIONS) {
    const subs = s.subItems.map((si) => si.slug);
    const dup = subs.filter((x, i) => subs.indexOf(x) !== i);
    if (dup.length) console.error(`[workspace-nav] duplicate sub slugs in "${s.slug}":`, dup);
  }
}
