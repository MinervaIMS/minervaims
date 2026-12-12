import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { callFunction, friendlyError } from '@/lib/errors';
import {
  Plus, Edit, Trash2, LogOut, X, Loader2,
  ChevronLeft, ChevronRight, MoreHorizontal, Download, Search,
  Calendar as CalendarIcon, FileBarChart2, Users as UsersIcon,
  CalendarDays, ClipboardList, Image as ImageIcon, Globe,
  Settings as SettingsIcon, PanelLeftClose, PanelLeftOpen, User as UserIcon,
  Presentation, BarChart3, LayoutTemplate, Info, HelpCircle, Star, Eye,
} from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { EVENT_TYPE_LABELS, fetchJoinLinks, type EventRow, type EventType, eventTypeLabel } from '@/lib/events-api';
import { AlumniCallDialog } from '@/components/admin/events/AlumniCallDialog';
import ContactPrompt from '@/components/admin/ContactPrompt';
import { rememberPage } from '@/lib/recent-pages';
import { WorkspacePageBoundary } from '@/components/admin/WorkspacePageBoundary';
import { PageLoader } from '@/components/shared/PageLoader';
import WorkspaceDashboard from '@/components/admin/WorkspaceDashboard';
import { SkipLink } from '@/components/layout/SkipLink';

// =====================================================================
// THE SUBSECTIONS ARE FETCHED WHEN THEY ARE OPENED, NOT WHEN THE
// WORKSPACE IS.
// ---------------------------------------------------------------------
// Every one of the forty pages below used to be imported at the top of
// this file, which put all forty into one chunk with the shell. Opening
// the workspace therefore meant downloading, parsing and evaluating the
// Treasury, the brand system, both calendars, the alumni register and
// thirty-six other pages before the Dashboard could paint - the entire
// workspace, to look at one page of it, every time.
//
// It is the wrong shape twice over. A member opens two or three pages in
// a session, so most of that work is for pages they will never look at;
// and the cost lands at the worst possible moment, on the click that is
// meant to open the workspace, which is exactly the lag that was
// reported.
//
// Each page is now its own chunk, requested the first time it is opened
// and cached by the browser from then on. The Dashboard is the one
// exception and stays imported directly: it is what almost every member
// lands on, and a separate request for it would trade the cost we are
// removing for a round trip on the very page we are trying to make fast.
//
// `prefetchSubsections` below then removes the visible cost of the split
// itself. See it for how, and for what it deliberately does not do.
// =====================================================================
const FileManagement = lazy(() => import('@/components/admin/FileManagement'));
const MembersManagement = lazy(() => import('@/components/admin/MembersManagement'));
const MyProfile = lazy(() => import('@/components/admin/MyProfile'));
const CandidatesManagement = lazy(() => import('@/components/admin/CandidatesManagement'));
const NewJoiners = lazy(() => import('@/components/admin/NewJoiners'));
const CandidateFaqs = lazy(() => import('@/components/admin/CandidateFaqs'));
const FormSettings = lazy(() => import('@/components/admin/FormSettings'));
const ApplicantPreview = lazy(() => import('@/components/admin/recruiting/ApplicantPreview'));
// Steps 125 and 125b: Recruiting > Past Rounds.
const EarlierRounds = lazy(() => import('@/components/admin/earlier-rounds/EarlierRounds'));
const ApplicationStatus = lazy(() => import('@/components/admin/ApplicationStatus'));
const InterviewCalendar = lazy(() => import('@/components/admin/InterviewCalendar'));
const InterviewCalendarCandidate = lazy(() => import('@/components/admin/InterviewCalendarCandidate'));
const CandidateOffer = lazy(() => import('@/components/admin/CandidateOffer'));
const CallCandidate = lazy(() => import('@/components/admin/CallCandidate'));
const PhoneCalls = lazy(() => import('@/components/admin/PhoneCalls'));
const SettingsDeclarations = lazy(() => import('@/components/admin/SettingsDeclarations'));
const SettingsSystemHealth = lazy(() => import('@/components/admin/SettingsSystemHealth'));
const ReportUpload = lazy(() => import('@/components/admin/ReportUpload'));
const ResourceManager = lazy(() => import('@/components/admin/ResourceManager'));
const FundsPerformances = lazy(() => import('@/components/admin/FundsPerformances'));
const DivisionPagesEditor = lazy(() => import('@/components/admin/DivisionPagesEditor'));
const EventCreate = lazy(() => import('@/components/admin/EventCreate'));
const EventForms = lazy(() => import('@/components/admin/EventForms'));
const EventAttendance = lazy(() => import('@/components/admin/EventAttendance'));
const AssociationOnDisplay = lazy(() => import('@/components/admin/AssociationOnDisplay'));
const MyEvents = lazy(() => import('@/components/admin/events/MyEvents'));
const WorkspaceCalendar = lazy(() => import('@/components/admin/WorkspaceCalendar'));
const MembershipFee = lazy(() => import('@/components/admin/MembershipFee'));
const Treasury = lazy(() => import('@/components/admin/Treasury'));
const InternalForms = lazy(() => import('@/components/admin/forms/InternalForms'));
const AutoEmails = lazy(() => import('@/components/admin/AutoEmails'));
const ApplicationSetup = lazy(() => import('@/components/admin/recruiting/ApplicationSetup'));
const EditorialCalendar = lazy(() => import('@/components/admin/EditorialCalendar'));
const SocialTemplate = lazy(() => import('@/components/admin/SocialTemplate'));
const BrandDesignSystem = lazy(() => import('@/components/admin/BrandDesignSystem'));
const AdsRegister = lazy(() => import('@/components/admin/AdsRegister'));
const AlumniManagement = lazy(() => import('@/components/admin/AlumniManagement'));
const TimeMachine = lazy(() => import('@/components/admin/TimeMachine'));
const PeopleNetwork = lazy(() => import('@/components/admin/people/PeopleNetwork'));
const InvitesManagement = lazy(() => import('@/components/admin/InvitesManagement'));
const UserManagement = lazy(() => import('@/components/admin/UserManagement'));
const RolePermissionsTable = lazy(() => import('@/components/admin/RolePermissionsTable'));
const JoinFaqsManagement = lazy(() => import('@/components/admin/JoinFaqsManagement'));
const HowToUse = lazy(() => import('@/components/admin/HowToUse'));
const ApplicationSettings = lazy(() => import('@/components/admin/ApplicationSettings'));
const ReadingsManagement = lazy(() => import('@/components/admin/ReadingsManagement'));
const ActivityManagement = lazy(() => import('@/components/admin/ActivityManagement'));
const CertificateRegister = lazy(() => import('@/components/admin/CertificateRegister'));
const NewsletterManagement = lazy(() => import('@/components/admin/NewsletterManagement'));
// Step 116: Settings > Emails, Automatic Emails, Sent Emails and the Newsletter's subscribers in three tabs.
const EmailsPage = lazy(() => import('@/components/admin/settings/EmailsPage'));
const PagesVisibilityManagement = lazy(() => import('@/components/admin/PagesVisibilityManagement'));
const TestimonialsManagement = lazy(() => import('@/components/admin/TestimonialsManagement'));
const PartnershipsManagement = lazy(() => import('@/components/admin/PartnershipsManagement'));
const HistoryManagement = lazy(() => import('@/components/admin/HistoryManagement'));
const CareerTemplate = lazy(() => import('@/components/admin/career/CareerTemplate'));
const CareerLinkedIn = lazy(() => import('@/components/admin/career/CareerLinkedIn'));
const GpaConverter = lazy(() => import('@/components/admin/career/GpaConverter'));
const Brainteasers = lazy(() => import('@/components/admin/career/brainteasers/Brainteasers'));
const CareerComingSoon = lazy(() => import('@/components/admin/career/CareerComingSoon'));
const IbQuestions = lazy(() => import('@/components/admin/career/ib/IbQuestions'));

// =====================================================================
// WARMING THE CHUNKS, SO THE SPLIT COSTS NOTHING TO NAVIGATE.
// ---------------------------------------------------------------------
// Splitting the pages out moves work off the click that opens the
// workspace and onto the click that opens each page. That is a good
// trade only if the second click does not visibly wait, so the chunks
// are fetched BEFORE they are needed, in two ways that cover each other:
//
//   * once the Dashboard is up and the browser is idle, every page the
//     reader can actually open is fetched in the background, ONE AT A
//     TIME. Sequentially, deliberately: forty parallel requests would
//     compete with the Dashboard's own data for the connection, which
//     would reintroduce the delay at the exact moment it was removed;
//
//   * pointing at a page in the submenu fetches it immediately, which
//     covers the pages the sweep has not reached yet.
//
// Both are hints. A chunk that fails to prefetch is simply fetched again
// on the click, and a key missing from the map below costs one fetch and
// nothing else, so this can never be the reason a page fails to open.
//
// NOTHING IS FETCHED FOR PAGES THE READER CANNOT OPEN: the keys come
// from the nav their role actually sees. Nothing is fetched at all on a
// metered or a 2G connection.
// =====================================================================

const SUBSECTION_CHUNK: Record<string, () => Promise<unknown>> = {
  'my-role': () => import('@/components/admin/MyProfile'),
  // My Profile's other two pages are the same module (Step 97B).
  'my-membership': () => import('@/components/admin/MyProfile'),
  'my-commitment': () => import('@/components/admin/MyProfile'),
  'welcome': () => import('@/components/admin/HowToUse'),
  'calendar': () => import('@/components/admin/WorkspaceCalendar'),
  'reports-upload': () => import('@/components/admin/ReportUpload'),
  'reports-archive': () => import('@/components/admin/FileManagement'),
  'reports-templates': () => import('@/components/admin/ResourceManager'),
  'reports-funds': () => import('@/components/admin/FundsPerformances'),
  'reports-divisions': () => import('@/components/admin/DivisionPagesEditor'),
  'applications-setup': () => import('@/components/admin/recruiting/ApplicationSetup'),
  'applications-website': () => import('@/components/admin/ApplicationSettings'),
  'applications-screening': () => import('@/components/admin/CandidatesManagement'),
  'applications-interview-calendar': () => import('@/components/admin/InterviewCalendar'),
  'applications-joiners': () => import('@/components/admin/NewJoiners'),
  'applications-form': () => import('@/components/admin/FormSettings'),
  'applications-preview': () => import('@/components/admin/recruiting/ApplicantPreview'),
  'applications-archive': () => import('@/components/admin/earlier-rounds/EarlierRounds'),
  'applications-status': () => import('@/components/admin/ApplicationStatus'),
  'applications-interview': () => import('@/components/admin/InterviewCalendarCandidate'),
  'applications-offer': () => import('@/components/admin/CandidateOffer'),
  'applications-call': () => import('@/components/admin/CallCandidate'),
  'applications-calls': () => import('@/components/admin/PhoneCalls'),
  'settings-declarations': () => import('@/components/admin/SettingsDeclarations'),
  'settings-health': () => import('@/components/admin/SettingsSystemHealth'),
  'applications-faqs': () => import('@/components/admin/CandidateFaqs'),
  'events-create': () => import('@/components/admin/EventCreate'),
  'events-forms': () => import('@/components/admin/EventForms'),
  'events-attendance': () => import('@/components/admin/EventAttendance'),
  // 'events-archive' is drawn inline by this file and has no chunk to warm.
  'events-on-display': () => import('@/components/admin/AssociationOnDisplay'),
  'events-mine': () => import('@/components/admin/events/MyEvents'),
  'people-members': () => import('@/components/admin/MembersManagement'),
  'people-rosters': () => import('@/components/admin/TimeMachine'),
  'people-network': () => import('@/components/admin/people/PeopleNetwork'),
  'people-alumni': () => import('@/components/admin/AlumniManagement'),
  'people-invites': () => import('@/components/admin/InvitesManagement'),
  'smm-editorial': () => import('@/components/admin/EditorialCalendar'),
  'smm-social': () => import('@/components/admin/SocialTemplate'),
  'smm-graphics': () => import('@/components/admin/ResourceManager'),
  'smm-brand': () => import('@/components/admin/BrandDesignSystem'),
  'smm-ads': () => import('@/components/admin/AdsRegister'),
  'ops-fee': () => import('@/components/admin/MembershipFee'),
  'ops-treasury': () => import('@/components/admin/Treasury'),
  'ops-forms': () => import('@/components/admin/forms/InternalForms'),
  'ops-external': () => import('@/components/admin/ResourceManager'),
  'ops-docs': () => import('@/components/admin/ResourceManager'),
  'ops-newsletter': () => import('@/components/admin/NewsletterManagement'),
  'ops-auto-emails': () => import('@/components/admin/AutoEmails'),
  'settings-sent-emails': () => import('@/components/admin/AutoEmails'),
  'settings-emails': () => import('@/components/admin/settings/EmailsPage'),
  'website-pages': () => import('@/components/admin/PagesVisibilityManagement'),
  'website-readings': () => import('@/components/admin/ReadingsManagement'),
  'website-testimonials': () => import('@/components/admin/TestimonialsManagement'),
  'website-partnerships': () => import('@/components/admin/PartnershipsManagement'),
  'website-history': () => import('@/components/admin/HistoryManagement'),
  'website-faqs': () => import('@/components/admin/JoinFaqsManagement'),
  'settings-users': () => import('@/components/admin/UserManagement'),
  'settings-roles': () => import('@/components/admin/RolePermissionsTable'),
  'settings-activity': () => import('@/components/admin/ActivityManagement'),
  'settings-certificates': () => import('@/components/admin/CertificateRegister'),
  'career-templates': () => import('@/components/admin/career/CareerTemplate'),
  'career-linkedin': () => import('@/components/admin/career/CareerLinkedIn'),
  'career-gpa': () => import('@/components/admin/career/GpaConverter'),
  'career-brainteasers': () => import('@/components/admin/career/brainteasers/Brainteasers'),
  'career-smart': () => import('@/components/admin/career/CareerComingSoon'),
  'career-gmat': () => import('@/components/admin/career/CareerComingSoon'),
  'career-ib': () => import('@/components/admin/career/ib/IbQuestions'),
};

/** Fetch one page's chunk now. Safe to call repeatedly: the browser and
 *  the module registry both keep what they already have. */
function warmSubsectionChunk(key: string | null | undefined) {
  if (!key) return;
  try { void SUBSECTION_CHUNK[key]?.(); } catch { /* a hint, never a failure */ }
}

/** True when fetching in the background would be rude: the reader has
 *  asked for less data, or the connection cannot spare it. */
function backgroundFetchIsUnwelcome() {
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (!conn) return false;
  return !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType ?? '');
}

/**
 * The two chunks that are not a page: the help panel, with the guide and
 * the manual behind it, and the guide on its own for the search palette.
 *
 * They are warmed FIRST, ahead of the pages, because they are what the
 * shell itself opens: the ? is on every page and Ctrl K is one keystroke
 * away, while a given page may never be visited at all.
 */
const SHELL_CHUNKS: Array<() => Promise<unknown>> = [
  () => import('@/components/admin/help/HelpPanel'),
  () => import('@/lib/workspace-guide'),
];

/**
 * How long the background sweep waits before it starts.
 *
 * Long enough to be clear of the Dashboard's entry animations, which run
 * for about 1.8 seconds after the page appears (ENTRY_SETTLES_AT_MS in
 * WorkspaceDashboard). Module evaluation is a long task and a long task
 * during an entry animation is a dropped frame, so the two are kept apart
 * rather than merely interleaved.
 */
const WARM_AFTER_MS = 2600;

/** The idle sweep. One page at a time, in the order they appear in the nav. */
async function warmSubsectionChunks(keys: string[]) {
  if (backgroundFetchIsUnwelcome()) return;
  for (const load of SHELL_CHUNKS) {
    try { await load(); } catch { /* fetched again when it is needed */ }
    await new Promise((r) => { window.setTimeout(r, 60); });
  }
  for (const key of keys) {
    const load = SUBSECTION_CHUNK[key];
    if (!load) continue;
    try { await load(); } catch { /* fetched again on the click */ }
    // A breath between pages, so the sweep never holds the connection
    // against something the reader is actually waiting for.
    await new Promise((r) => { window.setTimeout(r, 60); });
  }
}
import { ReadOnlyRegion } from '@/components/admin/ReadOnlyRegion';
import { HelpProvider, PageHelpButton } from '@/components/admin/help/HelpSystem';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { helpPageKey } from '@/lib/workspace-guide-keys';
import WorkspaceSearch, { type SearchTarget } from '@/components/admin/WorkspaceSearch';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { WorkspaceAccessNotice } from '@/components/admin/WorkspaceAccessNotice';
import {
  NAV, candidateNav, filterNav, workspacePath, parseWorkspaceUrl,
  resolveWorkspaceTarget, WORKSPACE_BASE, MERGED_SUBSECTIONS, tabsOf, menuItems, isMenuItemActive,
  type NavSection,
} from '@/lib/workspace-nav';

import { useAuth } from '@/contexts/AuthContext';
import { usePermissions, type Permissions } from '@/hooks/usePermissions';
import { useAccess } from '@/hooks/useAccess';
import { useMyApplication, resetMyApplication } from '@/hooks/useMyApplication';
import { isInvitedToInterview, isInvitedToCall, hasOffer } from '@/lib/applications-api';
import { primaryAssignment, roleLabel as composeRoleLabel } from '@/lib/roles';
import { useIsDesktop } from '@/hooks/use-desktop';
import { useWorkspaceScale } from '@/lib/workspace-scale';
import { useWorkspaceManifest } from '@/hooks/use-workspace-manifest';
import MobileWorkspaceShell from '@/components/admin/MobileWorkspaceShell';
import { WorkspaceIdentity } from '@/components/admin/WorkspaceIdentity';
import TourHost from '@/components/admin/help/TourHost';
import StepUpHost from '@/components/admin/StepUpHost';
import { isProtectedPage } from '@/lib/mobile-bar';
import { useConfirm } from '@/components/admin/kit/ConfirmDialog';
import { MoreMenu } from '@/components/admin/kit/MoreMenu';
import { downloadCSV } from '@/lib/download-utils';
import { formatEventWhen } from '@/lib/event-time';
import logoWhite from '@/assets/logo-white.svg';
import { useGlideMarker } from '@/components/admin/motion/useGlideMarker';
import { usePageArrival } from '@/components/admin/motion/usePageArrival';

interface DbEvent {
  id: string;
  title: string;
  date: string;
  place: string;
  moderator?: string | null;
  guest?: string[] | null;
  description?: string | null;
  poster_url?: string | null;
  event_type?: string | null;
  // Extended columns preserved when editing from the archive (so an edit
  // never silently resets an event's type, schedule or registration).
  division?: string | null;
  start_at?: string | null;
  end_at?: string | null;
  online?: boolean | null;
  registration_enabled?: boolean | null;
  registration_audience?: string | null;
  show_on_website?: boolean | null;
  in_archive?: boolean | null;
  /** Set on the event an Association on Display day carries. */
  aod_day_id?: string | null;
  /** An alumni call whose date is still to be confirmed (Step 91). */
  date_tbc?: boolean | null;
  capacity?: number | null;
  /** A company visit that selects its participants: when its interest form closes (Step 93B). */
  interest_closes_at?: string | null;
  created_at: string;
  updated_at: string;
}

// ──────────────────────────────────────────────────────────────────────────────
// Navigation model
// ------------------------------------------------------------------------------
// NAV, CANDIDATE_NAV, filterNav and the two navigation types have moved to
// `@/lib/workspace-nav`, unchanged apart from the `slug` each entry now
// carries. They live there because the URL helpers need the same structure
// and other pages build links into the workspace without importing this
// (very large) module. Every internal `key` is byte-for-byte what it was.
// ──────────────────────────────────────────────────────────────────────────────

// ──────────────────────────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────────────────────────

const MinervaWorkspace = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isLoading: authLoading, signOut, session, isSessionExpired, roles, rolesLoaded, refreshProfile, memberPhotoUrl, memberName, profile } = useAuth();
  const permissions = usePermissions();
  const access = useAccess();
  const isCandidate = access.isCandidate;
  const isDesktop = useIsDesktop();
  // On a computer the workspace is drawn at 85% (Step 103 at 90%, Step 131
  // at 85%, lib/workspace-scale.ts); phones keep their size.
  const scaled = useWorkspaceScale(isDesktop);
  // The workspace's own "Are you sure?" (Step 98), for deleting an event.
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirm();

  // Flag <html> while the workspace is mounted so the dark site backdrop
  // (and its black ::after) cannot show through Radix scroll-locks.
  useEffect(() => {
    document.documentElement.classList.add('ws-active');
    return () => document.documentElement.classList.remove('ws-active');
  }, []);

  // Shell state. On the first landing of a browser session we intentionally
  // show the fully expanded rail (with section names) so the user sees the
  // navigation surface once; the flag persists in sessionStorage so any later
  // navigation within the same session behaves as usual.
  const firstVisitRef = useRef(false);
  const [navExpanded, setNavExpanded] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      const seen = sessionStorage.getItem('mims:ws:nav-first-seen');
      if (!seen) {
        sessionStorage.setItem('mims:ws:nav-first-seen', '1');
        firstVisitRef.current = true;
        return true;
      }
    } catch { /* sessionStorage unavailable */ }
    return true;
  });
  const [submenuOpen, setSubmenuOpen] = useState(true);

  // ══════════════════════════════════════════════════════════════════════
  // AN APPLICANT'S NAVIGATION FOLLOWS THEIR APPLICATION.
  // ----------------------------------------------------------------------
  // Interview appears once a division has invited them; Offer appears once
  // an offer has been sent. Both facts live on one row, which is fetched
  // ONCE per session and shared with the three pages that also read it
  // (Status, Interview, Offer) - see `useMyApplication`.
  //
  // `enabled` is `isCandidate`, so a member's workspace makes no request
  // at all: nothing in a member's navigation depends on an application.
  // ══════════════════════════════════════════════════════════════════════
  const { application: myApplication, loading: applicationLoading } = useMyApplication(isCandidate);
  const journey = useMemo(
    () => ({ invited: isInvitedToInterview(myApplication), called: isInvitedToCall(myApplication), offered: hasOffer(myApplication) }),
    [myApplication],
  );

  const visibleNav = useMemo(
    () => (isCandidate ? candidateNav(journey) : filterNav(permissions)),
    [permissions, isCandidate, journey],
  );

  // ══════════════════════════════════════════════════════════════════════
  // THE ADDRESS BAR IS THE STATE.
  // ----------------------------------------------------------------------
  // Where the reader is used to be two pieces of React state, and the URL
  // was `/admin` wherever they happened to be. So nothing could be linked
  // to, nothing could be bookmarked, the back button left the workspace
  // altogether, and a reload always returned to the Dashboard.
  //
  // The two values are now DERIVED FROM THE PATH rather than stored beside
  // it. That direction matters: with state and URL as two copies of one
  // fact, every navigation has to write both and every arrival has to
  // reconcile them, which is where the loops and the flicker live. With
  // one source, the browser's own history is the mechanism - back and
  // forward simply work, and there is nothing to keep in step.
  //
  // `activeSectionKey` and `activeSubKey` keep their names and their
  // meaning, so the several hundred lines below that read them - the
  // render switch, the breadcrumb, the rail, the mobile shell, the help
  // button - are untouched. What changed is that they are now `const`.
  // ══════════════════════════════════════════════════════════════════════
  const location = useLocation();
  // While the workspace is open, installing it installs the workspace (Step 98).
  useWorkspaceManifest();
  // Where the reader was going, so that signing in brings them back there:
  // the button in an email opens .../applications/interview, not the home.
  const wantedPathRef = useRef(location.pathname + location.search);
  wantedPathRef.current = location.pathname + location.search;
  // Set by the email-confirmation page when it sends a brand-new session here.
  // The gate below is fractionally more patient in that case.
  const justConfirmed = (location.state as { justConfirmed?: boolean } | null)?.justConfirmed === true;
  const confirmRetryDone = useRef(false);
  const { sectionSlug, subSlug } = useMemo(
    () => parseWorkspaceUrl(location.pathname),
    [location.pathname],
  );
  const resolution = useMemo(
    () => resolveWorkspaceTarget(visibleNav, sectionSlug, subSlug),
    [visibleNav, sectionSlug, subSlug],
  );
  const activeSectionKey = resolution.status === 'ok' ? resolution.sectionKey : null;
  const activeSubKey = resolution.status === 'ok' ? resolution.subKey : null;
  // Event Archive can open filtered by type (`?type=alumni_call`, which is
  // where the old Alumni Calls address leads).
  const requestedEventType = useMemo(() => new URLSearchParams(location.search).get('type'), [location.search]);
  useEffect(() => {
    if (activeSubKey === 'events-archive' && requestedEventType && requestedEventType in EVENT_TYPE_LABELS) {
      setEventsTypeFilter(requestedEventType as EventType);
    }
  }, [activeSubKey, requestedEventType]);
  // Who may change alumni calls: whoever creates events, and those who plan them.
  const canEditAlumniCalls = access.canManage('events-alumni-calls') || access.canManage('events-create');

  // A PAGE WITH TABS (Social Templates) keeps its tab in the address,
  // `?tab=instagram`, so a tab can be linked to and the back button
  // returns to it. The tab shown is the one asked for if this reader may
  // open it, otherwise the first one they may: never an empty tab.
  const pageTabs = useMemo(
    () => (activeSubKey ? tabsOf(activeSubKey).filter((t) => access.canView(t.resource)) : []),
    [activeSubKey, access],
  );
  const requestedTab = useMemo(() => new URLSearchParams(location.search).get('tab'), [location.search]);
  const activeTab = pageTabs.find((t) => t.tab === requestedTab) ?? pageTabs[0] ?? null;

  /**
   * Go somewhere in the workspace.
   *
   * The single replacement for every `setActiveSectionKey(...)` +
   * `setActiveSubKey(...)` pair that used to be scattered through this
   * file. Callers pass exactly what they passed before - the internal
   * keys - and the URL is built from them here, in one place.
   */
  const goTo = useCallback(
    (sectionKey: string, subKey: string | null, opts?: { replace?: boolean }) => {
      navigate(workspacePath(sectionKey, subKey), { replace: opts?.replace ?? false });
    },
    [navigate],
  );

  /** Where a reader lands when the URL names nothing they can open. */
  const homePath = useMemo(() => {
    const first = visibleNav[0];
    return first ? workspacePath(first.key, first.subItems[0]?.key ?? null) : WORKSPACE_BASE;
  }, [visibleNav]);

  // ----------------------------------------------------------------------
  // Canonicalisation: bare `/workspace` opens the first section the viewer
  // has, and `/workspace/reports` fills in the subsection the rail would
  // have selected, so the address always names exactly what is on screen.
  //
  // IT WAITS FOR THE ROLES. `visibleNav` is empty until they arrive, and
  // redirecting before then would send every deep link to the Dashboard on
  // a cold load - which is the one thing this whole change exists to stop.
  // ----------------------------------------------------------------------
  //
  // AND FOR AN APPLICANT IT ALSO WAITS FOR THE APPLICATION ROW. Two of
  // their four sections exist only once the row says so, so redirecting
  // before it arrives would bounce a direct link to Offer back to the
  // profile - the same cold-load bug, one level down.
  const navReady = !authLoading && (rolesLoaded || isCandidate) && !(isCandidate && applicationLoading);
  useEffect(() => {
    if (!navReady || visibleNav.length === 0) return;
    if (resolution.status === 'empty') {
      navigate(homePath, { replace: true });
      return;
    }
    if (resolution.status === 'ok') {
      const canonical = workspacePath(resolution.sectionKey, resolution.subKey);
      // An old address of what is now a tab keeps its tab on the way over,
      // and a renamed page with tabs keeps the one its address asked for.
      // A renamed page without tabs keeps the rest of its address (Internal
      // Forms, now Forms: `?form=...&view=answers` still opens that form).
      if (canonical !== location.pathname) {
        let query = '';
        if (resolution.tab) query = `?tab=${resolution.tab}`;
        else if (resolution.subKey && tabsOf(resolution.subKey).length) query = location.search;
        else {
          const rest = new URLSearchParams(location.search);
          rest.delete('tab');
          // A renamed page may open filtered (Alumni Calls: the archive on alumni calls).
          if (resolution.query) new URLSearchParams(resolution.query).forEach((v, k) => { if (!rest.has(k)) rest.set(k, v); });
          query = rest.toString() ? `?${rest.toString()}` : '';
        }
        navigate(`${canonical}${query}`, { replace: true });
      }
    }
  }, [navReady, visibleNav.length, resolution, homePath, location.pathname, location.search, navigate]);

  // The commitment emails' button (`/workspace/my-profile?commitment=1`)
  // was written when My Profile was one page. It now opens the Commitment
  // page, which is where the answer is given (Step 97B). The query stays,
  // so the page still brings the request into view.
  // An applicant's profile is one page, so an address of a member's page
  // (a receipt's button, opened before the account became a member's)
  // opens it rather than a notice.
  useEffect(() => {
    if (!navReady || sectionSlug !== 'my-profile') return;
    if (isCandidate) {
      if (subSlug) navigate(workspacePath('my-role', null), { replace: true });
      return;
    }
    if (subSlug === 'commitment') return;
    if (new URLSearchParams(location.search).get('commitment') !== '1') return;
    navigate(`${workspacePath('my-role', 'my-commitment')}?commitment=1`, { replace: true });
  }, [navReady, isCandidate, sectionSlug, subSlug, location.search, navigate]);

  // Brand & Social had a Design System tab; the Design System is its own
  // page again, so a link to that tab opens the page.
  useEffect(() => {
    if (!navReady) return;
    if (sectionSlug === 'social-media' && subSlug === 'brand-and-social'
      && new URLSearchParams(location.search).get('tab') === 'design-system') {
      navigate(workspacePath('smm', 'smm-brand'), { replace: true });
    }
  }, [navReady, sectionSlug, subSlug, location.search, navigate]);

  // ----------------------------------------------------------------------
  // Once the workspace is up AND HAS FINISHED ARRIVING, fetch the pages
  // this reader can open, one at a time, in nav order. See the comment
  // above SUBSECTION_CHUNK: this is what keeps the code split invisible at
  // the point of use.
  //
  // IT WAS NEVER RUNNING. The scheduling used to live in an effect keyed
  // on `[navReady, visibleNav]`, returning a cleanup that cancelled the
  // idle callback. `visibleNav` is rebuilt whenever the roles or the
  // application state change, so the effect re-ran within a few hundred
  // milliseconds, the cleanup cancelled the pending callback, and the
  // re-run found the "already warmed" latch set and scheduled nothing.
  // Measured: zero chunks fetched in twelve seconds. Every page therefore
  // waited for its own download on the click, which is the opposite of
  // what the split was for.
  //
  // It is a timeout owned by a ref now, scheduled once and never
  // cancelled by a re-render. The only thing that clears it is the
  // workspace closing.
  //
  // AND IT WAITS LONGER THAN IT USED TO. Evaluating a module is a long
  // task; forty of them starting while the Dashboard is drawing itself in
  // is the surest way to make an entry animation stutter. The delay puts
  // the sweep after the Dashboard has settled (see ENTRY_SETTLES_AT_MS
  // there), so the two never overlap.
  // ----------------------------------------------------------------------
  const warmTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!navReady || warmTimerRef.current !== null || visibleNav.length === 0) return;
    const keys = visibleNav.flatMap((s) => (s.subItems.length ? s.subItems.map((si) => si.key) : [s.key]));
    warmTimerRef.current = window.setTimeout(() => {
      const idle = (window as typeof window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      }).requestIdleCallback;
      const start = () => { void warmSubsectionChunks(keys); };
      if (idle) idle(start, { timeout: 4000 }); else start();
    }, WARM_AFTER_MS);
  }, [navReady, visibleNav]);

  useEffect(() => () => {
    if (warmTimerRef.current !== null) window.clearTimeout(warmTimerRef.current);
  }, []);

  // ----------------------------------------------------------------------
  // The applicant's "Interview Calendar" is now "Interview", and lives at
  // .../applications/interview. Anything still pointing at the old address
  // - a bookmark, a link in an older email - is sent to the new one rather
  // than met with "not available for your role", which would be both
  // alarming and untrue. Where they have not been invited there is no
  // Interview section to send them to, so Status is the honest landing.
  // ----------------------------------------------------------------------
  useEffect(() => {
    if (!isCandidate || !navReady) return;
    if (sectionSlug !== 'applications' || subSlug !== 'interview-calendar') return;
    navigate(
      workspacePath('applications', journey.invited ? 'applications-interview' : 'applications-status'),
      { replace: true },
    );
  }, [isCandidate, navReady, sectionSlug, subSlug, journey.invited, navigate]);

  // The submenu panel's opening rule on ARRIVAL, which used to live in the
  // initial-selection effect: a section with no subsections has no panel to
  // show. It runs once per landing rather than on every navigation, so a
  // reader who collapses the panel by hand keeps it collapsed.
  const arrivedRef = useRef(false);
  useEffect(() => {
    if (arrivedRef.current || resolution.status !== 'ok') return;
    arrivedRef.current = true;
    const section = visibleNav.find((s) => s.key === resolution.sectionKey);
    if (section && section.subItems.length === 0) setSubmenuOpen(false);
  }, [resolution, visibleNav]);

  // Every subsection opens from its very top: the content pane scrolls back
  // to zero whenever the visited page changes (the mobile shell does the
  // same for its own pane).
  useEffect(() => {
    document.getElementById('ws-content')?.scrollTo({ top: 0 });
  }, [activeSectionKey, activeSubKey]);

  // The search offers the pages opened last (Step 106; lib/recent-pages.ts):
  // each page is remembered, by its key only, on this device, per account.
  useEffect(() => {
    rememberPage(user?.id, activeSubKey ?? activeSectionKey);
  }, [user?.id, activeSectionKey, activeSubKey]);

  // A request to open a named section, from somewhere that cannot reach this
  // state directly. The help drawer's "How to use" link is the first caller:
  // it renders under HelpProvider, far below this component, so it asks
  // through an event rather than threading a callback down the tree - the
  // same idiom the workspace search already uses for help topics.
  //
  // THE REQUEST IS CHECKED, NOT OBEYED: the target must be a section this
  // viewer's role actually has in `visibleNav`, so an event can never open a
  // section the navigation would not offer.
  useEffect(() => {
    const onNavigate = (e: Event) => {
      const detail = (e as CustomEvent<{ section?: string; sub?: string }>).detail;
      if (!detail?.section) return;
      const target = visibleNav.find((s) => s.key === detail.section);
      if (!target) return;
      // Step 116: a tab of a page (Sent Emails, of Settings, Emails) is
      // asked for by its own key, and opens its page at that tab.
      const asTab = detail.sub ? MERGED_SUBSECTIONS[detail.sub] : undefined;
      const sub = detail.sub && (target.subItems.some((si) => si.key === detail.sub)
        || (asTab && asTab.sectionKey === target.key && target.subItems.some((si) => si.key === asTab.key)))
        ? detail.sub
        : target.subItems[0]?.key ?? null;
      // The rail's own rule for the list of a section's pages (see
      // handleNavClick): shown for a section with more than one page,
      // folded otherwise. A guided tour opens pages this way and points at
      // their names in that list (Step 106).
      setSubmenuOpen(target.subItems.length > 1);
      goTo(target.key, sub);
    };
    window.addEventListener('minerva:navigate', onNavigate);
    return () => window.removeEventListener('minerva:navigate', onNavigate);
  }, [visibleNav, goTo]);

  // Auto-collapse main nav rail when a submenu panel is shown, except on the
  // very first visit of the session, where the expanded rail stays visible
  // until the user interacts with it.
  useEffect(() => {
    if (firstVisitRef.current) { firstVisitRef.current = false; return; }
    const section = visibleNav.find((s) => s.key === activeSectionKey);
    if (submenuOpen && section && section.subItems.length > 0) {
      setNavExpanded(false);
    }
  }, [submenuOpen, activeSectionKey, visibleNav]);

  // Events state (existing logic preserved)
  const [events, setEvents] = useState<DbEvent[]>([]);
  const [isEventsLoading, setIsEventsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<DbEvent | null>(null);
  const [formData, setFormData] = useState({
    title: '', date: '', place: '', moderator: '', guests: [''], description: '', poster_url: '', show_on_website: true,
  });
  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [eventsCurrentPage, setEventsCurrentPage] = useState(1);
  const [eventsYearFilter, setEventsYearFilter] = useState<number | 'all'>('all');
  const [eventsSearchQuery, setEventsSearchQuery] = useState('');
  const [eventsTypeFilter, setEventsTypeFilter] = useState<EventType | 'all'>('all');
  const [eventsWebsiteFilter, setEventsWebsiteFilter] = useState<'all' | 'on' | 'off'>('all');
  const [togglingWebsite, setTogglingWebsite] = useState<string | null>(null);
  const EVENTS_PER_PAGE = 15;
  // Alumni calls (Step 91): the call open in its own window. Its line in
  // the archive no longer shows a status (Step 105).
  const [alumniOpen, setAlumniOpen] = useState<DbEvent | null>(null);

  // Session expiry
  useEffect(() => {
    if (isSessionExpired) {
      toast({ title: 'Session Expired', description: 'Your session has expired. Please log in again.', variant: 'destructive' });
      resetMyApplication();
      signOut().then(() => navigate('/auth', { state: { from: WORKSPACE_BASE, sessionExpired: true } }));
    }
  }, [isSessionExpired, signOut, navigate, toast]);

  // LOG OUT LANDS ON THE WEBSITE, AND ON NOTHING BEFORE IT (Step 132).
  // The address changes first and the account is signed out as the
  // Workspace leaves the screen. Signing out first left the Workspace
  // drawn for a moment with nobody signed in: the gate below sent that
  // moment to the sign-in page, and the reader saw a blank frame, the
  // sign-in card and only then the homepage.
  const leavingRef = useRef(false);
  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;
  const logOut = useCallback(() => {
    leavingRef.current = true;
    resetMyApplication();
    navigate('/');
  }, [navigate]);
  // A layout effect, so the website's first frame already shows Login.
  useLayoutEffect(() => () => {
    if (leavingRef.current) void signOutRef.current();
  }, []);

  // Auth gate
  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        // Log Out is already taking the reader to the website.
        if (leavingRef.current) return;
        navigate('/auth', { state: { from: wantedPathRef.current } });
        return;
      }
      const isAdminEmail = user.email === 'as.minerva@unibocconi.it';
      // Candidates are allowed into a heavily restricted view; everyone with no
      // workspace role (members / pending) is sent to the holding page.
      if (!isAdminEmail && !isCandidate && !permissions.hasAnyAccess) {
        // Wait until roles are actually known: a just-confirmed candidate has an
        // empty roles array for a moment, and must NOT be flung to the
        // approval-pending page (applicants never need approval).
        if (!rolesLoaded) return;
        const isMemberOnly = roles.length > 0 && roles.every((r) => r.role === 'member' || r.role === 'pending');
        const hasNoRoles = roles.length === 0;
        if (isMemberOnly || hasNoRoles) {
          // Safety net: if this user actually has an application on file, they
          // are a candidate whose role just hasn't synced client-side yet.
          // Refresh roles and let the next render re-evaluate; do NOT trap
          // them on /pending-approval.
          (async () => {
            const { data: app } = await supabase
              .from('applications').select('id').eq('user_id', user.id).maybeSingle();
            if (app) { await refreshProfile(); return; }
            navigate('/pending-approval');
          })();
          return;
        }
        // ARRIVING STRAIGHT FROM EMAIL CONFIRMATION, ROLES GET ONE MORE READ.
        if (justConfirmed && !confirmRetryDone.current) {
          confirmRetryDone.current = true;
          refreshProfile();
          return;
        }
        toast({ title: 'Access Denied', description: "You don't have permission to access the Minerva Workspace.", variant: 'destructive' });
        navigate('/');
        return;
      }
      if (!isCandidate) fetchEvents();
    }
  }, [user, authLoading, navigate, roles, rolesLoaded, permissions.hasAnyAccess, isCandidate, refreshProfile, justConfirmed]);

  const fetchEvents = async () => {
    try {
      const { data, error } = await supabase.from('events').select('*').order('date', { ascending: false });
      if (error) throw error;
      setEvents(data || []);
    } catch (error) {
      console.error('Error fetching events:', error);
      toast({ title: 'Error', description: 'Failed to fetch events', variant: 'destructive' });
    } finally {
      setIsEventsLoading(false);
    }
  };

  // ══════════════════════════════════════════════════════════════════════
  // THE ARCHIVE IS ONE SET, AND THE FILTERS ARE BUILT FROM IT.
  // ----------------------------------------------------------------------
  // The type filter used to offer every value in the EVENT_TYPE_LABELS
  // enum, whether or not a single event had ever been given that type. So
  // a reader was shown eight kinds of event, chose one out of curiosity,
  // and met an empty table: a filter that can only return nothing is not
  // a filter, it is a dead end presented as a choice. The year filter had
  // a subtler version of the same fault, being derived from EVERY event
  // including those excluded from the archive, so it could offer a year
  // whose only events were not listed.
  //
  // Both now come from `archivedEvents`, which is exactly the set the
  // table draws from. Every option therefore returns at least one row,
  // and the options change by themselves as the association's events do.
  // ══════════════════════════════════════════════════════════════════════
  // ══════════════════════════════════════════════════════════════════════
  // EVERY EVENT IS IN THE ARCHIVE.
  // ----------------------------------------------------------------------
  // It used to list only the events whose creator had ticked "Record this
  // event in the archive", and most types started with that box unticked.
  // That hid more than history. Create Event never set website
  // visibility, the server defaults it to ON, and the public Events page
  // reads nothing but that flag: an internal meeting created in the usual
  // way was therefore published on the website AND missing from the one
  // screen where it could be unpublished.
  //
  // The archive is now the whole register. Whether an event is PUBLIC is
  // one decision, made here with the switch on each row, and it is the
  // only thing the public page consults.
  // ══════════════════════════════════════════════════════════════════════
  const archivedEvents = events;

  const filteredEvents = useMemo(() => {
    return archivedEvents.filter((event) => {
      if (eventsTypeFilter !== 'all' && (event.event_type ?? 'other') !== eventsTypeFilter) return false;
      if (eventsWebsiteFilter === 'on' && event.show_on_website === false) return false;
      if (eventsWebsiteFilter === 'off' && event.show_on_website !== false) return false;
      if (eventsYearFilter !== 'all') {
        const eventYear = new Date(event.date).getFullYear();
        if (eventYear !== eventsYearFilter) return false;
      }
      if (eventsSearchQuery.trim()) {
        const q = eventsSearchQuery.toLowerCase();
        const matches =
          event.title.toLowerCase().includes(q) ||
          event.place.toLowerCase().includes(q) ||
          (event.moderator?.toLowerCase().includes(q) ?? false) ||
          (event.guest?.some((g) => g.toLowerCase().includes(q)) ?? false) ||
          (event.description?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [archivedEvents, eventsYearFilter, eventsSearchQuery, eventsTypeFilter, eventsWebsiteFilter]);

  const eventsYears = useMemo(() => {
    const years = [...new Set(archivedEvents.map((e) => new Date(e.date).getFullYear()))];
    return years.sort((a, b) => b - a);
  }, [archivedEvents]);

  /** The event types the association has actually used, in label order. */
  const eventsTypes = useMemo(() => {
    const used = new Set<string>();
    for (const e of archivedEvents) used.add(e.event_type ?? 'other');
    return [...used]
      .map((t) => ({ value: t, label: eventTypeLabel(t) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [archivedEvents]);

  const eventsTotalPages = Math.ceil(filteredEvents.length / EVENTS_PER_PAGE);
  const eventsStartIndex = (eventsCurrentPage - 1) * EVENTS_PER_PAGE;
  const paginatedEvents = useMemo(
    () => filteredEvents.slice(eventsStartIndex, eventsStartIndex + EVENTS_PER_PAGE),
    [filteredEvents, eventsStartIndex]
  );

  useEffect(() => { setEventsCurrentPage(1); }, [eventsYearFilter, eventsSearchQuery, eventsTypeFilter, eventsWebsiteFilter]);

  const getEventsPageNumbers = () => {
    const pages: (number | 'ellipsis')[] = [];
    if (eventsTotalPages <= 7) {
      for (let i = 1; i <= eventsTotalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (eventsCurrentPage > 3) pages.push('ellipsis');
      for (let i = Math.max(2, eventsCurrentPage - 1); i <= Math.min(eventsTotalPages - 1, eventsCurrentPage + 1); i++) pages.push(i);
      if (eventsCurrentPage < eventsTotalPages - 2) pages.push('ellipsis');
      pages.push(eventsTotalPages);
    }
    return pages;
  };

  const resetForm = () => {
    setFormData({ title: '', date: '', place: '', moderator: '', guests: [''], description: '', poster_url: '', show_on_website: true });
    setEditingEvent(null);
  };
  const openEditDialog = (event: DbEvent) => {
    setEditingEvent(event);
    setFormData({
      title: event.title, date: event.date, place: event.place,
      moderator: event.moderator || '',
      guests: event.guest && event.guest.length > 0 ? event.guest : [''],
      description: event.description || '',
      poster_url: event.poster_url || '',
      show_on_website: event.show_on_website !== false,
    });
    setIsDialogOpen(true);
    // The meeting link is kept apart from the public place: fetched for
    // the organiser, it replaces "Online" in the field unless they have
    // started typing.
    if (event.online) {
      fetchJoinLinks(session, [event.id])
        .then((links) => {
          const link = links[event.id];
          if (link) setFormData((f) => (f.place === event.place ? { ...f, place: link } : f));
        })
        .catch(() => { /* the field keeps "Online", and saving keeps the link */ });
    }
  };

  // Flip an event's website visibility straight from the archive list.
  const toggleWebsite = async (event: DbEvent, value: boolean) => {
    setTogglingWebsite(event.id);
    try {
      const { data, error } = await callFunction('admin-events', {
        body: {
          action: 'update',
          event: {
            id: event.id, title: event.title, date: event.date, place: event.place,
            moderator: event.moderator ?? null, guest: event.guest ?? null,
            description: event.description ?? null, poster_url: event.poster_url ?? null,
            event_type: event.event_type ?? 'other', division: event.division ?? null,
            start_at: event.start_at ?? null, end_at: event.end_at ?? null, online: event.online ?? false,
            registration_enabled: event.registration_enabled ?? false,
            registration_audience: event.registration_audience ?? 'members',
            show_on_website: value,
            in_archive: event.in_archive ?? true,
          },
        },
        session,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setEvents((prev) => prev.map((e) => (e.id === event.id ? { ...e, show_on_website: value } : e)));
    } catch (err) {
      toast({ title: 'Could not update', description: err instanceof Error ? err.message : undefined, variant: 'destructive' });
    } finally {
      setTogglingWebsite(null);
    }
  };

  const handlePosterUpload = async (file: File) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    const allowedExts = ['jpg', 'jpeg', 'png', 'pdf'];
    const typeOk = allowedTypes.includes(file.type) || allowedExts.includes(ext);
    if (!typeOk) {
      toast({ title: 'Invalid file', description: 'Please select a JPG, PNG or PDF file.', variant: 'destructive' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: 'File too large', description: 'Poster must be under 10 MB.', variant: 'destructive' });
      return;
    }
    setIsUploadingPoster(true);
    try {
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || 'bin'}`;
      const contentType = file.type || (ext === 'pdf' ? 'application/pdf' : `image/${ext}`);
      const { error } = await supabase.storage.from('event-posters').upload(path, file, {
        cacheControl: '3600', upsert: false, contentType,
      });
      if (error) throw error;
      const { data: pub } = supabase.storage.from('event-posters').getPublicUrl(path);
      setFormData((prev) => ({ ...prev, poster_url: pub.publicUrl }));
      toast({ title: 'Poster uploaded' });
    } catch (err) {
      console.error('Poster upload error:', err);
      const message = err instanceof Error ? err.message : 'Could not upload poster.';
      toast({ title: 'Upload failed', description: message, variant: 'destructive' });
    } finally {
      setIsUploadingPoster(false);
    }
  };
  const addGuestField = () => setFormData({ ...formData, guests: [...formData.guests, ''] });
  const removeGuestField = (i: number) => formData.guests.length > 1 && setFormData({ ...formData, guests: formData.guests.filter((_, idx) => idx !== i) });
  const updateGuest = (i: number, v: string) => {
    const g = [...formData.guests]; g[i] = v; setFormData({ ...formData, guests: g });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.date || !formData.place.trim()) {
      toast({ title: 'Error', description: 'Title, date, and place are required', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    try {
      const action = editingEvent ? 'update' : 'create';
      const filteredGuests = formData.guests.filter((g) => g.trim() !== '');
      const eventData = {
        title: formData.title, date: formData.date, place: formData.place,
        moderator: formData.moderator || null,
        guest: filteredGuests.length > 0 ? filteredGuests : null,
        description: formData.description || null,
        poster_url: formData.poster_url || null,
        show_on_website: formData.show_on_website,
        // Preserve the event's type, schedule and registration settings on
        // edit: the archive dialog does not expose them, so without this an
        // update would reset them (event_type would fall back to "other").
        ...(editingEvent && {
          id: editingEvent.id,
          event_type: editingEvent.event_type ?? 'other',
          division: editingEvent.division ?? null,
          start_at: editingEvent.start_at ?? null,
          end_at: editingEvent.end_at ?? null,
          online: editingEvent.online ?? false,
          registration_enabled: editingEvent.registration_enabled ?? false,
          registration_audience: editingEvent.registration_audience ?? 'members',
          in_archive: editingEvent.in_archive ?? true,
        }),
      };
      const { data, error } = await callFunction('admin-events', { body: { action, event: eventData }, session: session });
      if (error) throw error;
      if (data.error) { toast({ title: 'Error', description: data.error, variant: 'destructive' }); return; }
      toast({ title: 'Success', description: `Event ${editingEvent ? 'updated' : 'created'} successfully` });
      setIsDialogOpen(false); resetForm(); fetchEvents();
    } catch (error) {
      console.error('Submit error:', error);
      // The server's own sentence when it has one (for example a missing meeting link).
      toast({ title: 'Error', description: error instanceof Error && error.message ? error.message : 'Failed to save event', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (eventId: string) => {
    const doomed = events.find((e) => e.id === eventId);
    const ok = await confirmAction({
      title: 'Delete this event?',
      body: <p>{doomed ? <>&ldquo;{doomed.title}&rdquo; is</> : 'The event is'} deleted, with its registrations and its attendance. This cannot be undone.</p>,
      action: 'Delete event',
    });
    if (!ok) return;
    try {
      const { data, error } = await callFunction('admin-events', {
        body: { action: 'delete', event: { id: eventId } },
        session,
      });
      if (error) throw error;
      if (data.error) { toast({ title: 'Error', description: data.error, variant: 'destructive' }); return; }
      toast({ title: 'Success', description: 'Event deleted successfully' });
      fetchEvents();
    } catch (error) {
      console.error('Delete error:', error);
      toast({ title: 'Error', description: 'Failed to delete event', variant: 'destructive' });
    }
  };

  // ────────────────────────────────────────────────────────────────────────────
  // Loading / guards
  // ────────────────────────────────────────────────────────────────────────────

  // Workspace sits below the public header (h-20 mobile / h-24 desktop = 6rem)
  const shellHeight = 'h-screen';

  // STEP 123: EVERY HOOK ABOVE THE FIRST RETURN. These three (the menu's
  // band and the page's arrival) once sat below `if (authLoading)`: a
  // workspace opened while sign-in was still being restored (a new tab, a
  // bookmark, the next day) drew the loader with fewer hooks, then the next
  // render called three more and React stopped the whole app, leaving a
  // white page. scripts/step123.test.mjs keeps any hook from coming back
  // below a return.
  // Step 121: the section menu's one band, gliding to the page chosen
  // (components/admin/motion/useGlideMarker.ts).
  const submenuList = useRef<HTMLDivElement>(null);
  const glideSection = visibleNav.find((s) => s.key === activeSectionKey) ?? null;
  const glideKey = glideSection ? menuItems(glideSection).find((si) => isMenuItemActive(glideSection, si, activeSubKey))?.key ?? null : null;
  const glide = useGlideMarker(submenuList, submenuOpen ? glideKey : null);
  // Step 122: a new page rises in from the direction of travel
  // (down the menu from below, up the menu from above).
  const pageOrder = (() => {
    const si = visibleNav.findIndex((s) => s.key === activeSectionKey);
    if (si < 0) return 0;
    const items = menuItems(visibleNav[si]);
    const ii = items.findIndex((it) => it.key === glideKey);
    return si * 100 + Math.max(0, ii);
  })();
  usePageArrival(activeSubKey ?? activeSectionKey ?? null, pageOrder);

  if (authLoading) {
    return <PageLoader />;
  }

  // Applicants open their workspace on a phone as on a computer (Step 98):
  // most of them meet it through an email read on a phone, and every page
  // of theirs works there. The notice that sent them to a computer is gone.


  // A signed-in reader whose roles have not arrived sees a loader, not a blank page.
  if (user && !rolesLoaded && !isCandidate) return <PageLoader />;

  if (!user || (!permissions.hasAnyAccess && !isCandidate)) return null;

  const primaryRoleAssignment = primaryAssignment(
    roles.map((r) => ({ role: r.role, division: r.division ?? null })),
  );
  const roleLabel = isCandidate
    ? 'Candidate'
    : primaryRoleAssignment
      ? composeRoleLabel(primaryRoleAssignment.role, primaryRoleAssignment.division)
      : 'No Role';
  // The name at the top of the workspace (Step 108): the register's,
  // else the account's own, else nothing (the email stands in).
  const identityName = memberName || profile?.full_name?.trim() || null;

  const activeSection = visibleNav.find((s) => s.key === activeSectionKey) ?? null;
  const activeSub = activeSection?.subItems.find((si) => si.key === activeSubKey) ?? null;

  // ══════════════════════════════════════════════════════════════════════
  // MAY THIS READER CHANGE WHAT IS ON THE SCREEN?
  // ----------------------------------------------------------------------
  // Asked once, here, for whichever subsection is open, and answered from
  // the same matrix that decided they could open it. `ReadOnlyRegion` acts
  // on the answer for every page at once, which is the only way a rule
  // like this survives the next page somebody adds.
  //
  // A section with no subsection of its own (the Dashboard, the Calendar,
  // My Profile, How to use) is keyed by the section itself, so those are
  // covered too rather than falling through as "not read-only".
  // ══════════════════════════════════════════════════════════════════════
  // On a page with tabs, the tab decides: a Media Analyst manages the
  // Instagram tab and reads the Design System tab of the same page.
  const openResource = activeTab?.resource ?? activeSubKey ?? activeSectionKey;
  // A CANDIDATE IS NEVER A READER OF SOMEBODY ELSE'S RECORD. Their pages are
  // granted at 'view' because a candidate manages nothing of the association's,
  // but those pages are their OWN application: booking an interview slot and
  // signing an offer are their actions to take. The server still decides
  // whether each one is allowed.
  const subsectionReadOnly = !!openResource
    && !access.isCandidate
    && access.canView(openResource)
    && !access.canManage(openResource);


  // THE TITLE NAMES THE PAGE, now that the page has an address. Every
  // subsection used to be "Workspace | MIMS", which meant a browser tab and,
  // more to the point, a BOOKMARK of one of these new URLs carried no
  // indication of what it pointed at. The breadcrumb's own words are reused,
  // so the tab and the page always agree.
  const documentTitle = activeSub
    ? `${activeSub.label} | Workspace | MIMS`
    : activeSection
      ? `${activeSection.label} | Workspace | MIMS`
      : 'Workspace | MIMS';

  const handleNavClick = (section: NavSection) => {
    // The panel rule is unchanged; only the destination is now expressed as
    // a URL rather than as two setState calls.
    if (section.subItems.length === 0) {
      setSubmenuOpen(false);
      goTo(section.key, null);
    } else if (section.subItems.length > 1) {
      setSubmenuOpen(true);
      goTo(section.key, section.subItems[0].key);
    } else {
      setSubmenuOpen(false);
      goTo(section.key, section.subItems[0].key);
    }
  };


  // ────────────────────────────────────────────────────────────────────────────
  // Content router
  // ────────────────────────────────────────────────────────────────────────────

  const renderPlaceholder = (title: string, description: string) => (
    <div>
      <WorkspacePageHeader title={title} description={description} />
      <div className="py-12 text-center">
        <p className="font-body text-muted-foreground">Coming soon.</p>
      </div>
    </div>
  );

  // Opening a search result: find the section that owns the subsection,
  // switch to it, and let the help panel open on the matching topic when
  // the hit was a help topic rather than a page.
  const openSearchTarget = (target: SearchTarget) => {
    // Instagram, LinkedIn and Design System are tabs now: open the tab.
    if (MERGED_SUBSECTIONS[target.key]) {
      navigate(workspacePath(MERGED_SUBSECTIONS[target.key].sectionKey, target.key));
      return;
    }
    const section = NAV.find((s) => s.subItems.some((si) => si.key === target.key))
      ?? NAV.find((s) => s.key === target.key);
    if (!section) return;
    goTo(section.key, section.subItems.some((si) => si.key === target.key) ? target.key : null);
    // A search result opens the subsection and nothing else. It used to
    // slide the help panel open too whenever the hit came from a help
    // topic, which arrived over the page the reader had just asked for.
    // The panel is one click away on the page itself.
  };

  const renderContent = () => {
    // ══════════════════════════════════════════════════════════════════
    // THE URL NAMES SOMETHING THIS READER CANNOT OPEN.
    //
    // This is checked FIRST, before every other branch including the
    // candidate guard below, because those branches all read
    // `activeSectionKey` and `activeSubKey` - and both are null unless the
    // resolution succeeded. Without this, an applicant following a link to
    // Settings would silently be shown their own profile instead of being
    // told why they cannot open it.
    //
    // While the roles are still arriving there is no verdict to give, so
    // the workspace's own loader stands in rather than a notice that might
    // be wrong for a moment.
    // ══════════════════════════════════════════════════════════════════
    if (resolution.status !== 'ok') {
      if (!navReady || resolution.status === 'empty') return <WorkspaceLoader />;
      return (
        <WorkspaceAccessNotice
          kind={resolution.status === 'forbidden' ? 'forbidden' : 'unknown'}
          label={resolution.status === 'forbidden' ? resolution.label : undefined}
          onBack={() => navigate(homePath, { replace: true })}
        />
      );
    }
    // Hard guard: an applicant can only ever render their own pages.
    if (isCandidate) {
      if (activeSubKey === 'applications-status') {
        return <ApplicationStatus onOpenOffer={() => goTo('applications', 'applications-offer')} onOpenPage={(page) => goTo('applications', page)} />;
      }
      // Both the new key and the address it replaced, so the page renders
      // even in the tick before the redirect above has run.
      if (activeSubKey === 'applications-interview' || activeSubKey === 'applications-interview-calendar') {
        return <InterviewCalendarCandidate />;
      }
      if (activeSubKey === 'applications-call') return <CallCandidate />;
      if (activeSubKey === 'applications-offer') return <CandidateOffer />;
      if (activeSectionKey === 'applications-faqs') return <CandidateFaqs />;
      return <MyProfile />;
    }
    // My Profile is three pages (Step 97B); one component draws them, so
    // moving between them keeps what it has already loaded. Each is named,
    // because every subsection the menu lists keeps its rendering case here.
    if (activeSectionKey === 'my-role' || activeSubKey === 'my-membership' || activeSubKey === 'my-commitment') {
      return <MyProfile page={activeSubKey} />;
    }
    if (activeSectionKey === 'welcome') {
      return <HowToUse />;
    }
    if (activeSectionKey === 'dashboard') {
      return <WorkspaceDashboard onNavigate={(section, sub) => goTo(section, sub)} />;
    }
    if (activeSectionKey === 'calendar' && !activeSubKey) {
      return <WorkspaceCalendar onNavigate={(section, sub) => goTo(section, sub)} />;
    }
    if (!activeSubKey) return null;
    switch (activeSubKey) {
      case 'reports-upload':
        return <ReportUpload />;
      case 'reports-archive':
        return <FileManagement allowedDivisions={permissions.allowedDivisions} />;
      case 'reports-templates':
        return <ResourceManager
          category="reports_templates"
          title="Templates & Repositories"
          description="Your division's working material: model templates, report templates, code repositories and reference notes. Find one by name, type or division; each shows who added it and when."
          restrictDivisions={access.allowedDivisions}
          canViewOtherDivisions={access.canViewOtherDivisions}
          canManage={access.canManage('reports-templates')}
          flavour="documents"
        />;
      case 'reports-funds':
        return <FundsPerformances />;
      case 'reports-divisions':
        return <DivisionPagesEditor />;
      case 'people-members':
        return <MembersManagement />;
      // The Time Machine (Step 94B; the key keeps its Step 94 name, which
      // the role permissions are stored under).
      case 'people-rosters':
        return <TimeMachine />;
      // People > Network (Step 111): who is best placed in the network of the Society.
      case 'people-network':
        return <PeopleNetwork />;
      case 'people-alumni':
        return <AlumniManagement />;
      case 'people-invites':
        return <InvitesManagement />;
      case 'events-create':
        return <EventCreate />;
      case 'events-forms':
        return <EventForms />;
      case 'events-attendance':
        return <EventAttendance />;
      case 'events-on-display':
        return <AssociationOnDisplay />;
      case 'events-mine':
        return <MyEvents onNavigate={(section, sub) => goTo(section, sub)} />;
      case 'events-archive':
        return renderEventsManagement();
      case 'applications-setup':
        // Step 110: Application Page and Form & Questions, one page in two tabs.
        return (
          <ApplicationSetup
            tabs={pageTabs}
            activeTab={activeTab?.tab ?? null}
            onTab={(tab) => navigate(`${location.pathname}?tab=${tab}`, { replace: true })}
          />
        );
      case 'applications-website':
        return <ApplicationSettings />;
      case 'applications-screening':
        return <CandidatesManagement />;
      case 'applications-joiners':
        return <NewJoiners />;
      case 'applications-preview':
        // Step 106: the applicant's side, with a sample applicant.
        return <ApplicantPreview />;
      case 'applications-archive':
        // Step 125b: Past Rounds, the rounds before the website's form (President, Vice President, association account).
        return <EarlierRounds />;
      case 'applications-form':
        // "Form & Questions": one integrated page (form structure + division questions).
        return <FormSettings />;
      case 'applications-status':
        return <ApplicationStatus />;
      case 'applications-interview-calendar':
        return <InterviewCalendar />;
      case 'applications-calls':
        return <PhoneCalls />;
      case 'website-readings':
        return <ReadingsManagement />;
      case 'website-testimonials':
        return <TestimonialsManagement />;
      case 'website-partnerships':
        return <PartnershipsManagement />;
      case 'website-history':
        return <HistoryManagement />;
      case 'settings-users':
        return <UserManagement />;
      case 'settings-roles':
        return <RolePermissionsTable />;
      case 'settings-activity':
        return <ActivityManagement />;
      case 'settings-certificates':
        return <CertificateRegister />;
      case 'settings-declarations':
        return <SettingsDeclarations />;
      case 'settings-health':
        return <SettingsSystemHealth />;
      case 'smm-editorial':
        return <EditorialCalendar />;
      case 'smm-ads':
        return <AdsRegister />;
      case 'smm-social':
        return (
          <SocialTemplate
            tabs={pageTabs}
            activeTab={activeTab?.tab ?? null}
            onTab={(tab) => navigate(`${location.pathname}?tab=${tab}`, { replace: true })}
          />
        );
      case 'smm-graphics':
        return <ResourceManager category="smm_graphics" title="MIMS Graphics" description="The association's graphic assets: logos, marks, templates and ready-to-use graphics. Pictures show as pictures; find one by name or type, preview it full screen and download it." divisions={['none']} canManage={access.canManage('smm-graphics')} flavour="graphics" />;
      case 'smm-brand':
        return <BrandDesignSystem />;
      case 'ops-fee':
        return <MembershipFee />;
      case 'ops-treasury':
        return <Treasury />;
      case 'ops-forms':
        return <InternalForms />;
      case 'ops-external':
        return <ResourceManager category="external_relations" title="External Relations" description="Every partner, sponsor and institution the Society deals with: their contacts, agreements, files and links, kept for the next board." divisions={['none']} canManage={access.canManage('ops-external')} flavour="contacts" />;
      case 'settings-emails':
        // Step 116: three tabs, each with its own permission.
        return (
          <EmailsPage
            tabs={pageTabs}
            activeTab={activeTab?.tab ?? null}
            onTab={(tab) => navigate(`${location.pathname}?tab=${tab}`, { replace: true })}
          />
        );
      case 'ops-auto-emails':
        return <AutoEmails />;
      case 'settings-sent-emails':
        // Step 110: the register of the automatic emails sent, on its own page.
        return <AutoEmails view="register" />;
      case 'ops-docs':
        return <ResourceManager category="operations_statuto" title="Statute & Documents" description="Official association documents: the statute, drafts, university and CASA approval documents, and the Statute Bible. Pin the current versions so they are found first." divisions={['none']} canManage={access.canManage('ops-docs')} flavour="documents" />;
      case 'ops-newsletter':
        return <NewsletterManagement />;
      case 'website-pages':
        return <PagesVisibilityManagement />;
      case 'website-faqs':
        return <JoinFaqsManagement />;
      case 'career-templates':
        return (
          <CareerTemplate
            tabs={pageTabs}
            activeTab={activeTab?.tab ?? null}
            onTab={(tab) => navigate(`${location.pathname}?tab=${tab}`, { replace: true })}
          />
        );
      case 'career-linkedin':
        return <CareerLinkedIn />;
      case 'career-gpa':
        return <GpaConverter />;
      case 'career-brainteasers':
        return <Brainteasers />;
      case 'career-smart':
        return <CareerComingSoon key="smart" which="smart" />;
      case 'career-gmat':
        return <CareerComingSoon key="gmat" which="gmat" />;
      case 'career-ib':
        return <IbQuestions />;



      default:
        return renderPlaceholder(activeSub?.label ?? 'Coming soon', 'This section is under construction.');
    }
  };

  // An event's actions in the archive: whether the public website lists it,
  // then the one action the row is opened for (Edit, or Open for an alumni
  // call), and Delete in More, last and in red, behind a confirmation
  // (Step 98). The same controls on a phone, 44 px tall.
  const eventActions = (event: DbEvent, onWeb: boolean) => (
    <>
      {/* THE SWITCH SAYS WHAT IT DOES. It was a bare toggle beside
          the edit and delete buttons, and could have meant
          anything: published, archived, registration open.
          It controls one thing - whether this event is listed
          on the public Events page - so it is labelled with
          that, in words that change with its state. */}
      <label
        className="flex items-center gap-2 mr-1 border border-separator px-2.5 py-1.5 max-lg:min-h-11 cursor-pointer"
        title="Shows or hides this event on the public Events page of minervaims.org. It stays in this archive, the Calendar and Attendance either way."
      >
        <Globe className={`h-3.5 w-3.5 ${onWeb ? 'text-emerald-700' : 'text-muted-foreground'}`} aria-hidden="true" />
        <span className="flex flex-col leading-tight">
          <span className="text-[12px] uppercase tracking-[0.08em] text-muted-foreground">Public website</span>
          <span className={`text-xs ${onWeb ? 'text-emerald-700' : 'text-foreground'}`}>{onWeb ? 'Listed' : 'Not listed'}</span>
        </span>
        {togglingWebsite === event.id && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
        <Switch
          checked={onWeb}
          disabled={togglingWebsite === event.id}
          onCheckedChange={(v) => toggleWebsite(event, v)}
          aria-label={onWeb ? `Remove ${event.title} from the public website` : `List ${event.title} on the public website`}
        />
        <HelpDot page="events-archive" topic="website-toggle" />
      </label>
      {/* An Association on Display day's event follows the
          day: it is moved or deleted with the day, from its
          own page, and the server refuses it here. */}
      {event.aod_day_id ? (
        <button
          type="button"
          data-ro
          onClick={() => goTo('events', 'events-on-display')}
          className="text-xs text-accent underline underline-offset-2 max-w-[9rem] max-lg:min-h-11 text-left"
        >
          Managed in Association on Display
        </button>
      ) : event.event_type === 'alumni_call' ? (
        /* An alumni call opens in its own window, with its alumni
           and where it stands. Those who plan calls may change
           it even where the archive is read-only for them. */
        canEditAlumniCalls ? (
          <span data-ro-allow className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="h-11 w-11 lg:h-10 lg:w-10" onClick={() => setAlumniOpen(event)} aria-label={`Open ${event.title}`} title="Open"><Edit className="h-4 w-4" /></Button>
            <MoreMenu
              label={`More actions for ${event.title}`}
              title={event.title}
              triggerClassName="lg:h-10 lg:w-10"
              actions={[{ key: 'delete', label: 'Delete event', icon: Trash2, destructive: true, onSelect: () => handleDelete(event.id) }]}
            />
          </span>
        ) : (
          <Button variant="outline" size="icon" className="h-11 w-11 lg:h-10 lg:w-10" onClick={() => setAlumniOpen(event)} aria-label={`Open ${event.title}`} title="Open"><Eye className="h-4 w-4" /></Button>
        )
      ) : (
        <>
          <Button variant="outline" size="icon" className="h-11 w-11 lg:h-10 lg:w-10" onClick={() => openEditDialog(event)} aria-label={`Edit ${event.title}`} title="Edit"><Edit className="h-4 w-4" /></Button>
          {access.canManage('events-archive') && (
            <MoreMenu
              label={`More actions for ${event.title}`}
              title={event.title}
              triggerClassName="lg:h-10 lg:w-10"
              actions={[{ key: 'delete', label: 'Delete event', icon: Trash2, destructive: true, onSelect: () => handleDelete(event.id) }]}
            />
          )}
        </>
      )}
    </>
  );

  const renderEventsManagement = () => (
    <div>
      <AlumniCallDialog
        event={alumniOpen as unknown as EventRow | null}
        canEdit={canEditAlumniCalls}
        onOpenChange={(o) => { if (!o) setAlumniOpen(null); }}
        onSaved={fetchEvents}
      />
      {confirmDialog}
      <WorkspacePageHeader
        title="Event Archive"
        description="Every event of every type, newest first. The Public website switch on each one decides whether it is listed on the public Events page."
        actions={<>
          {/* Step 116: Create Event is opened from here, no longer from the menu. */}
          {(access.canView('events-create') || access.canManage('events-alumni-calls')) && (
            <Button className="font-body h-11 lg:h-10" data-new-event onClick={() => goTo('events', 'events-create')}>
              <Plus className="h-4 w-4 mr-2" aria-hidden="true" />New event
            </Button>
          )}

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="font-body h-11 lg:h-10" disabled={events.length === 0}>
                <Download className="h-4 w-4 mr-2" />Download CSV
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Download Events CSV</AlertDialogTitle>
                <AlertDialogDescription>
                  This will download a CSV file containing {events.length} event{events.length !== 1 ? 's' : ''}.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11 lg:h-10">Cancel</AlertDialogCancel>
                <AlertDialogAction className="h-11 lg:h-10" onClick={() => {
                  const columns: { key: keyof DbEvent; header: string }[] = [
                    { key: 'title', header: 'Title' },
                    { key: 'date', header: 'Date' },
                    { key: 'place', header: 'Place' },
                    { key: 'event_type', header: 'Type' },
                    { key: 'show_on_website', header: 'On website' },
                    { key: 'moderator', header: 'Moderator' },
                    { key: 'guest', header: 'Guests' },
                    { key: 'description', header: 'Description' },
                  ];
                  downloadCSV(events, columns, 'events.csv');
                  toast({ title: 'Download started', description: 'Events CSV is being downloaded.' });
                }}>Download</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {/* Event creation moved to Events → Create. This dialog edits existing events. */}
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogContent aria-describedby={undefined} className="max-w-lg max-h-[90vh] overflow-y-auto ws-form-touch">
              <DialogHeader>
                <DialogTitle className="font-serif">{editingEvent ? 'Edit Event' : 'Add New Event'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2"><Label htmlFor="title" className="font-body">Title *</Label>
                  <Input id="title" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Event title" required /></div>
                <div className="space-y-2"><Label htmlFor="date" className="font-body">Date *</Label>
                  <Input id="date" type="date" value={formData.date} onChange={(e) => setFormData({ ...formData, date: e.target.value })} required /></div>
                <div className="space-y-2"><Label htmlFor="place" className="font-body">{editingEvent?.online ? 'Meeting link *' : 'Place *'}</Label>
                  <Input id="place" value={formData.place} onChange={(e) => setFormData({ ...formData, place: e.target.value })} placeholder={editingEvent?.online ? 'https://...' : 'Event location'} required /></div>
                <div className="space-y-2"><Label htmlFor="moderator" className="font-body">Moderator (optional)</Label>
                  <Input id="moderator" value={formData.moderator} onChange={(e) => setFormData({ ...formData, moderator: e.target.value })} placeholder="e.g., John Smith, CEO at Company" /></div>
                <div className="space-y-2">
                  <Label className="font-body">Guests (optional)</Label>
                  {formData.guests.map((guest, index) => (
                    <div key={index} className="flex gap-2">
                      <Input value={guest} onChange={(e) => updateGuest(index, e.target.value)} placeholder={`Guest ${index + 1}, e.g., Jane Doe, Partner at Firm`} />
                      {formData.guests.length > 1 && (
                        <Button type="button" variant="outline" size="icon" onClick={() => removeGuestField(index)} aria-label={`Remove guest ${index + 1}`}><X className="h-4 w-4" aria-hidden /></Button>
                      )}
                    </div>
                  ))}
                  <Button type="button" variant="outline" size="sm" onClick={addGuestField} className="font-body"><Plus className="h-4 w-4 mr-2" />Add another guest</Button>
                </div>
                <div className="space-y-2"><Label htmlFor="description" className="font-body">Description (optional)</Label>
                  <Textarea id="description" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Event description" rows={3} /></div>
                <div className="flex items-center justify-between gap-4 rounded-lg border border-separator p-3">
                  <div>
                    <Label className="font-body">Show on the public website</Label>
                    <p className="text-xs text-muted-foreground font-body">When on, this event appears on the public Events page. Turn off for internal events (meetings, calls).</p>
                  </div>
                  <Switch aria-label="Show on the public website" checked={formData.show_on_website} onCheckedChange={(v) => setFormData({ ...formData, show_on_website: v })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="poster" className="font-body">Poster (optional)</Label>
                  {formData.poster_url && (
                    <div className="flex items-start gap-3">
                      {formData.poster_url.toLowerCase().endsWith('.pdf') ? (
                        <div className="w-24 h-32 border border-separator flex items-center justify-center bg-muted">
                          <span className="font-serif text-xs">PDF</span>
                        </div>
                      ) : (
                        <img src={formData.poster_url} alt="Poster preview" className="w-24 h-auto border border-separator" />
                      )}
                      <Button type="button" variant="outline" size="sm" onClick={() => setFormData({ ...formData, poster_url: '' })} className="font-body">
                        Remove
                      </Button>
                    </div>
                  )}
                  <Input
                    id="poster"
                    type="file"
                    accept="image/jpeg,image/png,image/jpg,application/pdf,.jpg,.jpeg,.png,.pdf"
                    disabled={isUploadingPoster}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePosterUpload(f); e.target.value = ''; }}
                  />
                  {isUploadingPoster && (
                    <p className="text-xs text-muted-foreground font-body">
                      <Loader2 className="inline h-3 w-3 mr-1 animate-spin" />Uploading poster...
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground font-body">
                    JPG, PNG or PDF. Any aspect ratio. Max 10 MB.
                  </p>
                </div>
                {isSubmitting && (
                  <div className="space-y-2"><Progress value={100} className="h-1 animate-pulse" />
                    <p className="text-xs text-muted-foreground text-center font-body">Saving event...</p></div>
                )}
                <div className="flex gap-4 pt-4">
                  <Button type="submit" className="flex-1 font-body h-11 lg:h-10" disabled={isSubmitting}>
                    {isSubmitting ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</>) : (editingEvent ? 'Update Event' : 'Create Event')}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)} className="font-body h-11 lg:h-10">Cancel</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          </>}
      />


      {/* Filters follow the standard filter/search format: flat corners,
          secondary (body) font, no labels above the fields. */}
      <div className="mb-8 pb-6 border-b border-separator">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input className="pl-10 font-body h-11 lg:h-10" placeholder="Search by title, place, moderator, guests" value={eventsSearchQuery} onChange={(e) => setEventsSearchQuery(e.target.value)} />
          </div>
          <select value={eventsYearFilter} onChange={(e) => setEventsYearFilter(e.target.value === 'all' ? 'all' : parseInt(e.target.value))}
            className="font-body bg-background border border-input px-3 h-11 lg:h-10 min-w-[130px]">
            <option value="all">All years</option>
            {eventsYears.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select value={eventsTypeFilter} onChange={(e) => setEventsTypeFilter(e.target.value as EventType | 'all')}
            className="font-body bg-background border border-input px-3 h-11 lg:h-10 min-w-[150px]">
            <option value="all">All types</option>
            {eventsTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <select value={eventsWebsiteFilter} onChange={(e) => setEventsWebsiteFilter(e.target.value as 'all' | 'on' | 'off')}
            className="font-body bg-background border border-input px-3 h-11 lg:h-10 min-w-[150px]">
            <option value="all">All events</option>
            <option value="on">On the website</option>
            <option value="off">Not on the website</option>
          </select>
        </div>
      </div>

      <p className="font-body text-small text-muted-foreground mb-6">
        Showing {paginatedEvents.length} of {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'}
        {eventsTotalPages > 1 && ` (page ${eventsCurrentPage} of ${eventsTotalPages})`}
      </p>

      {isEventsLoading ? (
        <WorkspaceLoader />
      ) : events.length === 0 ? (
        <Card><CardContent className="py-12 text-center space-y-3">
          <p className="font-body text-muted-foreground">No events yet.</p>
          {access.canView('events-create') && <Button variant="outline" className="font-body" onClick={() => goTo('events', 'events-create')}>Create an event</Button>}
        </CardContent></Card>
      ) : filteredEvents.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><p className="font-body text-muted-foreground">No events match the current filters.</p></CardContent></Card>
      ) : (
        <>
          <div className="space-y-0">
            {paginatedEvents.map((event, index) => {
              const onWeb = event.show_on_website !== false;
              const isPdf = (event.poster_url || '').toLowerCase().endsWith('.pdf');
              const typeLabel = eventTypeLabel(event.event_type);
              return (
                <div key={event.id} className={`flex items-start gap-3 py-3 ${index !== paginatedEvents.length - 1 ? 'border-b border-separator' : ''}`}>
                  {/* Compact poster thumbnail; an event without one carries the
                      association's mark instead of an empty box. */}
                  {event.poster_url ? (
                    isPdf ? (
                      <div className="w-24 h-32 shrink-0 border border-separator bg-muted flex items-center justify-center"><span className="font-serif text-xs">PDF</span></div>
                    ) : (
                      <img src={event.poster_url} alt="" className="w-24 h-32 shrink-0 object-cover border border-separator" />
                    )
                  ) : (
                    <div className="w-24 h-32 shrink-0 border border-separator bg-muted/40 flex items-center justify-center"><ImageIcon className="h-6 w-6 text-muted-foreground" /></div>
                  )}
                  {/* Details */}
                  <div className="flex-1 min-w-0 font-body">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-[12px] px-1.5 py-0.5 rounded bg-accent/10 text-accent">{typeLabel}</span>
                      <span className={`inline-flex items-center gap-1 text-[12px] px-1.5 py-0.5 rounded ${onWeb ? 'bg-emerald-50 text-emerald-700' : 'bg-muted text-muted-foreground'}`}>
                        <Globe className="h-3 w-3" />{onWeb ? 'On website' : 'Not on website'}
                      </span>
                      {event.event_type === 'company_visit' && event.interest_closes_at && (
                        <span className="text-[12px] px-1.5 py-0.5 rounded bg-muted text-foreground" title="Members and alumni register their interest; the President and the Vice President select the participants in Attendance.">Selects participants</span>
                      )}
                    </div>
                    <h3 className="font-serif text-lg text-foreground truncate">{event.title}</h3>
                    <div className="text-xs text-muted-foreground">
                      {event.date_tbc ? 'Date to be confirmed' : formatEventWhen(event, { weekday: false })} · {event.place}
                    </div>
                    {(event.moderator || (event.guest && event.guest.length > 0)) && (
                      <div className="text-xs text-muted-foreground mt-1 truncate">
                        {event.moderator && <>Moderator: {event.moderator}</>}
                        {event.moderator && event.guest && event.guest.length > 0 && ' · '}
                        {event.guest && event.guest.length > 0 && <>Guest{event.guest.length > 1 ? 's' : ''}: {event.guest.join(', ')}</>}
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2 lg:hidden">{eventActions(event, onWeb)}</div>
                  </div>
                  {/* Actions: beside the details on a computer, under them on a
                      phone, where the archive can be changed since Step 98. */}
                  <div className="hidden lg:flex items-center gap-2 shrink-0">{eventActions(event, onWeb)}</div>
                </div>
              );
            })}
          </div>
          {eventsTotalPages > 1 && (
            <nav className="flex justify-center mt-8" aria-label="Events Pagination">
              <ul className="flex items-center gap-1">
                <li><button onClick={() => setEventsCurrentPage(eventsCurrentPage - 1)} disabled={eventsCurrentPage === 1}
                  className="flex items-center gap-1 px-3 h-11 lg:h-auto lg:py-2 font-body text-sm border border-separator rounded hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed">
                  <ChevronLeft className="h-4 w-4" />Previous</button></li>
                {getEventsPageNumbers().map((page, i) => (
                  <li key={i}>{page === 'ellipsis' ? (
                    <span className="flex h-9 w-9 items-center justify-center"><MoreHorizontal className="h-4 w-4" /></span>
                  ) : (
                    <button onClick={() => setEventsCurrentPage(page)}
                      aria-current={eventsCurrentPage === page ? 'page' : undefined}
                      className={`h-11 w-11 lg:h-9 lg:w-9 font-body text-sm border rounded ${eventsCurrentPage === page ? 'border-primary bg-primary text-primary-foreground' : 'border-separator hover:bg-muted'}`}>
                      {page}</button>
                  )}</li>
                ))}
                <li><button onClick={() => setEventsCurrentPage(eventsCurrentPage + 1)} disabled={eventsCurrentPage === eventsTotalPages}
                  className="flex items-center gap-1 px-3 h-11 lg:h-auto lg:py-2 font-body text-sm border border-separator rounded hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed">
                  Next<ChevronRight className="h-4 w-4" /></button></li>
              </ul>
            </nav>
          )}
        </>
      )}
    </div>
  );

  // ────────────────────────────────────────────────────────────────────────────
  // Render shell
  // ────────────────────────────────────────────────────────────────────────────

  // Mobile shell: same navigation data and the same content renderer, laid
  // out for a small screen. The desktop layout below stays untouched.
  if (!isDesktop) {
    return (
      <>
        <Helmet>
          <title>{documentTitle}</title>
          {/* The workspace is behind authentication: a crawler that
              requests it receives a sign-in page, and indexing that under
              every workspace address helps nobody. */}
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
        <MobileWorkspaceShell
          nav={visibleNav}
          activeSectionKey={activeSectionKey}
          activeSubKey={activeSubKey}
          onSearch={openSearchTarget}
          onNavigate={(sectionKey, subKey) => goTo(sectionKey, subKey)}
          roleLabel={roleLabel}
          email={user.email ?? ''}
          name={identityName}
          photoUrl={memberPhotoUrl}
          onWebsite={() => navigate('/')}
          onSignOut={logOut}
          applicant={isCandidate}
        >
          <ReadOnlyRegion resource={openResource} readOnly={subsectionReadOnly} />
          {/* The same loader the workspace already shows while a page's
              data is arriving, so a page whose chunk is still in flight
              and a page whose rows are still in flight look identical:
              there is one waiting state in the workspace, not two. */}
          <WorkspacePageBoundary resetKey={`${activeSectionKey ?? ''}/${activeSubKey ?? ''}`} onDashboard={activeSectionKey === 'dashboard' ? undefined : () => goTo('dashboard', null)} waiting={<WorkspaceLoader />}>
            <Suspense fallback={<WorkspaceLoader />}>{renderContent()}</Suspense>
          </WorkspacePageBoundary>
        </MobileWorkspaceShell>
      </>
    );
  }

  return (
    <>
    <Helmet>
      <title>{documentTitle}</title>
          {/* The workspace is behind authentication: a crawler that
              requests it receives a sign-in page, and indexing that under
              every workspace address helps nobody. */}
          <meta name="robots" content="noindex, nofollow" />
    </Helmet>
    <div className={`ws-flat ${shellHeight} w-full flex bg-background overflow-hidden${scaled ? ' ws-scale' : ''}`}>
      {/* Step 130: past the menus to the page, for the keyboard. */}
      <SkipLink target="ws-content" label="Skip to the page" />
      <ContactPrompt onGoToProfile={() => goTo('my-role', null)} />
      {/* Nav column */}
      {/* The guided tours (Step 106): started from How To Use or the help. */}
      <TourHost />
      {/* Step 128: the six-digit code before a sensitive change. */}
      <StepUpHost />
      <aside
        data-tour="nav"
        className="minerva-nav flex flex-col bg-accent text-accent-foreground transition-[width] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] shrink-0 overflow-hidden"
        style={{ width: navExpanded ? 240 : 72 }}
      >
        {/* Logo */}
        <div className="shrink-0 flex items-center justify-center px-4 h-20">
          <Link to="/" title="Return to homepage" className="flex items-center justify-center">
            <img src={logoWhite} alt="Minerva - Return to homepage" className="h-14 w-14 shrink-0" />
          </Link>
        </div>

        {/* Nav items (scrollable) */}
        <nav className="flex-1 overflow-y-auto py-3">
          {visibleNav.map((section) => {
            const isActive = section.key === activeSectionKey;
            return (
              <button
                key={section.key}
                onClick={() => handleNavClick(section)}
                title={!navExpanded ? section.label : undefined}
                className={`group w-full flex items-center gap-3 px-4 h-14 text-left transition-colors tracking-wide ${
                  isActive ? 'bg-background/15' : 'hover:bg-background/10'
                } ${navExpanded ? '' : 'justify-center'}`}
                style={{ fontFamily: '"Times New Roman", Times, serif' }}
              >
                <section.Icon className="h-6 w-6 shrink-0" />
                <span
                  className={`text-lg whitespace-nowrap transition-opacity duration-200 ${
                    navExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none w-0 overflow-hidden'
                  }`}
                >
                  {section.label}
                </span>
              </button>
            );
          })}
        </nav>


        {/* Collapse toggle */}
        <div className="shrink-0 p-2">
          <button
            onClick={() => setNavExpanded((v) => !v)}
            className={`w-full flex items-center gap-3 px-2 h-10 hover:bg-background/10 transition-colors ${navExpanded ? '' : 'justify-center'}`}
            title={navExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-label={navExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-expanded={navExpanded}
            style={{ fontFamily: '"Times New Roman", Times, serif' }}
          >
            {navExpanded ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
            {navExpanded && <span className="text-sm opacity-80 tracking-wide">{"\n\n"}</span>}
          </button>
        </div>
      </aside>

      {/* Right side */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top strip */}
        <div className="shrink-0 h-20 flex items-center justify-between gap-6 px-6 bg-muted/40 border-b border-separator">
          {/* The reader, on one line (Step 110): it takes the room the strip
              has left beside the search and the two buttons. */}
          <div data-tour="role" className="min-w-0 max-w-[48rem] flex-1">
            {/* Step 116: the picture opens My Profile's plain address, which is
                Personal Information for a member and the profile for an applicant. */}
            <WorkspaceIdentity name={identityName} roleLabel={roleLabel} email={user.email ?? ''} photoUrl={memberPhotoUrl} onOpenProfile={() => goTo('my-role', null)} />
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <WorkspaceSearch onNavigate={openSearchTarget} />
            <div data-tour="leave" className="flex items-center gap-3">
            <Button
              variant="outline"
              className="text-base"
              onClick={() => navigate('/')}
              style={{ fontFamily: '"Times New Roman", Times, serif' }}
            >
              <Globe className="h-4 w-4 mr-2" />Return to Website
            </Button>
            <Button
              variant="outline"
              className="text-base"
              onClick={logOut}
              style={{ fontFamily: '"Times New Roman", Times, serif' }}
            >
              <LogOut className="h-4 w-4 mr-2" />Log Out
            </Button>
            </div>
          </div>
        </div>

        {/* Body row */}
        <div className="flex-1 min-h-0 flex">
          {/* Submenu panel */}
          <div
            className="bg-muted/30 border-r border-separator overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] shrink-0"
            style={{ width: submenuOpen && activeSection && menuItems(activeSection).length > 0 ? 240 : 0 }}

          >
            {activeSection && menuItems(activeSection).length > 0 && (
              <div data-tour="subnav" className="w-[240px] h-full flex flex-col">
                <div className="shrink-0 h-14 flex items-center justify-between px-4">
                  <h3 className="font-serif text-[19px] text-accent tracking-wide">{activeSection.label}</h3>
                  <button
                    onClick={() => setSubmenuOpen(false)}
                    className="h-7 w-7 flex items-center justify-center hover:bg-background"
                    title="Hide submenu"
                    aria-label="Hide submenu"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>
                <div ref={submenuList} className="relative flex-1 overflow-y-auto py-3">
                  {menuItems(activeSection).map((si) => {
                    // Step 116: a page opened from a button (Upload Report)
                    // marks the entry it belongs to (Report Archive).
                    const isActive = isMenuItemActive(activeSection, si, activeSubKey);
                    return (
                      <button
                        key={si.key}
                        data-tour={`page-${si.key}`}
                        data-glide={si.key}
                        onClick={() => activeSection && goTo(activeSection.key, si.key)}
                        // Fetch the page while the pointer is still on its
                        // name, so the pages the idle sweep has not reached
                        // yet open with nothing to wait for either.
                        onPointerEnter={() => warmSubsectionChunk(si.key)}
                        onFocus={() => warmSubsectionChunk(si.key)}
                        className={`relative w-full text-left px-4 h-11 flex items-center transition-colors text-[17px] ${
                          isActive ? `text-accent font-medium${glide ? '' : ' bg-[#ece9f4]'}` : 'text-foreground hover:bg-background/60'
                        }`}
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      >
                        {/* Step 124: the band lives in the page's own item, so
                            it is always on it; it glides in from the item left
                            (useGlideMarker). */}
                        {isActive && glide && (
                          <span aria-hidden="true" className="ws-glide" data-ws-glide data-motion>
                            <span className="ws-glide__bar" />
                          </span>
                        )}
                        <span className="relative z-[1]">{si.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Content area */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* Breadcrumb strip.
                NOT ON THE DASHBOARD, and only there. The Dashboard is one
                screen with no subsections, so "Minerva Workspace /
                Dashboard" tells the reader what the highlighted item in
                the rail beside it already says, and spends 56px of the
                height the page is trying to fit into. Every other section
                keeps it exactly as it was. */}
            {activeSectionKey !== 'dashboard' && (
              <div className="shrink-0 h-14 flex items-center gap-3 px-6">
                {!submenuOpen && activeSection && menuItems(activeSection).length > 1 && (
                  <button
                    onClick={() => setSubmenuOpen(true)}
                    className="h-7 w-7 flex items-center justify-center hover:bg-muted"
                    title="Show submenu"
                    aria-label="Show submenu"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
                <nav data-tour="place" className="font-body text-sm text-muted-foreground flex items-center gap-2">
                  <span>Minerva Workspace</span>
                  {activeSection && <><span>/</span><span>{activeSection.label}</span></>}
                  {activeSub && <><span>/</span><span className="text-foreground">{activeSub.label}</span></>}
                </nav>
              </div>
            )}

            {/* Scrollable content. `relative` so the workspace loader can fill
                and centre within exactly this pane (the portion that loads). */}
            {/* `ws-fab-clear` leaves room at the end of every page but the
                Dashboard and the Calendar, so the round help button never
                covers the last row (Step 98). */}
            <div id="ws-content" data-ws-pane tabIndex={-1} className={`flex-1 overflow-y-auto px-6 py-6 relative ${isProtectedPage(activeSectionKey) ? '' : 'ws-fab-clear'}`}>
              <HelpProvider>
                <ReadOnlyRegion resource={openResource} readOnly={subsectionReadOnly} />
                {/* The same loader the workspace already shows while a
                    page's data is arriving, so a page whose chunk is still
                    in flight and a page whose rows are still in flight look
                    identical: there is one waiting state in the workspace,
                    not two. It fills this pane because the pane is
                    `relative`, exactly as WorkspaceLoader is written for. */}
                <WorkspacePageBoundary resetKey={`${activeSectionKey ?? ''}/${activeSubKey ?? ''}`} onDashboard={activeSectionKey === 'dashboard' ? undefined : () => goTo('dashboard', null)} waiting={<WorkspaceLoader />}>
                  <Suspense fallback={<WorkspaceLoader />}>{renderContent()}</Suspense>
                </WorkspacePageBoundary>
                {/* CONTEXTUAL HELP, ON EVERY PAGE INCLUDING AN APPLICANT'S.
                    The floating question mark used to be withheld from
                    applicants, which is exactly backwards: a member has a
                    role, a manual and colleagues to ask, while an applicant
                    is a stranger to the association meeting a workspace for
                    the first time and with a place at stake. Their four
                    pages now carry the same button and the same sliding
                    panel, reading guide entries written for them.
                    `helpPageKey` is what routes to those entries: My
                    Profile is one page for two very different readers, and
                    a member's help for it is wrong for an applicant. */}
                {resolution.status === 'ok' && (
                  <PageHelpButton page={helpPageKey(activeSubKey ?? activeSectionKey ?? '', isCandidate)} />
                )}
              </HelpProvider>
            </div>
          </div>
        </div>
      </div>
    </div>
    </>
  );
};

export default MinervaWorkspace;
