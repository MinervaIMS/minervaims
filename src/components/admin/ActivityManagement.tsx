import { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Download, Search } from 'lucide-react';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { formatStamp } from '@/lib/event-time';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { ColumnFilter } from '@/components/admin/ColumnFilter';
import { ClearFilters } from '@/components/shared/ClearFilters';
import { FilterSheet, type FilterGroup } from '@/components/admin/kit/Filters';
import { RecordCard, RecordList, Detail } from '@/components/admin/kit/RecordCard';
import { REGISTER_HEAD, RegisterFrame } from '@/components/admin/kit/Register';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { downloadCSV } from '@/lib/download-utils';
import { cn } from '@/lib/utils';
import { roleLabel as composeRoleLabel } from '@/lib/roles';
import { activitySentence, functionOfEntry, isAutomatic } from '@/lib/activity-sentences';
import { Switch } from '@/components/ui/switch';

interface ActivityLog {
  id: string;
  user_id: string;
  user_email: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_name: string | null;
  section: string | null;
  subsection: string | null;
  details: unknown;
  created_at: string;
}

// Where an entry happened: new entries carry section/subsection explicitly;
// older entries fall back to a mapping from their entity type.
const legacyPlace: Record<string, { section: string; subsection: string }> = {
  event: { section: 'Events', subsection: 'Event archive' },
  alumnus: { section: 'People', subsection: 'Alumni' },
  file: { section: 'Reports', subsection: 'Report archive' },
  team_member: { section: 'People', subsection: 'Members' },
  reading: { section: 'Website', subsection: 'Readings' },
  page_visibility: { section: 'Website', subsection: 'Pages' },
  user_role: { section: 'Settings', subsection: 'Users' },
  fee_period: { section: 'Operations', subsection: 'Membership fees' },
};
// Step 116: pages that moved or were renamed are read under their name
// today, whenever the entry was written (the entries are never rewritten,
// and the functions keep writing the names they were deployed with), so
// one page's history is one filter.
const MOVED_PLACE: Record<string, { section: string; subsection: string }> = {
  'recruiting|interview calendar': { section: 'Recruiting', subsection: 'Technical Interviews' },
  'recruiting|phone calls': { section: 'Recruiting', subsection: 'Phone Interviews' },
  'people|invites': { section: 'Settings', subsection: 'Invites' },
  'reports|division pages': { section: 'Website', subsection: 'Division Pages' },
  'settings|automatic emails': { section: 'Settings', subsection: 'Emails' },
  'website|automatic emails': { section: 'Settings', subsection: 'Emails' },
  'settings|sent emails': { section: 'Settings', subsection: 'Emails' },
  'website|newsletter': { section: 'Settings', subsection: 'Emails' },
};
const placeOf = (a: ActivityLog): { section: string; subsection: string } => {
  const place = a.section
    ? { section: a.section, subsection: a.subsection ?? '' }
    : legacyPlace[a.entity_type] ?? { section: 'Workspace', subsection: a.entity_type };
  return MOVED_PLACE[`${place.section}|${place.subsection}`.toLowerCase()] ?? place;
};

const ACTIVITIES_PER_PAGE = 25;

// Action labels for display
const actionLabels: Record<string, string> = {
  create: 'Created',
  update: 'Updated',
  delete: 'Deleted',
  reorder: 'Reordered',
  status_change: 'Changed the status of',
  registration: 'Registered for',
  approval: 'Approved',
  rejection: 'Rejected',
  upload: 'Uploaded',
  download: 'Downloaded',
  open: 'Opened',
  close: 'Closed',
  send: 'Sent',
};

// =====================================================================
// WHAT KIND OF THING WAS TOUCHED.
// ---------------------------------------------------------------------
// The first group is the historic set, written by the client when the
// log was a client-side feature. The second is what the server-side
// audit writes: the name of the function that handled the request, minus
// its prefix, which is the one label that is guaranteed to exist for
// every entry however the request was shaped. Spelling them here turns
// "Updated smm" into "Updated an editorial item".
// =====================================================================
const entityLabels: Record<string, string> = {
  event: 'event',
  alumnus: 'alumnus',
  file: 'file',
  team_member: 'team member',
  reading: 'reading',
  manual: 'manual',
  page_visibility: 'page',
  newsletter_subscriber: 'newsletter subscriber',
  // Server-side audit entries, named after the function that wrote them.
  alumni: 'alumni record',
  'alumni-calls': 'alumni call',
  aod: 'Association on Display day',
  applications: 'application',
  'auto-emails': 'automatic email',
  calendar: 'calendar entry',
  'career-files': 'Career file',
  'membership-certificate': 'membership certificate',
  'brand-kit': 'design system package',
  events: 'event',
  'event-reg': 'event registration',
  fees: 'fee collection',
  files: 'report',
  funds: 'fund performance',
  history: 'timeline entry',
  interviews: 'interview slot',
  'join-faqs': 'admissions question',
  members: 'member',
  readings: 'reading',
  resources: 'resource',
  settings: 'application setting',
  smm: 'editorial item',
  team: 'team member',
  testimonials: 'testimonial',
  treasury: 'treasury entry',
  users: 'user account',
  // Since Step 90: the remaining functions, and the writes the workspace
  // makes straight to a table (recorded by the database's audit trigger).
  'event-reminders': 'registration reminder',
  invites: 'invitation',
  'applicant-notify': 'application',
  'submit-application': 'application',
  'member-profile': 'profile',
  'register-event': 'event registration',
  'internal-forms': 'form',
  'career-brainteasers': 'brainteaser',
  export: 'export',
  calendar_entries: 'calendar entry',
  exam_sessions: 'exam session',
  gpa_calculations: 'GPA comparison',
  newsletter_subscribers: 'newsletter subscriber',
  onboarding_progress: 'onboarding checklist',
  report_deadlines: 'report deadline',
  // Step 97.
  'recruiting-calls': 'phone call',
  declarations: 'signed document',
};

// =====================================================================
// WHAT AN ENTRY SAYS (Step 110).
// ---------------------------------------------------------------------
// An entry recorded since Step 110 carries its own sentence, written by
// the server when the action happened (`details.summary`, from
// activity-sentences.ts). An older one is worded now from the same
// sentences, using what it kept: the function that recorded it and the
// request (`details.request`), or the table of a direct write. Only an
// entry from before the server kept the request falls back to the old
// wording.
//
// THE WORKSPACE'S OWN ACTIONS ARE NOT A PERSON'S. The clean-up the Report
// Archive runs whenever it is opened used to read "Deleted a report" by
// whoever opened it. Such actions are marked automatic, hidden unless
// asked for, and since Step 110 recorded only when they changed something.
// =====================================================================
/** The actions whose stored sentence was worded wrongly and is reread (Step 112). */
const REWORDED = new Set(['career-ib:answer']);
type EntryDetails = { summary?: string; request?: string; automatic?: boolean; source?: string; table?: string } & Record<string, unknown>;
const detailsOf = (a: ActivityLog): EntryDetails =>
  (a.details && typeof a.details === 'object' ? a.details as EntryDetails : {});
const fnOf = (a: ActivityLog): string => {
  const d = detailsOf(a);
  return d.source === 'direct' && d.table ? `table:${d.table}` : functionOfEntry(a.entity_type);
};
const isAutomaticEntry = (a: ActivityLog): boolean => {
  const d = detailsOf(a);
  return d.automatic === true || (!!d.request && isAutomatic(fnOf(a), d.request));
};

/** True when the server recorded the request as refused rather than done. */
const wasRefused = (a: ActivityLog): boolean =>
  !!a.details && typeof a.details === 'object'
  && (a.details as { outcome?: string }).outcome === 'refused';

// Role labels for display
const roleLabels: Record<string, string> = {
  admin: 'Admin',
  president: 'President',
  vice_president: 'Vice President',
  head_of_asset_management: 'Head of Asset Management',
  head_of_equity: 'Head of Equity',
  head_of_investment: 'Head of Investment',
  head_of_macro: 'Head of Macro',
  head_of_portfolio: 'Head of Portfolio',
  head_of_quant: 'Head of Quant',
  head_of_operations: 'Head of Operations',
  head_of_media: 'Head of Media',
  portfolio_manager: 'Portfolio Manager',
  member: 'Member',
};

export default function ActivityManagement() {
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<string[]>([]);
  const [sectionFilter, setSectionFilter] = useState<string[]>([]);
  const [userFilter, setUserFilter] = useState<string[]>([]);
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [currentPage, setCurrentPage] = useState(1);
  // The workspace's automatic actions, hidden unless asked for (Step 110).
  const [showAutomatic, setShowAutomatic] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchActivities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchActivities = async () => {
    try {
      // EVERY ENTRY, NOT THE FIRST THOUSAND. A read returns at most a
      // thousand rows at a time, and since Step 90 ninety days of the log
      // can be several thousand: read it page by page, newest first, until
      // it runs out (bounded, so a runaway table cannot hang the page).
      const PAGE = 1000;
      const MAX = 60000;
      const all: ActivityLog[] = [];
      for (let from = 0; from < MAX; from += PAGE) {
        const { data, error } = await supabase
          .from('activity_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .range(from, from + PAGE - 1);
        if (error) throw error;
        all.push(...((data || []) as ActivityLog[]));
        if (!data || data.length < PAGE) break;
      }
      setActivities(all);
    } catch (error) {
      console.error('Error fetching activities:', error);
      toast({
        title: 'Error',
        description: 'Failed to fetch activity logs',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Column filter options are built over the whole log.
  const actionOptions = useMemo(() =>
    [...new Set(activities.map((a) => a.action))].sort()
      .map((a) => ({ value: a, label: actionLabels[a] || a.replace(/_/g, ' ') })), [activities]);
  const sectionOptions = useMemo(() =>
    [...new Set(activities.map((a) => placeOf(a).section))].sort()
      .map((s) => ({ value: s, label: s })), [activities]);
  const userOptions = useMemo(() => {
    const seen = new Map<string, string>();
    activities.forEach((a) => { if (!seen.has(a.user_id)) seen.set(a.user_id, a.user_email); });
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, email]) => ({ value: id, label: email }));
  }, [activities]);

  const getActivityDescription = (activity: ActivityLog) => {
    const d = detailsOf(activity);
    // A sentence corrected since it was written (Step 112) is reread through
    // the sentences, never rewritten in the log: an IB question answered to
    // practise read "Edited an IB answer", which members cannot do.
    if (d.request && REWORDED.has(`${fnOf(activity)}:${d.request}`)) {
      return activitySentence({ fn: fnOf(activity), action: d.request, verb: activity.action, name: activity.entity_name, details: d });
    }
    if (typeof d.summary === 'string' && d.summary.trim()) return d.summary;
    if (d.source === 'direct' && d.table) {
      return activitySentence({ fn: `table:${d.table}`, action: activity.action, verb: activity.action, name: activity.entity_name, details: d });
    }
    if (d.request) {
      return activitySentence({ fn: fnOf(activity), action: d.request, verb: activity.action, name: activity.entity_name, details: d });
    }
    const actionLabel = actionLabels[activity.action] || activity.action;
    const entityLabel = entityLabels[activity.entity_type] || activity.entity_type;

    if (activity.action === 'reorder') {
      const details = activity.details as { count?: number; division?: string; type?: string } | null;
      const count = details?.count || 'multiple';
      if (activity.entity_type === 'team_member' && details?.division) {
        return `${actionLabel} ${count} team members in "${details.division}"`;
      }
      if (activity.entity_type === 'reading' && details?.type) {
        return `${actionLabel} ${count} readings in "${details.type}"`;
      }
      return `${actionLabel} ${count} ${entityLabel}s`;
    }

    if (activity.entity_name) {
      return `${actionLabel} ${entityLabel} "${activity.entity_name}"`;
    }

    return `${actionLabel} a ${entityLabel}`;
  };

  // Filter activities

  // Every filter on this register, and the way back out of all of them.
  const activeFilterCount = (actionFilter.length > 0 ? 1 : 0) + (sectionFilter.length > 0 ? 1 : 0) + (userFilter.length > 0 ? 1 : 0) + (search.trim() ? 1 : 0);
  const clearAllFilters = () => {
    setActionFilter([]);
    setSectionFilter([]);
    setUserFilter([]);
    setSearch('');
  };

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((activity) => {
      if (!showAutomatic && isAutomaticEntry(activity)) return false;
      if (actionFilter.length > 0 && !actionFilter.includes(activity.action)) return false;
      if (sectionFilter.length > 0 && !sectionFilter.includes(placeOf(activity).section)) return false;
      if (userFilter.length > 0 && !userFilter.includes(activity.user_id)) return false;
      if (startDate || endDate) {
        const activityDate = new Date(activity.created_at);
        if (startDate && activityDate < startDate) return false;
        if (endDate) {
          const endOfDay = new Date(endDate);
          endOfDay.setHours(23, 59, 59, 999);
          if (activityDate > endOfDay) return false;
        }
      }
      if (q) {
        const hay = `${activity.user_email} ${activity.entity_name ?? ''} ${getActivityDescription(activity)} ${placeOf(activity).section} ${placeOf(activity).subsection}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities, search, actionFilter, sectionFilter, userFilter, startDate, endDate, showAutomatic]);
  const automaticCount = useMemo(() => activities.filter(isAutomaticEntry).length, [activities]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, actionFilter, sectionFilter, userFilter, startDate, endDate, showAutomatic]);

  // Clear date filter
  const clearDateFilter = () => {
    setStartDate(undefined);
    setEndDate(undefined);
  };

  // CSV download handler
  const handleDownloadCSV = () => {
    const csvColumns: { key: keyof ActivityLog; header: string }[] = [
      { key: 'user_email', header: 'User Email' },
      { key: 'user_role', header: 'Role at the time' },
      { key: 'action', header: 'Action' },
      { key: 'section', header: 'Section' },
      { key: 'subsection', header: 'Subsection' },
      { key: 'entity_type', header: 'Entity Type' },
      { key: 'entity_name', header: 'Entity Name' },
      { key: 'created_at', header: 'Date' },
    ];
    // Export with the legacy fallback applied, so old rows also carry a place.
    const exportRows = filteredActivities.map((a) => ({ ...a, section: placeOf(a).section, subsection: placeOf(a).subsection }));
    downloadCSV(exportRows, csvColumns, `activity-logs-${new Date().toISOString().split('T')[0]}.csv`);
    toast({
      title: 'Success',
      description: `Downloaded ${filteredActivities.length} activity logs`,
    });
  };

  // Pagination
  const totalPages = Math.ceil(filteredActivities.length / ACTIVITIES_PER_PAGE);
  const startIndex = (currentPage - 1) * ACTIVITIES_PER_PAGE;
  const paginatedActivities = useMemo(
    () => filteredActivities.slice(startIndex, startIndex + ACTIVITIES_PER_PAGE),
    [filteredActivities, startIndex]
  );

  const getPageNumbers = (): (number | 'ellipsis')[] => {
    const pages: (number | 'ellipsis')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('ellipsis');
      for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
        pages.push(i);
      }
      if (currentPage < totalPages - 2) pages.push('ellipsis');
      pages.push(totalPages);
    }
    return pages;
  };

  // On Rome's clock with the zone named, like every time in the workspace.
  const formatDateTime = (dateStr: string) => formatStamp(dateStr);
  // On a phone (Step 112), an entry in two short lines: the time without
  // the zone and the year of this year, and the person by their address's
  // name, so more entries fit on one screen.
  const shortStamp = (dateStr: string) => {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
  };
  const shortWho = (email: string) => (email || '').split('@')[0] || 'Someone';

  if (isLoading) {
    return (
      <div>
        <WorkspacePageHeader
          title="Activity Log"
          description="Every meaningful action in the workspace is recorded here for accountability and security."
        />
        <WorkspaceLoader />
      </div>
    );
  }

  return (
    <div id="activity-section">
      <WorkspacePageHeader
        title="Activity Log"
        description="Who did what, where and when, with the role they held at the time."
        actions={
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="font-body h-11 lg:h-10">
                <Download className="h-4 w-4 mr-2" />
                Download CSV
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Download Activity Logs</AlertDialogTitle>
                <AlertDialogDescription>
                  This will download {filteredActivities.length} activity log{filteredActivities.length !== 1 ? 's' : ''} as a CSV file.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11 lg:h-10">Cancel</AlertDialogCancel>
                <AlertDialogAction className="h-11 lg:h-10" onClick={handleDownloadCSV}>Download</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        }
      />

      {/* Search bar and date range above the table; the other filters live in
          the table header row (the same pattern as People > Members). */}
      <div className="mb-4 flex flex-col sm:flex-row gap-3 sm:items-center flex-wrap">
        <div className="relative max-w-md flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-10 font-body h-11 lg:h-10" placeholder="Search by user, item or description" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <FilterSheet
          groups={[
            { key: 'user', label: 'User', options: userOptions, selected: userFilter, onChange: setUserFilter },
            { key: 'section', label: 'Section', options: sectionOptions, selected: sectionFilter, onChange: setSectionFilter },
            { key: 'action', label: 'Action', options: actionOptions, selected: actionFilter, onChange: setActionFilter },
          ] as FilterGroup[]}
          shown={filteredActivities.length}
          noun={{ one: 'entry', many: 'entries' }}
          onClearAll={clearAllFilters}
        />
        <ClearFilters count={activeFilterCount} onClear={clearAllFilters} size="sm" className="mt-3 max-lg:mt-0 max-lg:h-11" />
        {/* The workspace's own actions (Step 110): off by default, so the
            log reads as what people did. `data-ro`: it only filters. */}
        {automaticCount > 0 && (
          <label className="flex min-h-11 items-center gap-2 font-body text-sm text-muted-foreground lg:min-h-0">
            <Switch data-ro checked={showAutomatic} onCheckedChange={setShowAutomatic} aria-label="Show the workspace's automatic actions" />
            Automatic actions ({automaticCount})
          </label>
        )}
        <Popover>
          <PopoverTrigger asChild>
            <button className={cn('font-body bg-background border border-input px-3 h-11 lg:h-10 min-w-[130px] text-left', !startDate && 'text-muted-foreground')}>
              {startDate ? format(startDate, 'd MMM yyyy') : 'From date'}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={startDate} onSelect={setStartDate} initialFocus className={cn('p-3 pointer-events-auto')} />
          </PopoverContent>
        </Popover>
        <Popover>
          <PopoverTrigger asChild>
            <button className={cn('font-body bg-background border border-input px-3 h-11 lg:h-10 min-w-[130px] text-left', !endDate && 'text-muted-foreground')}>
              {endDate ? format(endDate, 'd MMM yyyy') : 'To date'}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={endDate} onSelect={setEndDate} initialFocus className={cn('p-3 pointer-events-auto')} />
          </PopoverContent>
        </Popover>
        {(startDate || endDate) && (
          <button onClick={clearDateFilter} className="font-body h-11 lg:h-10 px-3 text-muted-foreground hover:text-foreground transition-colors">
            Clear
          </button>
        )}
        <HelpDot page="settings-activity" topic="filters" />
      </div>

      <p className="font-body text-small text-muted-foreground mb-4">
        Showing {paginatedActivities.length} of {filteredActivities.length} {filteredActivities.length === 1 ? 'entry' : 'entries'}
        {totalPages > 1 && ` (page ${currentPage} of ${totalPages})`}
      </p>

      {filteredActivities.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><p className="font-body text-muted-foreground">No activities match the current filters.</p></CardContent></Card>
      ) : (
        <>
        {/* On a phone, a compact card per entry (Step 112): what happened,
            then who, when and where on one small line. The role at the time
            and the full address are in the computer's table. */}
        <RecordList label="Activity">
          {paginatedActivities.map((activity) => {
            const place = placeOf(activity);
            return (
              <RecordCard
                key={activity.id}
                title={(
                  <span className="block text-sm leading-snug" data-activity-compact>
                    {getActivityDescription(activity)}
                    {wasRefused(activity) && (
                      <span className="ml-2 whitespace-nowrap rounded bg-red-50 px-1.5 py-0.5 text-[12px] uppercase tracking-wider text-red-700">refused</span>
                    )}
                    {isAutomaticEntry(activity) && (
                      <span className="ml-2 whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-[12px] uppercase tracking-wider text-muted-foreground">automatic</span>
                    )}
                  </span>
                )}
                meta={<span title={`${activity.user_email} · ${formatDateTime(activity.created_at)}`}>{shortWho(activity.user_email)} · {shortStamp(activity.created_at)} · {place.section}{place.subsection ? ` › ${place.subsection}` : ''}</span>}
              />
            );
          })}
        </RecordList>
        <RegisterFrame>
          <table className="w-full text-left font-body text-sm">
            <thead className={REGISTER_HEAD}>
              <tr>
                <th className="px-3 py-2 font-normal whitespace-nowrap">When</th>
                <th className="px-3 py-2 font-normal"><ColumnFilter label="User" options={userOptions} selected={userFilter} onChange={setUserFilter} /></th>
                <th className="px-3 py-2 font-normal">Role at the time</th>
                <th className="px-3 py-2 font-normal"><ColumnFilter label="Section" options={sectionOptions} selected={sectionFilter} onChange={setSectionFilter} /></th>
                <th className="px-3 py-2 font-normal"><ColumnFilter label="Action" options={actionOptions} selected={actionFilter} onChange={setActionFilter} /></th>
                <th className="px-3 py-2 font-normal">Description</th>
              </tr>
            </thead>
            <tbody>
              {paginatedActivities.map((activity) => {
                const place = placeOf(activity);
                return (
                  <tr key={activity.id} className="border-t border-separator align-top">
                    <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{formatDateTime(activity.created_at)}</td>
                    <td className="px-3 py-2 text-foreground">{activity.user_email}</td>
                    <td className="px-3 py-2 whitespace-nowrap" title="Role held at the moment of the action. It never changes retroactively.">
                      {roleLabels[activity.user_role] || composeRoleLabel(activity.user_role as never, null)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-[12px] px-1.5 py-0.5 bg-accent/10 text-accent whitespace-nowrap">
                        {place.section}{place.subsection ? ` › ${place.subsection}` : ''}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{actionLabels[activity.action] || activity.action.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-2">
                      {getActivityDescription(activity)}
                      {/* AN ATTEMPT THAT WAS REFUSED IS STILL A RECORD, and
                          for a security log it is the more interesting one.
                          It must never read as though it went through, so it
                          is marked rather than merely present. */}
                      {wasRefused(activity) && (
                        <span className="ml-2 whitespace-nowrap rounded bg-red-50 px-1.5 py-0.5 text-[12px] uppercase tracking-wider text-red-700">
                          refused
                        </span>
                      )}
                      {isAutomaticEntry(activity) && (
                        <span className="ml-2 whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-[12px] uppercase tracking-wider text-muted-foreground" title="Run by the workspace itself, not at anybody's press">
                          automatic
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </RegisterFrame>
        </>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-8">
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  onClick={() => currentPage > 1 && setCurrentPage(currentPage - 1)}
                  className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                />
              </PaginationItem>
              {getPageNumbers().map((page, idx) =>
                page === 'ellipsis' ? (
                  <PaginationItem key={`ellipsis-${idx}`}>
                    <PaginationEllipsis />
                  </PaginationItem>
                ) : (
                  <PaginationItem key={page}>
                    <PaginationLink
                      onClick={() => setCurrentPage(page)}
                      isActive={currentPage === page}
                      className="cursor-pointer"
                    >
                      {page}
                    </PaginationLink>
                  </PaginationItem>
                )
              )}
              <PaginationItem>
                <PaginationNext
                  onClick={() => currentPage < totalPages && setCurrentPage(currentPage + 1)}
                  className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}
    </div>
  );
}
