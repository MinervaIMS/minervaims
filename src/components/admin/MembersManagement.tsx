import { ExpelledTag } from '@/components/admin/people/ExpelledTag';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Pencil, Trash2, Loader2, Download, Search, Upload, User as UserIcon, Eye, EyeOff, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/activity-log';
import { useAccess } from '@/hooks/useAccess';
import {
  divisionLabels, roleLabel as composeRoleLabel, memberRank, normalizeRole,
  divisionsForRole, roleNeedsDivision, isBoardRole,
  type AppRole, type OrgDivision,
} from '@/lib/roles';
import { divisionHasTeams, teamsFor, teamFieldLabel } from '@/lib/division-teams';
import { MEMBERS_DIVISION_VIEW_ROLES } from '@/lib/access/matrix';
import { downloadCSV } from '@/lib/download-utils';
import { commitmentOverview, type CommitmentCampaign, type CommitmentRequestRow } from '@/lib/declarations-api';
import { CommitmentBoard, CommitmentPill, COMMITMENT_LABELS, type CommitmentKey } from '@/components/admin/CommitmentBoard';
import { memberEventAttendance, type HeldEvent } from '@/lib/events-api';
import { attendanceCells, attendanceHeaders, type RegisterAttendance } from '@/lib/members-register-attendance';
import { MemberEventsDialog, type MemberEventsTarget } from '@/components/admin/events/MemberEventsDialog';
import { MemberEmailsDialog, type MemberEmailsTarget } from '@/components/admin/people/MemberEmailsDialog';
import { memberEmailRegister, type MemberEmail } from '@/lib/ops-api';
import { currentSemester } from '@/lib/semester';
import { MEMBER_ORDERS, keepMemberOrder, orderMembers, readMemberOrder, type MemberOrder } from '@/lib/members-order';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { ColumnFilter } from '@/components/admin/ColumnFilter';
import { FilterSheet, FilterSummary, filterChips, type FilterGroup } from '@/components/admin/kit/Filters';
import { RecordCard, RecordList, Detail } from '@/components/admin/kit/RecordCard';
import { MoreMenu } from '@/components/admin/kit/MoreMenu';
import { Pinned, REGISTER_HELD_COLUMN, REGISTER_HEAD, RegisterFrame, RegisterPage } from '@/components/admin/kit/Register';
import { CityInput } from '@/components/shared/CityInput';
import { normaliseCity } from '@/lib/city-format';
import { workspacePath } from '@/lib/workspace-nav';
import { fetchPeopleOverview, type PeopleOverview } from '@/lib/rosters-api';
import { semesterLabel } from '@/lib/rosters';
import { PersonRecordDialog, type PersonRecordTarget } from '@/components/admin/PersonRecord';
import { Link } from 'react-router-dom';
import linkedinIcon from '@/assets/linkedin-icon.png';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  listMembers, saveMember, deleteMember, moveMemberToAlumni, uploadMemberPhoto,
  MEMBERSHIP_STATUS_LABELS,
  type MemberRow, type MemberInput,
} from '@/lib/members-api';

// THE role list: the same canonical set everywhere (People > Members and
// Settings > Users edit the SAME record, the member profile, and workspace
// access mirrors it automatically). One email, one user, one role.
const ROLE_OPTIONS: AppRole[] = [
  'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
  'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'head_of_media',
  'media_analyst', 'operations_analyst', 'head_of_operations', 'advisor', 'member',
];

const MEMBERSHIP_OPTIONS = ['active', 'on_exchange', 'one_semester_pause', 'expelled'] as const;

/** The Public column: who the website shows, filterable like every other column. */
const VISIBILITY_OPTIONS = [
  { value: 'shown', label: 'Shown on the website' },
  { value: 'hidden', label: 'Hidden from the website' },
];

const EMPTY: MemberInput = {
  first_name: '', surname: '', email: '', phone: '', linkedin_url: '', photo_url: '',
  division: 'none', team: null, role: 'analyst', membership_status: 'active', account_status: 'approved',
  fee_status: 'unpaid', is_public: true,
};

export default function MembersManagement() {
  const { session } = useAuth();
  const access = useAccess();
  const { toast } = useToast();
  const canEdit = access.canEdit('people-members');
  // EVENTS ATTENDED THIS SEMESTER: for the roles with full access to Members
  // only. Of the semester's events held so far where attendance was taken
  // (Association on Display days included), how many each member attended.
  const seesAttendance = access.canManage('people-members');
  const [attendance, setAttendance] = useState<{
    total: number; counts: Record<string, number>; label: string;
    events: HeldEvent[]; attended: Record<string, string[]>; registered: Record<string, string[]>;
  } | null>(null);
  // The events behind one member's number, when it is pressed.
  const [eventsOf, setEventsOf] = useState<MemberEventsTarget | null>(null);
  const loadAttendance = async () => {
    const sem = currentSemester();
    const r = await memberEventAttendance(session, sem.start, sem.end);
    const next = {
      total: r.total, counts: r.counts, label: sem.label,
      events: r.events ?? [], attended: r.attended ?? {}, registered: r.registered ?? {},
    };
    setAttendance(next);
    return next;
  };
  useEffect(() => {
    if (!seesAttendance) return;
    loadAttendance().catch(() => setAttendance(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seesAttendance, session]);
  const attendedOf = (id: string) => (attendance ? `${attendance.counts[id] ?? 0}/${attendance.total}` : '');

  // STEP 107: THE ORDER. By role as always, or by the events attended this
  // semester (for the roles that see them), or by surname (lib/members-order).
  const [order, setOrderState] = useState<MemberOrder>(() => readMemberOrder(seesAttendance));
  const setOrder = (o: MemberOrder) => { setOrderState(o); keepMemberOrder(o); };
  const orders = MEMBER_ORDERS.filter((o) => !o.attendance || seesAttendance);
  const byAttendance = order === 'attended-most' || order === 'attended-least';

  // =====================================================================
  // STEP 97: THE SEMESTER COMMITMENT. For the Board (and the admin
  // account): each member's answer for the latest campaign, a filter, a
  // column in the CSV, and the completion by division above the table.
  // A member never asked (joined later, an Advisor) reads "Not asked".
  // =====================================================================
  const seesCommitment = access.isFullAccess || access.hasSpecial('people-members', 'commitment_status');
  const [commitment, setCommitment] = useState<{ campaign: CommitmentCampaign | null; requests: CommitmentRequestRow[] } | null>(null);
  useEffect(() => {
    if (!seesCommitment) return;
    commitmentOverview(session).then((r) => setCommitment({ campaign: r.campaign, requests: r.requests })).catch(() => setCommitment(null));
  }, [seesCommitment, session]);
  const commitmentOf = useMemo(() => {
    const m = new Map<string, CommitmentKey>();
    for (const r of commitment?.requests ?? []) m.set(r.member_id, r.status);
    return (id: string): CommitmentKey => m.get(id) ?? 'not_asked';
  }, [commitment]);
  const [commitmentFilter, setCommitmentFilter] = useState<string[]>([]);
  // ROLE AUTHORITY: only the President and the association (admin) account
  // assign or change roles, anywhere in the workspace. Other managers can
  // maintain the register's data but never touch roles (the server enforces
  // the same rule).
  const canAssignRoles = access.isFullAccess;
  // Removing a member's photo is reserved for the executive level.
  const canRemovePhoto = ['admin', 'president', 'vice_president'].includes(normalizeRole(access.primaryRole ?? 'member'));
  // Portfolio managers, team leaders, senior analysts and analysts consult
  // the register in a limited form: only their own division's people, names
  // and LinkedIn (no phone or email columns). The database enforces the same
  // row limit via RLS, so this is presentation on top of a hard rule.
  const limitedToOwnDivision =
    !!access.primaryRole &&
    MEMBERS_DIVISION_VIEW_ROLES.includes(normalizeRole(access.primaryRole)) &&
    !!access.allowedDivisions?.length;
  const limitedDivisions = limitedToOwnDivision ? access.allowedDivisions! : null;

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);

  // STEP 110: THE AUTOMATIC EMAILS EACH MEMBER HAS RECEIVED this semester,
  // beside Events, for the roles that read the Sent Emails register (and
  // that see the members' addresses). The number opens the list.
  // Step 115: asked by member, so every address a member is known by
  // counts (event registrations, the account), with no row limit.
  const seesEmails = !limitedToOwnDivision && access.canView('ops-auto-emails');
  const [emailsOf, setEmailsOf] = useState<Record<string, { received: number; items: MemberEmail[] }> | null>(null);
  const [emailListOf, setEmailListOf] = useState<MemberEmailsTarget | null>(null);
  useEffect(() => {
    if (!seesEmails || !members.length) return;
    let live = true;
    memberEmailRegister(session, members.map((m) => m.id), new Date(`${currentSemester().start}T00:00:00`).toISOString())
      .then((r) => { if (live) setEmailsOf(r); })
      .catch(() => { if (live) setEmailsOf(null); });
    return () => { live = false; };
  }, [seesEmails, members, session]);
  const emailsFor = (m: MemberRow) => emailsOf?.[m.id] ?? { received: 0, items: [] };
  const openEmails = (m: MemberRow) => setEmailListOf({
    memberId: m.id, name: `${m.first_name} ${m.surname}`.trim(), semester: currentSemester().label,
    registerEmail: m.email, items: emailsFor(m).items,
  });
  const [search, setSearch] = useState('');
  const [divFilter, setDivFilter] = useState<string[]>([]);
  const [roleFilter, setRoleFilter] = useState<string[]>([]);
  const [membershipFilter, setMembershipFilter] = useState<string[]>([]);
  const [visibilityFilter, setVisibilityFilter] = useState<string[]>([]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MemberInput>(EMPTY);
  const [originalRole, setOriginalRole] = useState<AppRole | null>(null);
  const [saving, setSaving] = useState(false);
  const [expelConfirm, setExpelConfirm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Leave flow (move to alumni), also reused when a member is appointed
  // advisor: every advisor is a role assignment on a registered alumnus.
  const [leaveTarget, setLeaveTarget] = useState<MemberRow | null>(null);
  const [leaveForm, setLeaveForm] = useState({ graduation_year: String(new Date().getFullYear()), company: '', city: '', job_area: '' });
  const [leaving, setLeaving] = useState(false);
  // When true, the leave dialog is running as the "appoint advisor" step.
  const [advisorFlow, setAdvisorFlow] = useState(false);

  // SINCE AND REPORTS (Step 94B): for the readers who see every division,
  // since when each member has been in Minerva and how many published
  // reports carry their name; the name opens their record. The past
  // semesters and their frozen registers are in People > Time Machine.
  const [overview, setOverview] = useState<PeopleOverview | null>(null);
  const [personOf, setPersonOf] = useState<PersonRecordTarget | null>(null);
  const seesRecords = overview?.visible === true;
  const overviewOf = (id: string) => (overview?.visible ? overview.members[id] : undefined);

  const load = async () => {
    setLoading(true);
    try {
      setMembers(await listMembers());
    } catch (e) {
      toast({ title: 'Failed to load members', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const readsPeople = access.can('people-rosters');
  useEffect(() => {
    if (!readsPeople) return;
    fetchPeopleOverview().then(setOverview).catch(() => setOverview(null));
  }, [readsPeople]);

  const isAdvisor = (m: MemberRow) => normalizeRole(m.role) === 'advisor';

  // The base set (before column filters), used to build filter options.
  // Advisors are part of the roster and appear here alongside members.
  const base = useMemo(
    () => members
      .filter((m) => normalizeRole(m.role) !== 'admin')
      .filter((m) => !limitedDivisions || limitedDivisions.includes(m.division)),
    [members, limitedDivisions],
  );

  const divisionOptions = useMemo(() => {
    const present = new Set(base.map((m) => m.division));
    return ['equity', 'investment', 'macro', 'portfolio', 'quant', 'media', 'operations', 'board', 'none']
      .filter((d) => present.has(d as OrgDivision))
      .map((d) => ({ value: d, label: d === 'none' ? 'None' : divisionLabels[d as OrgDivision] }));
  }, [base]);
  const roleOptions = useMemo(() => {
    const present = [...new Set(base.map((m) => normalizeRole(m.role)))];
    return present.sort((a, b) => memberRank(a) - memberRank(b)).map((r) => ({ value: r, label: composeRoleLabel(r) }));
  }, [base]);
  const membershipOptions = useMemo(() => {
    const present = [...new Set(base.map((m) => m.membership_status))];
    return present.map((s) => ({ value: s, label: MEMBERSHIP_STATUS_LABELS[s] ?? s }));
  }, [base]);


  // The column funnels as a list: the phone's Filters sheet and the line
  // above the register that names every filter that is on (Step 98).
  const filterGroups: FilterGroup[] = [
    { key: 'division', label: 'Division', options: divisionOptions, selected: divFilter, onChange: setDivFilter },
    { key: 'role', label: 'Role', options: roleOptions, selected: roleFilter, onChange: setRoleFilter },
    { key: 'membership', label: 'Membership', options: membershipOptions, selected: membershipFilter, onChange: setMembershipFilter },
    { key: 'public', label: 'Public', options: VISIBILITY_OPTIONS, selected: visibilityFilter, onChange: setVisibilityFilter },
    ...(seesCommitment && commitment?.campaign ? [{ key: 'commitment', label: 'Commitment', options: (Object.keys(COMMITMENT_LABELS) as CommitmentKey[]).map((k) => ({ value: k, label: COMMITMENT_LABELS[k] })), selected: commitmentFilter, onChange: setCommitmentFilter }] : []),
  ];
  const clearAllFilters = () => {
    setCommitmentFilter([]);
    setDivFilter([]);
    setRoleFilter([]);
    setMembershipFilter([]);
    setVisibilityFilter([]);
    setSearch('');
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = base
      .filter((m) => divFilter.length === 0 || divFilter.includes(m.division))
      .filter((m) => roleFilter.length === 0 || roleFilter.includes(normalizeRole(m.role)))
      .filter((m) => membershipFilter.length === 0 || membershipFilter.includes(m.membership_status))
      .filter((m) => visibilityFilter.length === 0 || visibilityFilter.includes(m.is_public ? 'shown' : 'hidden'))
      .filter((m) => commitmentFilter.length === 0 || commitmentFilter.includes(commitmentOf(m.id)))
      .filter((m) => !q || `${m.first_name} ${m.surname} ${m.email ?? ''}`.toLowerCase().includes(q));
    return orderMembers(filtered, seesAttendance ? order : (order === 'surname' ? 'surname' : 'role'), memberRank, attendance?.counts ?? null);
  }, [base, search, divFilter, roleFilter, membershipFilter, visibilityFilter, commitmentFilter, commitmentOf, order, seesAttendance, attendance]);

  // Members register themselves (recruiting); only advisors can be added by
  // hand, hidden from the website by default.
  const openCreate = () => {
    setEditingId(null);
    setOriginalRole(null);
    setForm({ ...EMPTY, role: 'advisor', division: 'none', membership_status: 'active', account_status: 'approved', is_public: false });
    setDialogOpen(true);
  };
  const openEdit = (m: MemberRow) => {
    setEditingId(m.id);
    setOriginalRole(normalizeRole(m.role));
    setForm({
      id: m.id, first_name: m.first_name, surname: m.surname, email: m.email ?? '',
      phone: m.phone ?? '', linkedin_url: m.linkedin_url ?? '', photo_url: m.photo_url ?? '',
      team: m.team ?? null,
      division: m.division, role: normalizeRole(m.role),
      membership_status: m.membership_status, account_status: m.account_status,
      fee_status: m.fee_status, is_public: m.is_public,
    });
    setDialogOpen(true);
  };

  // Changing the role re-scopes the division to what that role allows:
  // the same pairing rules as Settings → Users (and the server re-checks).
  const changeFormRole = (role: AppRole) => {
    setForm((f) => {
      // LEAVING AN ADVISORY ROLE TURNS THE WEBSITE SWITCH BACK ON.
      //
      // An advisor appointment sets "Show on public Members page" to off,
      // because an advisor starts hidden. Nothing turned it back on, so
      // somebody going president -> advisor -> president came back with the
      // switch still off and vanished from the public Members page: the
      // workspace said President, the website showed nobody, and the cause
      // was a switch two dialogs away that no step in the journey had
      // touched since the appointment set it.
      //
      // Done in the form rather than on the server because this control is
      // visible here: the switch flips in front of the person making the
      // change, who can still turn it off again before saving. Only the
      // CROSSING out of an advisory role does it, so a member deliberately
      // hidden for any other reason stays hidden.
      const leavingAdvisory = normalizeRole(f.role) === 'advisor' && normalizeRole(role) !== 'advisor';
      const visibility = leavingAdvisory ? { is_public: true } : {};
      const options = divisionsForRole(role);
      if (options.length === 0) return { ...f, role, division: 'none', ...visibility };
      if (options.length === 1) return { ...f, role, division: options[0], ...visibility };
      return { ...f, role, division: options.includes(f.division) ? f.division : options[0], ...visibility };
    });
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const url = await uploadMemberPhoto(session, file);
      setForm((p) => ({ ...p, photo_url: url }));
      toast({ title: 'Photo uploaded' });
    } catch (e) {
      toast({ title: 'Upload failed', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  const doSave = async () => {
    setSaving(true);
    try {
      await saveMember(session, form);
      toast({ title: editingId ? 'Updated' : 'Advisor added' });
      setExpelConfirm(false);
      setDialogOpen(false);
      await load();
    } catch (e) {
      toast({ title: 'Could not save', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!form.first_name.trim() || !form.surname.trim()) {
      toast({ title: 'Name required', description: 'First name and surname are required.', variant: 'destructive' });
      return;
    }
    // Becoming an advisor is not a plain role pick: every advisor is a role
    // assignment on a registered ALUMNUS, so the alumni-registration step is
    // always requested first (a board member stepping back is the typical case).
    if (editingId && normalizeRole(form.role) === 'advisor' && originalRole && originalRole !== 'advisor') {
      const target = members.find((m) => m.id === editingId);
      if (target) {
        setDialogOpen(false);
        setAdvisorFlow(true);
        setLeaveTarget(target);
        setLeaveForm({ graduation_year: String(new Date().getFullYear()), company: '', city: '', job_area: '' });
        return;
      }
    }
    // Expelling is destructive: confirm first.
    if (form.membership_status === 'expelled') { setExpelConfirm(true); return; }
    await doSave();
  };

  const openLeave = (m: MemberRow) => {
    setAdvisorFlow(false);
    setLeaveTarget(m);
    setLeaveForm({ graduation_year: String(new Date().getFullYear()), company: '', city: '', job_area: '' });
  };

  const doLeave = async (keepAsAdvisor: boolean) => {
    if (!leaveTarget) return;
    // =================================================================
    // WHAT AN ALUMNUS RECORD ACTUALLY NEEDS: A NAME AND A YEAR.
    // -----------------------------------------------------------------
    // The current company used to be mandatory, which got the dependency
    // backwards. A member leaves at a fixed moment - the end of their
    // term - and very often has not started anywhere yet, or has not
    // told anybody where. Requiring it meant the person recording the
    // departure either guessed, typed a placeholder that then lived in
    // the directory as though it were true, or postponed the move
    // altogether and left a former member sitting in the active roster.
    //
    // The surname and the graduation year are what genuinely identify an
    // alumnus and place them in their cohort, and both are known on the
    // day. The company, the city and the job area are added later, from
    // the Alumni page, when there is something true to write.
    // =================================================================
    if (!leaveTarget.surname?.trim()) {
      toast({ title: 'This person has no surname on their record', description: 'Add it in their profile first: the alumni directory is ordered by surname.', variant: 'destructive' });
      return;
    }
    const year = parseInt(leaveForm.graduation_year, 10);
    if (!year) { toast({ title: 'Please add a graduation year', variant: 'destructive' }); return; }
    setLeaving(true);
    try {
      await moveMemberToAlumni(session, {
        id: leaveTarget.id, graduation_year: year,
        company: leaveForm.company.trim() || null,
        city: normaliseCity(leaveForm.city) || null,
        job_area: leaveForm.job_area.trim() || null,
        keep_role: keepAsAdvisor ? 'advisor' : undefined,
      });
      toast({
        title: keepAsAdvisor ? 'Registered as alumnus and appointed advisor' : 'Moved to alumni',
        description: keepAsAdvisor ? 'The advisor starts hidden from the public website; use the edit dialog to show them.' : undefined,
      });
      setLeaveTarget(null);
      setAdvisorFlow(false);
      await load();
    } catch (e) { toast({ title: 'Could not complete', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setLeaving(false); }
  };

  const doJustRemove = async () => {
    if (!leaveTarget) return;
    setLeaving(true);
    try {
      await deleteMember(session, leaveTarget.id);
      toast({ title: 'Removed' });
      setLeaveTarget(null);
      await load();
    } catch (e) { toast({ title: 'Could not remove', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setLeaving(false); }
  };

  // THE REGISTER CARRIES THE ATTENDANCE (Step 105C). It used to add the
  // column only if the page had already loaded it, so a quick click, or a
  // failed load, gave a file without it and no word. The download now
  // waits for it, and says so when it cannot be had.
  const exportCsv = async () => {
    let att: RegisterAttendance | null = seesAttendance ? attendance : null;
    if (seesAttendance && !att) {
      try { att = await loadAttendance(); } catch { att = null; }
    }
    const flat = rows.map((m) => ({
      first_name: m.first_name, surname: m.surname,
      division: m.division !== 'none' && m.division !== 'board' ? divisionLabels[m.division] : '',
      role: composeRoleLabel(m.role, m.division), phone: m.phone ?? '', email: m.email ?? '',
      linkedin_url: m.linkedin_url ?? '', membership_status: m.membership_status,
      on_website: m.is_public ? 'yes' : 'no',
      ...(att ? attendanceCells(att, m.id) : {}),
      ...(seesCommitment && commitment?.campaign ? { commitment: COMMITMENT_LABELS[commitmentOf(m.id)] } : {}),
      ...(seesRecords ? { since: overviewOf(m.id)?.since ? semesterLabel(overviewOf(m.id)!.since!) : '', reports: overviewOf(m.id)?.reports ?? 0 } : {}),
    }));
    downloadCSV(flat, [
      { key: 'first_name', header: 'First name' }, { key: 'surname', header: 'Surname' },
      { key: 'division', header: 'Division' }, { key: 'role', header: 'Role' },
      { key: 'phone', header: 'Phone' }, { key: 'email', header: 'Email' },
      { key: 'linkedin_url', header: 'LinkedIn' }, { key: 'membership_status', header: 'Membership' },
      { key: 'on_website', header: 'On public website' },
      ...(att ? attendanceHeaders(att.label) : []),
      ...(seesCommitment && commitment?.campaign ? [{ key: 'commitment' as const, header: `Commitment (${commitment.campaign.semester_label})` }] : []),
      ...(seesRecords ? [{ key: 'since' as const, header: 'In Minerva since' }, { key: 'reports' as const, header: 'Reports' }] : []),
    ], 'members-register.csv');
    if (seesAttendance && !att) {
      toast({ title: 'Downloaded without the attendance', description: 'The events attended could not be loaded just now. Try the download again in a moment.', variant: 'destructive' });
    } else {
      toast({ title: 'Download started', description: att ? `With the events attended in ${att.label}.` : undefined });
    }
  };

  const targetIsBoard = leaveTarget ? isBoardRole(leaveTarget.role) : false;

  // A member's actions: Edit on the row, and Move to alumni or remove (the
  // window that also appoints an advisor) in More, last (Step 98).
  const memberActions = (m: MemberRow, phone: boolean) => (
    <>
      <Button variant="outline" size={phone ? 'default' : 'icon'} className={phone ? 'h-11 flex-1' : ''} onClick={() => openEdit(m)} aria-label={`Edit ${m.first_name} ${m.surname}`} title="Edit">
        <Pencil className="h-4 w-4" />{phone && <span className="ml-2">Edit</span>}
      </Button>
      {canAssignRoles && (
        <MoreMenu
          label={`More actions for ${m.first_name} ${m.surname}`}
          title={`${m.first_name} ${m.surname}`}
          triggerClassName="lg:h-10 lg:w-10"
          actions={[{ key: 'leave', label: 'Move to alumni or remove', icon: Trash2, destructive: true, onSelect: () => openLeave(m) }]}
        />
      )}
    </>
  );

  return (
    <RegisterPage>
      <Pinned>
      <WorkspacePageHeader
        title="Members"
        description="The association register: everybody, and the role they hold."
        actions={
          <>
            {!limitedToOwnDivision && (
              <Button variant="outline" className="font-body h-11 lg:h-10" disabled={rows.length === 0} onClick={exportCsv}>
                <Download className="h-4 w-4 mr-2" />Download CSV
              </Button>
            )}
            {canEdit && canAssignRoles && (
              <Button variant="solid" className="font-body h-11 lg:h-10" onClick={openCreate}>
                <Plus className="h-4 w-4 mr-2" />Add advisor
              </Button>
            )}
          </>
        } />

      {/* Search bar above the table; column filters live in the header row
          on a computer and in the Filters sheet on a phone. */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div data-tour="register-search" className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-10 font-body h-11 lg:h-10" placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {/* The order (Step 107): by role, by the events attended, by surname. */}
        <div className="sm:w-60">
          <Select value={order} onValueChange={(v) => setOrder(v as MemberOrder)}>
            <SelectTrigger data-tour="register-order" aria-label="Order of the members" className="font-body h-11 lg:h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {orders.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <FilterSheet groups={filterGroups} shown={rows.length} noun={{ one: 'member', many: 'members' }} onClearAll={clearAllFilters} />
      </div>

      {/* Step 97: the Board's view of the semester commitment. */}
      {seesCommitment && commitment?.campaign && (
        <CommitmentBoard campaign={commitment.campaign} requests={commitment.requests} />
      )}

      {!loading && (
        <FilterSummary
          shown={rows.length}
          total={base.length}
          noun={{ one: 'member', many: 'members' }}
          chips={filterChips(filterGroups, { value: search, clear: () => setSearch('') })}
          onClearAll={clearAllFilters}
        />
      )}
      </Pinned>

      {loading ? (
        <WorkspaceLoader />
      ) : rows.length === 0 ? (
        <Pinned><Card><CardContent className="py-12 text-center"><p className="font-body text-muted-foreground">No members match.</p></CardContent></Card></Pinned>
      ) : (
        <>
        {/* On a phone, a card per member: the name, the role, the division;
            the rest under Details; Edit at the foot. */}
        <RecordList label="Members">
          {rows.map((m) => {
            const ov = overviewOf(m.id);
            return (
              <RecordCard
                key={m.id}
                title={(
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden bg-muted" aria-hidden="true">
                      {m.photo_url ? <img src={m.photo_url} alt="" className="h-full w-full object-cover" /> : <UserIcon className="h-4 w-4 text-muted-foreground" />}
                    </span>
                    {seesRecords && ov ? (
                      <button type="button" data-ro className="min-h-11 text-left underline-offset-4 hover:underline"
                        onClick={() => setPersonOf({ kind: 'member', id: m.id, name: `${m.first_name} ${m.surname}` })}>
                        {m.first_name} {m.surname}
                      </button>
                    ) : <>{m.first_name} {m.surname}</>}
                    <ExpelledTag semester={ov?.expelled} className="ml-1" />
                  </span>
                )}
                meta={!limitedToOwnDivision ? m.email || undefined : undefined}
                aside={seesCommitment && commitment?.campaign ? <CommitmentPill status={commitmentOf(m.id)} /> : undefined}
                lines={(
                  <div>
                    {composeRoleLabel(m.role, m.division)}
                    {m.division !== 'none' && m.division !== 'board' && <span className="text-muted-foreground"> · {divisionLabels[m.division]}</span>}
                    {seesAttendance && attendance && byAttendance && (
                      <div className="text-xs text-muted-foreground">{attendance.counts[m.id] ?? 0} of {attendance.total} events attended in {attendance.label}</div>
                    )}
                  </div>
                )}
                details={(
                  <>
                    {!limitedToOwnDivision && <Detail label="Phone">{m.phone || '-'}</Detail>}
                    {!limitedToOwnDivision && <Detail label="Email">{m.email || '-'}</Detail>}
                    <Detail label="LinkedIn">
                      {m.linkedin_url
                        ? <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-accent underline underline-offset-2">Open the profile<span className="sr-only"> of {m.first_name} {m.surname} (opens in a new tab)</span></a>
                        : '-'}
                    </Detail>
                    {seesRecords && <Detail label="Since">{ov?.since ? semesterLabel(ov.since) : '-'}</Detail>}
                    {seesRecords && (
                      <Detail label="Reports">
                        {ov?.reports ? (
                          <button type="button" data-ro className="min-h-11 underline decoration-dotted underline-offset-4"
                            onClick={() => setPersonOf({ kind: 'member', id: m.id, name: `${m.first_name} ${m.surname}` })}>
                            {ov.reports}
                          </button>
                        ) : '0'}
                      </Detail>
                    )}
                    {seesAttendance && attendance && (
                      <Detail label="Events">
                        <button type="button" data-ro className="min-h-11 underline decoration-dotted underline-offset-4"
                          onClick={() => setEventsOf({
                            name: `${m.first_name} ${m.surname}`.trim(),
                            semester: attendance.label,
                            events: attendance.events,
                            attended: new Set(attendance.attended[m.id] ?? []),
                            registered: new Set(attendance.registered[m.id] ?? []),
                          })}>
                          {attendance.counts[m.id] ?? 0} of {attendance.total}
                        </button>
                      </Detail>
                    )}
                    {seesEmails && emailsOf && (
                      <Detail label="Emails">
                        <button type="button" data-ro className="min-h-11 underline decoration-dotted underline-offset-4" onClick={() => openEmails(m)}>
                          {emailsFor(m).received} received this semester
                        </button>
                      </Detail>
                    )}
                    <Detail label="Membership">{MEMBERSHIP_STATUS_LABELS[m.membership_status] ?? m.membership_status}</Detail>
                    <Detail label="Public">{m.is_public ? 'Shown on the public Members page' : 'Hidden from the public website'}</Detail>
                  </>
                )}
                actions={canEdit ? memberActions(m, true) : undefined}
              />
            );
          })}
        </RecordList>
        <RegisterFrame>
          <table className="w-full text-left font-body text-sm">
            <thead data-tour="register-filters" className={REGISTER_HEAD}>
              <tr>
                <th className="px-3 py-2 font-normal"> </th>
                <th className={`px-3 py-2 font-normal ${REGISTER_HELD_COLUMN}`}>Name</th>
                <th className="px-3 py-2 font-normal"><ColumnFilter label="Division" options={divisionOptions} selected={divFilter} onChange={setDivFilter} /></th>
                <th className="px-3 py-2 font-normal"><ColumnFilter label="Role" options={roleOptions} selected={roleFilter} onChange={setRoleFilter} /></th>
                {!limitedToOwnDivision && <th className="px-3 py-2 font-normal">Phone</th>}
                {!limitedToOwnDivision && <th className="px-3 py-2 font-normal">Email</th>}
                <th className="px-3 py-2 font-normal text-center">In</th>
                {seesRecords && (
                  <th className="px-3 py-2 font-normal whitespace-nowrap" title="The first semester the Society's records show this person">
                    <span className="inline-flex items-center gap-1.5">Since <HelpDot page="people-members" topic="record" /></span>
                  </th>
                )}
                {seesRecords && <th className="px-3 py-2 font-normal text-right" title="Published reports that carry this name">Reports</th>}
                {seesAttendance && (
                  <th
                    className="px-3 py-2 font-normal whitespace-nowrap"
                    aria-sort={order === 'attended-most' ? 'descending' : order === 'attended-least' ? 'ascending' : 'none'}
                    title={attendance ? `Events attended out of the ${attendance.total} held so far in ${attendance.label} with attendance taken` : 'Events attended this semester'}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {/* Pressed, the register is ordered by it: most first, then fewest first. */}
                      <button
                        type="button"
                        data-ro
                        onClick={() => setOrder(order === 'attended-most' ? 'attended-least' : 'attended-most')}
                        className={`inline-flex items-center gap-1 underline-offset-4 hover:underline ${byAttendance ? 'text-accent' : ''}`}
                        aria-label={order === 'attended-most' ? 'Order by the fewest events attended' : 'Order by the most events attended'}
                      >
                        Events
                        <span aria-hidden="true" className="text-[10px]">{order === 'attended-most' ? '\u25BC' : order === 'attended-least' ? '\u25B2' : '\u2195'}</span>
                      </button>
                      <HelpDot page="people-members" topic="events-attended" />
                    </span>
                  </th>
                )}
                {seesEmails && (
                  <th className="px-3 py-2 font-normal whitespace-nowrap" title={`Automatic emails received since ${currentSemester().label} began`}>Emails</th>
                )}
                <th className="px-3 py-2 font-normal"><ColumnFilter label="Membership" options={membershipOptions} selected={membershipFilter} onChange={setMembershipFilter} /></th>
                <th className="px-3 py-2 font-normal"><ColumnFilter label="Public" options={VISIBILITY_OPTIONS} selected={visibilityFilter} onChange={setVisibilityFilter} /></th>
                {seesCommitment && commitment?.campaign && (
                  <th className="px-3 py-2 font-normal" title={`The semester commitment for ${commitment.campaign.semester_label}`}>
                    <ColumnFilter label="Commitment" options={(Object.keys(COMMITMENT_LABELS) as CommitmentKey[]).map((k) => ({ value: k, label: COMMITMENT_LABELS[k] }))} selected={commitmentFilter} onChange={setCommitmentFilter} />
                  </th>
                )}
                {canEdit && <th className="px-3 py-2 font-normal text-right">Actions</th>}
              </tr>
            </thead>
            <tbody data-tour="register-rows">
              {rows.map((m) => (
                <tr key={m.id} className="border-t border-separator">
                  <td className="px-3 py-2">
                    <div className="w-9 h-9 overflow-hidden bg-muted flex items-center justify-center">
                      {m.photo_url ? <img src={m.photo_url} alt="" className="w-full h-full object-cover" /> : <UserIcon className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </td>
                  <td className={`px-3 py-2 text-foreground whitespace-nowrap ${REGISTER_HELD_COLUMN}`}>
                    {seesRecords && overviewOf(m.id) ? (
                      <button type="button" data-ro className="text-left hover:text-accent underline-offset-4 hover:underline"
                        onClick={() => setPersonOf({ kind: 'member', id: m.id, name: `${m.first_name} ${m.surname}` })}
                        title="Open the person's record: career in Minerva and reports">
                        {m.first_name} {m.surname}
                      </button>
                    ) : <>{m.first_name} {m.surname}</>}
                    <ExpelledTag semester={overviewOf(m.id)?.expelled} className="ml-2" />
                  </td>
                  <td className="px-3 py-2">{m.division !== 'none' && m.division !== 'board' ? divisionLabels[m.division] : '-'}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{composeRoleLabel(m.role, m.division)}</td>
                  {!limitedToOwnDivision && <td className="px-3 py-2 whitespace-nowrap">{m.phone || '-'}</td>}
                  {!limitedToOwnDivision && <td className="px-3 py-2">{m.email || '-'}</td>}
                  <td className="px-3 py-2 text-center">
                    {m.linkedin_url ? (
                      <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" title="Open LinkedIn profile" className="inline-flex">
                        <img src={linkedinIcon} alt="LinkedIn" width={18} height={18} className="h-[1.15rem] w-[1.15rem] shrink-0 object-contain opacity-80" />
                      </a>
                    ) : <span className="text-muted-foreground">-</span>}
                  </td>
                  {seesRecords && (
                    <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                      {overviewOf(m.id)?.since ? semesterLabel(overviewOf(m.id)!.since!) : '-'}
                    </td>
                  )}
                  {seesRecords && (
                    <td className="px-3 py-2 text-right tabular-nums">
                      {overviewOf(m.id)?.reports ? (
                        <button type="button" data-ro
                          onClick={() => setPersonOf({ kind: 'member', id: m.id, name: `${m.first_name} ${m.surname}` })}
                          className="rounded-sm underline decoration-dotted underline-offset-4 hover:text-accent hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`Reports by ${m.first_name} ${m.surname}: ${overviewOf(m.id)!.reports}. Show which.`}>
                          {overviewOf(m.id)!.reports}
                        </button>
                      ) : <span className="text-muted-foreground">0</span>}
                    </td>
                  )}
                  {seesAttendance && (
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums text-muted-foreground" title={attendance ? `${attendance.counts[m.id] ?? 0} of ${attendance.total} events held so far in ${attendance.label}` : undefined}>
                      {attendance ? (
                        // THE NUMBER OPENS THE LIST BEHIND IT: which events, attended or missed.
                        <button
                          type="button" data-ro
                          onClick={() => setEventsOf({
                            name: `${m.first_name} ${m.surname}`.trim(),
                            semester: attendance.label,
                            events: attendance.events,
                            attended: new Set(attendance.attended[m.id] ?? []),
                            registered: new Set(attendance.registered[m.id] ?? []),
                          })}
                          className="rounded-sm underline decoration-dotted underline-offset-4 hover:text-accent hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`Events attended by ${m.first_name} ${m.surname}: ${attendance.counts[m.id] ?? 0} of ${attendance.total}. Show which.`}
                        >
                          <span className="text-foreground">{attendance.counts[m.id] ?? 0}</span>/{attendance.total}
                        </button>
                      ) : '-'}
                    </td>
                  )}
                  {seesEmails && (
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums text-muted-foreground">
                      {emailsOf ? (
                        <button
                          type="button" data-ro
                          onClick={() => openEmails(m)}
                          className="rounded-sm underline decoration-dotted underline-offset-4 hover:text-accent hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`Automatic emails received by ${m.first_name} ${m.surname} this semester: ${emailsFor(m).received}. Show which.`}
                        >
                          <span className="text-foreground">{emailsFor(m).received}</span>
                        </button>
                      ) : '-'}
                    </td>
                  )}
                  <td className="px-3 py-2">{MEMBERSHIP_STATUS_LABELS[m.membership_status] ?? m.membership_status}</td>
                  {/* Public visibility as a column of its own, so the register
                      can be read and filtered by who the website shows. */}
                  <td className="px-3 py-2">
                    <span
                      className="inline-flex align-middle"
                      title={m.is_public ? 'Shown on the public Members page' : 'Hidden from the public website'}
                    >
                      {m.is_public
                        ? <Eye className="h-4 w-4 text-accent" aria-label="Shown on the public Members page" />
                        : <EyeOff className="h-4 w-4 text-muted-foreground/70" aria-label="Hidden from the public website" />}
                    </span>
                  </td>
                  {seesCommitment && commitment?.campaign && (
                    <td className="px-3 py-2 whitespace-nowrap">
                      <CommitmentPill status={commitmentOf(m.id)} />
                    </td>
                  )}
                  {canEdit && (
                    <td className="px-3 py-2">
                      <div className="flex gap-2 justify-end">
                        {memberActions(m, false)}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </RegisterFrame>
        </>
      )}

      <Pinned>
      <p className="font-body text-xs text-muted-foreground mt-3">Ordering is automatic by role seniority, then alphabetical. The eye icon next to each name shows whether that person appears on the public Members page.</p>

      {/* The past semesters, with the registers each fee collection froze,
          are in People > Time Machine (Step 94B). */}
      {readsPeople && (
        <p className="font-body text-xs text-muted-foreground mt-2">
          This page is the current semester. Every past semester since Fall 2019, with the official registers frozen when each fee collection closed, is in{' '}
          <Link to={workspacePath('people', 'people-rosters')} className="text-accent underline-offset-2 hover:underline">People, Time Machine</Link>.
        </p>
      )}
      </Pinned>

      <PersonRecordDialog target={personOf} onClose={() => setPersonOf(null)} />

      {/* Create / edit dialog (create is for advisors only) */}
      <MemberEventsDialog target={eventsOf} onClose={() => setEventsOf(null)} />
      <MemberEmailsDialog target={emailListOf} onClose={() => setEmailListOf(null)} />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="ws-form-touch max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-serif">{editingId ? 'Edit member' : 'Add advisor'}</DialogTitle></DialogHeader>
          <div className="space-y-4 font-body">
            <div className="flex items-start gap-4">
              <div className="w-24 aspect-square border border-separator bg-muted/40 overflow-hidden flex items-center justify-center shrink-0">
                {form.photo_url ? <img src={form.photo_url} alt="" className="w-full h-full object-cover" /> : <UserIcon className="h-6 w-6 text-muted-foreground" />}
              </div>
              <div>
                <input ref={fileRef} type="file" accept="image/*" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); e.target.value = ''; }} />
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                    {uploading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Uploading</> : <><Upload className="h-4 w-4 mr-2" />Photo</>}
                  </Button>
                  {canRemovePhoto && form.photo_url && (
                    <Button variant="outline" size="sm" onClick={() => setForm((p) => ({ ...p, photo_url: '' }))} title="Remove the current photo">
                      <X className="h-4 w-4 mr-2" />Remove photo
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-2">A square photo works best.</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>First name *</Label><Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} placeholder="e.g. Marco" /></div>
              <div className="space-y-1"><Label>Surname *</Label><Input value={form.surname} onChange={(e) => setForm({ ...form, surname: e.target.value })} placeholder="e.g. Rossi" /></div>
              <div className="space-y-1"><Label>Email</Label><Input value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="e.g. marco.rossi@studbocconi.it" /></div>
              <div className="space-y-1"><Label>Phone</Label><Input value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="e.g. +39 333 000 0000" /></div>
              <div className="space-y-1 col-span-2"><Label>LinkedIn URL</Label><Input value={form.linkedin_url ?? ''} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} placeholder="e.g. https://linkedin.com/in/marcorossi" /></div>

              <div className="space-y-1">
                <Label>Role</Label>
                <Select value={normalizeRole(form.role)} onValueChange={(v) => changeFormRole(v as AppRole)} disabled={!editingId || !canAssignRoles}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{ROLE_OPTIONS.map((r) => <SelectItem key={r} value={r}>{composeRoleLabel(r, null)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Division</Label>
                <Select
                  value={roleNeedsDivision(form.role) ? form.division : 'none'}
                  // Moving somebody between divisions drops a team that
                  // belonged to the old one. The server would reject it
                  // anyway; clearing it here means the form never shows a
                  // desk the division does not have.
                  onValueChange={(v) => setForm({ ...form, division: v as OrgDivision, team: null })}
                  disabled={!canAssignRoles || !roleNeedsDivision(form.role) || divisionsForRole(form.role).length === 1}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {roleNeedsDivision(form.role)
                      ? divisionsForRole(form.role).map((d) => <SelectItem key={d} value={d}>{divisionLabels[d]}</SelectItem>)
                      : <SelectItem value="none">-</SelectItem>}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {!roleNeedsDivision(form.role)
                    ? 'This role carries no division (the board is not a division).'
                    : divisionsForRole(form.role).length === 1
                      ? `${composeRoleLabel(form.role, null)} always belongs to ${divisionLabels[divisionsForRole(form.role)[0]]}.`
                      : 'Heads of a division sit on the board and lead their division.'}
                </p>
              </div>

              {/* =========================================================
                  THE SUB-UNIT, FOR THE TWO DIVISIONS THAT HAVE ONE.
                  ---------------------------------------------------------
                  Portfolio Management is organised by fund and Investment
                  Research by desk, and the public Members page shows the
                  first after a member's role. It could not show the second
                  because there was nowhere to record it, and in truth it
                  could not really show the first either: the fund column
                  it reads is not written by anything in the workspace, so
                  it survives only on rows that predate this roster.
                  One field answers both, and the projection carries it to
                  the website.

                  It appears only where it means something. A macro analyst
                  has no desk to belong to, and a heading over an empty
                  select is a question with no answer.
                  ========================================================= */}
              {divisionHasTeams(form.division) && roleNeedsDivision(form.role) && (
                <div className="space-y-1 col-span-2">
                  <Label>{teamFieldLabel(form.division)}</Label>
                  <Select
                    value={form.team ?? 'none'}
                    onValueChange={(v) => setForm({ ...form, team: v === 'none' ? null : v })}
                    disabled={!canAssignRoles}
                  >
                    <SelectTrigger><SelectValue placeholder="Not assigned" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not assigned</SelectItem>
                      {teamsFor(form.division).map((t) => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {form.division === 'portfolio'
                      ? 'Which fund this member works on. Shown after their role on the public Members page. Heads of the division are not shown against one fund.'
                      : 'Which desk this member belongs to. Shown after their role on the public Members page. Heads of the division are not shown against one desk.'}
                  </p>
                </div>
              )}
              <p className="col-span-2 text-xs text-muted-foreground border border-separator bg-muted/40 p-2">
                This role is the person's ONE role: it drives their workspace permissions everywhere.
                {!canAssignRoles
                  ? ' Only the President and the association account can assign or change roles.'
                  : ''}
                {editingId && normalizeRole(form.role) === 'advisor' && originalRole !== 'advisor'
                  ? ' Advisors are appointed alumni: saving with this role first asks you to register this person as an alumnus.'
                  : ''}
              </p>
              <div className="space-y-1">
                <Label>Membership</Label>
                <Select value={form.membership_status as string} onValueChange={(v) => setForm({ ...form, membership_status: v as MemberInput['membership_status'] })} disabled={normalizeRole(form.role) === 'advisor'}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{MEMBERSHIP_OPTIONS.map((s) => <SelectItem key={s} value={s}>{MEMBERSHIP_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between col-span-2 pt-1">
                <Label htmlFor="is_public">
                  Show on public Members page
                  {normalizeRole(form.role) === 'advisor' && <span className="block text-xs font-normal text-muted-foreground">Off = the advisor stays completely hidden from the website.</span>}
                </Label>
                <Switch id="is_public" checked={!!form.is_public} onCheckedChange={(v) => setForm({ ...form, is_public: v })} />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button className="flex-1" onClick={handleSave} disabled={saving}>
                {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving</> : editingId ? 'Save changes' : 'Add advisor'}
              </Button>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Leave / move-to-alumni dialog. Also runs the "appoint advisor" step:
          the person is registered as an alumnus, then keeps the advisor role. */}
      <Dialog open={!!leaveTarget} onOpenChange={(o) => { if (!o) { setLeaveTarget(null); setAdvisorFlow(false); } }}>
        <DialogContent className="ws-form-touch max-w-md max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">
              {advisorFlow
                ? `Appoint ${leaveTarget?.first_name} ${leaveTarget?.surname} as advisor`
                : `Remove ${leaveTarget?.first_name} ${leaveTarget?.surname}`}
            </DialogTitle>
            <DialogDescription className="font-body">
              {advisorFlow
                ? 'Every advisor is a role assignment on a registered alumnus. Complete the alumni details; the advisor role is applied right after. The advisor starts hidden from the public website.'
                : 'A member leaving usually becomes an alumnus. Their surname and graduation year are all that is needed; their phone and email are kept privately for the association only.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 font-body">
            {/* WHAT IS REQUIRED IS MARKED, AND IT IS TWO THINGS. The
                surname comes from the member's own record and the
                graduation year is asked for here; everything else is
                added later, from the Alumni page, when it is known. */}
            <div className="text-xs text-muted-foreground border border-separator bg-muted/40 p-2">
              <strong className="text-foreground">{leaveTarget?.first_name} {leaveTarget?.surname}</strong> will be
              recorded in the alumni directory under that surname. Only the graduation year is needed now:
              the company, the job area and the city can be added at any time from the Alumni page.
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Graduation year *</Label><Input value={leaveForm.graduation_year} onChange={(e) => setLeaveForm({ ...leaveForm, graduation_year: e.target.value })} placeholder="e.g. 2026" /></div>
              <div className="space-y-1">
                <Label>Current company (optional)</Label>
                <Input value={leaveForm.company} onChange={(e) => setLeaveForm({ ...leaveForm, company: e.target.value })} placeholder="Leave empty if not known yet" />
              </div>
              <div className="space-y-1"><Label>Job area (optional)</Label><Input value={leaveForm.job_area} onChange={(e) => setLeaveForm({ ...leaveForm, job_area: e.target.value })} placeholder="e.g. Investment Banking" /></div>
              <div className="space-y-1"><Label>City (optional)</Label><CityInput value={leaveForm.city} onChange={(city) => setLeaveForm({ ...leaveForm, city })} /></div>
            </div>

            {advisorFlow ? (
              <>
                <Button className="w-full" disabled={leaving} onClick={() => doLeave(true)}>
                  {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Register as alumnus and appoint advisor'}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Advisors keep consulting access to the workspace. They start hidden from the public website;
                  the "Show on public Members page" switch in their profile controls their visibility. The company
                  can be left empty and added later from the Alumni page.
                </p>
              </>
            ) : (
              <>
                <Button className="w-full" disabled={leaving} onClick={() => doLeave(false)}>
                  {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Move to alumni'}
                </Button>

                {targetIsBoard && (
                  <div className="border border-separator p-3 space-y-2">
                    <Button variant="outline" className="w-full" disabled={leaving} onClick={() => doLeave(true)}>Move to alumni and appoint as advisor</Button>
                    <p className="text-xs text-muted-foreground">
                      The advisor keeps consulting access to the workspace and starts hidden from the public
                      website; the visibility switch in their profile can show them later.
                    </p>
                  </div>
                )}

                <button type="button" className="text-xs text-muted-foreground underline w-full text-center" disabled={leaving} onClick={doJustRemove}>
                  Remove without adding to alumni
                </button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Expulsion confirmation */}
      <AlertDialog open={expelConfirm} onOpenChange={setExpelConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Expel {form.first_name} {form.surname}?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The member loses access to the workspace immediately, and their account is permanently deleted after one month.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => doSave()} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Expel member'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </RegisterPage>
  );
}
