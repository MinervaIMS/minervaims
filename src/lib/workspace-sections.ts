import type { ResourceKey } from '@/lib/access/matrix';

// =====================================================================
// The workspace's subsections, as the two Settings tables list them.
// ---------------------------------------------------------------------
// Role permissions and Mobile view describe the same set of pages along
// two different axes - who may open each one, and what each one does on
// a phone - so they read one list rather than each keeping their own.
// The order mirrors the workspace navigation.
//
// It is deliberately NOT derived from `workspace-nav`. That list is what
// a given role can SEE; this one is every subsection that exists,
// including the two applicant-facing pages that appear in no member's
// navigation and which these tables exist to explain.
// =====================================================================

export interface WorkspaceSectionMap { section: string; items: { key: ResourceKey; label: string }[] }

// EXPORTED, because two tables now read it: this one and Settings > Mobile
// View. One list means the two can never disagree about which subsections
// exist, what they are called, or the order they come in.
export const SECTIONS: WorkspaceSectionMap[] = [
  { section: 'General', items: [
    // My Profile's three pages (Step 97B). The applicant's profile is the
    // first row: it is one page for them, read-only.
    { key: 'my-role', label: 'My profile: Personal information' }, { key: 'my-membership', label: 'My profile: Membership' },
    { key: 'my-commitment', label: 'My profile: Commitment' }, { key: 'dashboard', label: 'Dashboard' },
    { key: 'welcome', label: 'How to use' }, { key: 'calendar', label: 'Calendar' } ] },
  { section: 'Career', items: [
    { key: 'career-smart', label: 'Smart Tracker' }, { key: 'career-cv', label: 'CV & Cover Letter: CV tab' }, { key: 'career-cl', label: 'CV & Cover Letter: Cover letter tab' },
    { key: 'career-linkedin', label: 'LinkedIn' }, { key: 'career-gpa', label: 'GPA converter' },
    { key: 'career-brainteasers', label: 'Brainteasers' },
    { key: 'career-gmat', label: 'GMAT resources' }, { key: 'career-ib', label: 'IB questions' } ] },
  { section: 'Reports', items: [
    // Step 116: Upload report is the Report archive's button; Division pages moved to Website.
    { key: 'reports-archive', label: 'Report archive' }, { key: 'reports-upload', label: 'Upload report (button on the Report archive)' },
    { key: 'reports-templates', label: 'Templates & repositories' }, { key: 'reports-funds', label: 'Fund performances' } ] },
  { section: 'Recruiting', items: [
    { key: 'applications-screening', label: 'Candidates screening' },
    // Step 116: renamed from Interview calendar and Phone calls.
    { key: 'applications-interview-calendar', label: 'Technical interviews' }, { key: 'applications-calls', label: 'Phone interviews' },
    { key: 'applications-joiners', label: 'Offers' },
    // Step 110: one page, Application Setup, whose two tabs keep a row each.
    { key: 'applications-website', label: 'Application setup: Dates and divisions tab' },
    { key: 'applications-form', label: 'Application setup: Division questions tab' },
    // Step 106: the applicant's side with a sample applicant; it follows
    // Candidates screening (SHARED_RESOURCES).
    { key: 'applications-preview', label: 'Applicant preview' },
    // The applicant-facing pages. They were missing from this table
    // entirely, so the one column the table exists to explain - what an
    // Applicant can reach - was incomplete.
    //
    // Interview and Offer are CONDITIONAL for the applicant: they are
    // listed here because they exist, and an applicant may open both, but
    // they only appear in an applicant's own menu once a division has
    // invited them and once an offer has been sent respectively.
    { key: 'applications-status', label: 'Application status (applicant)' },
    { key: 'applications-interview', label: 'Interview (applicant)' },
    { key: 'applications-offer', label: 'Offer (applicant)' },
    { key: 'applications-faqs', label: 'FAQs (applicant)' } ] },
  { section: 'Events', items: [
    { key: 'events-mine', label: 'My events' }, { key: 'events-create', label: 'Create event (New event button on the Event archive)' }, { key: 'events-forms', label: 'Registration forms' },
    { key: 'events-attendance', label: 'Attendance' }, { key: 'events-archive', label: 'Event archive' },
    { key: 'events-alumni-calls', label: 'Alumni calls (planned in Create Event and Event Archive)' }, { key: 'events-on-display', label: 'Association on Display' } ] },
  { section: 'People', items: [
    { key: 'people-members', label: 'Members' }, { key: 'people-alumni', label: 'Alumni' }, { key: 'people-rosters', label: 'Time Machine' }, { key: 'people-network', label: 'Network Analysis' } ] },
  { section: 'Media & Communication', items: [
    { key: 'smm-editorial', label: 'Editorial calendar' },
    // One page, Social Templates, with a tab for each of these three; each
    // tab keeps its own row because each keeps its own permission.
    { key: 'smm-ig', label: 'Social Templates: Instagram tab' }, { key: 'smm-li', label: 'Social Templates: LinkedIn tab' },
    { key: 'smm-other', label: 'Social Templates: Other Resources tab' },
    { key: 'smm-graphics', label: 'MIMS Graphics' }, { key: 'smm-brand', label: 'Design System' },
    { key: 'smm-ads', label: 'Ads & spending' } ] },
  { section: 'Operations', items: [
    { key: 'ops-fee', label: 'Membership fees' }, { key: 'ops-treasury', label: 'Treasury' }, { key: 'ops-forms', label: 'Forms' },
    { key: 'ops-external', label: 'External relations' }, { key: 'ops-docs', label: 'Statute & documents' } ] },
  { section: 'Website', items: [
    // Step 116: Division pages, from Reports.
    { key: 'website-pages', label: 'Pages' }, { key: 'reports-divisions', label: 'Division pages' }, { key: 'website-readings', label: 'Readings' }, { key: 'website-testimonials', label: 'Testimonials' }, { key: 'website-partnerships', label: 'Partnerships' }, { key: 'website-history', label: 'History' }, { key: 'website-faqs', label: 'FAQs' },
  ] },
  { section: 'Settings', items: [
    // Step 116: Invites, from People.
    { key: 'settings-users', label: 'Users' }, { key: 'people-invites', label: 'Invites' },
    { key: 'settings-roles', label: 'Role permissions' }, { key: 'settings-activity', label: 'Activity log' },
    // Step 116: one page, Emails, with three tabs; Sent emails shares the
    // Automatic emails row, and the Newsletter's subscribers keep theirs.
    { key: 'ops-auto-emails', label: 'Emails: Automatic emails tab (and the Sent emails tab)' },
    { key: 'ops-newsletter', label: 'Emails: Newsletter subscribers tab' },
    { key: 'settings-certificates', label: 'Certificates' } ] },
];
