import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { callFunction, friendlyError, invokeFunction } from '@/lib/errors';
import { useAuth } from '@/contexts/AuthContext';
import { useLatestSession } from '@/hooks/use-latest-session';
import { useAccess } from '@/hooks/useAccess';
import { Loader2, Clock, ChevronDown, ChevronRight, Trash2, Search, ShieldCheck, Pencil, Save, User as UserIcon } from 'lucide-react';
import MembersManagement from '@/components/admin/MembersManagement';
import { MemberEmailsDialog, type MemberEmailsTarget } from '@/components/admin/people/MemberEmailsDialog';
import { memberEmailRegister, type MemberEmail } from '@/lib/ops-api';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/members-api';
import { currentSemester } from '@/lib/semester';
import linkedinIcon from '@/assets/linkedin-icon.png';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { ColumnFilter } from '@/components/admin/ColumnFilter';
import { FilterSheet, FilterSummary, filterChips, type FilterGroup } from '@/components/admin/kit/Filters';
import { RecordCard, RecordList } from '@/components/admin/kit/RecordCard';
import { MoreMenu } from '@/components/admin/kit/MoreMenu';
import { REGISTER_HEAD, RegisterFrame } from '@/components/admin/kit/Register';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  type AppRole, type OrgDivision, roleLabel, divisionLabels, normalizeRole, assignmentDivision,
  divisionsForRole, roleNeedsDivision,
} from '@/lib/roles';

const ADMIN_EMAIL = 'as.minerva@unibocconi.it';

interface UserRow {
  id: string;
  email: string;
  full_name: string | null;
  created_at: string;
  role: AppRole;              // normalised (canonical) role
  division: OrgDivision | null;
  role_id: string;
  /** Step 127: the account's member record, when it has one (by account, then by address). */
  member: { id: string; photo_url: string | null; phone: string | null; membership_status: string | null; linkedin_url: string | null } | null;
}

/** A member record as admin-users lists it beside the accounts (Step 127). */
interface MemberLink { id: string; user_id: string | null; email: string | null; photo_url: string | null; phone: string | null; membership_status: string | null; linkedin_url: string | null }

// Roles that can be granted from this page. Assigning here writes the
// person's MEMBER PROFILE (People > Members): one email, one user, one role.
// 'admin' is reserved for the association account and cannot be granted;
// 'alumni' is reached only through the leave flow.
//
// ADVISOR IS HERE NOW. It was left out because every advisor is a registered
// alumnus and the registration happens in People > Members, which is a true
// description of the association's practice but was being enforced by simply
// omitting the option. The result was a page that could not grant the role it
// existed to grant, and an existing advisor who could be moved off the role
// but never back onto it. People > Members is still the fuller route, because
// it registers the person in the alumni directory in the same step; the
// dialog says so rather than the list omitting the row.
//
// STEP 128: THE ADVISOR ROLE IS MERGED INTO THE ALUMNI ROLE (the
// President's decision), and Alumni is granted here in its place: the
// person keeps the Workspace with the alumni pages and leaves People >
// Members, the fees and every member count (admin-users).
const ASSIGNABLE_ROLES: AppRole[] = [
  'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
  'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'head_of_media',
  'media_analyst', 'operations_analyst', 'head_of_operations', 'alumni', 'member',
];
// A user with one of these (or no role row) is "pending": not yet given real access.
const PENDING_ROLES: AppRole[] = ['member', 'pending'];

// Role ⇄ division pairing comes from the shared rules in src/lib/roles.ts:
// the SAME rules used by People → Members and enforced by the edge
// functions, so the two role-assignment surfaces can never drift apart.

const UserManagement = () => {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string[]>([]);
  const [divFilter, setDivFilter] = useState<string[]>([]);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState<{ role: AppRole; division: OrgDivision | null }>({ role: 'analyst', division: null });
  const [confirmDelete, setConfirmDelete] = useState<UserRow | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const { toast } = useToast();
  const { user: currentUser, session } = useAuth();
  // Step 127: the email counts load once per signed-in user (Step 126 rule).
  const { sessionRef, userId } = useLatestSession();
  const { canManage, canView } = useAccess();
  const canEdit = canManage('settings-users');

  // =================================================================
  // STEP 127: THE AUTOMATIC EMAILS EACH PERSON RECEIVED this semester,
  // moved here from People > Members (Step 110, Step 115): for the roles
  // that read the Sent Emails register, by member record, every address
  // they are known by, with no row limit (`member_emails`).
  // =================================================================
  const seesEmails = canView('ops-auto-emails');
  const [emailsOf, setEmailsOf] = useState<Record<string, { received: number; items: MemberEmail[] }> | null>(null);
  const [emailListOf, setEmailListOf] = useState<MemberEmailsTarget | null>(null);

  // =================================================================
  // THE REGISTER IS READ THROUGH THE FUNCTION, NOT OFF THE TABLES.
  // -----------------------------------------------------------------
  // It used to select `profiles` and `user_roles` directly. Their SELECT
  // policy is `is_admin()` - the two roles `admin` and `president` - and
  // the matrix grants the VICE PRESIDENT 'view' on this subsection. So a
  // Vice President saw the item in the navigation, opened it, and got a
  // table with nothing in it: row-level security does not refuse a
  // query, it filters it, and a filtered-to-empty result is
  // indistinguishable from an association with no members.
  //
  // `admin-users` answers from the same matrix the navigation used, so
  // the two can no longer disagree. WRITING is unchanged and still
  // reserved to the President and the association account, which the
  // reply states directly rather than leaving to be discovered at the
  // Save button.
  // =================================================================
  const fetchUsers = async () => {
    try {
      const data = await invokeFunction<{
        profiles: { id: string; email: string; full_name: string | null; created_at: string }[];
        roles: { id: string; user_id: string; role: string; division: string | null }[];
        applicantIds: string[];
        members?: MemberLink[];
      }>('admin-users', { body: { action: 'list' }, session });
      const profiles = data.profiles;
      const roles = data.roles;
      // Each account's member record: by the account first, then by its address.
      const byUser = new Map<string, MemberLink>();
      const byEmail = new Map<string, MemberLink>();
      for (const m of data.members ?? []) {
        if (m.user_id) byUser.set(m.user_id, m);
        if (m.email) byEmail.set(m.email.trim().toLowerCase(), m);
      }
      // Applicants live in Recruiting → Candidates, not here.
      const applicantIds = new Set(data.applicantIds || []);

      const rows: UserRow[] = (profiles || []).map((profile) => {
        const ur = roles?.find((r) => r.user_id === profile.id);
        const rawRole = (ur?.role as AppRole) || 'pending';
        const rawDiv = (ur?.division as OrgDivision | null) ?? null;
        return {
          id: profile.id, email: profile.email, full_name: profile.full_name, created_at: profile.created_at,
          // Normalise legacy roles (head_of_quant → head_of_division, ...) so the
          // selectors always show a valid option and never send a stale value.
          role: normalizeRole(rawRole),
          division: assignmentDivision({ role: rawRole, division: rawDiv }),
          role_id: ur?.id || '',
          member: (() => {
            const m = byUser.get(profile.id) ?? byEmail.get((profile.email || '').trim().toLowerCase());
            return m ? { id: m.id, photo_url: m.photo_url, phone: m.phone, membership_status: m.membership_status, linkedin_url: m.linkedin_url } : null;
          })(),
        };
      }).filter((u) => {
        const roleStr = String(u.role);
        if (roleStr === 'candidate') return false;
        if (applicantIds.has(u.id) && ['member', 'pending', 'candidate'].includes(roleStr)) return false;
        return true;
      });
      setUsers(rows);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast({ title: 'Error', description: friendlyError(error, 'Failed to fetch users'), variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };
  // The register is read through an edge function now, so it needs the
  // session. On a cold load that arrives a tick after the component does;
  // fetching before it is there would send an unauthenticated request and
  // show an empty table, which is the exact failure this replaced.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (session) fetchUsers(); }, [session]);

  const openEdit = (u: UserRow) => {
    setEditing(u);
    setEditForm({ role: u.role, division: u.division });
  };

  // Changing the role re-scopes the division to what that role allows.
  const changeEditRole = (role: AppRole) => {
    setEditForm((f) => {
      const opts = divisionsForRole(role);
      if (opts.length === 0) return { role, division: null };
      if (opts.length === 1) return { role, division: opts[0] };
      return { role, division: f.division && opts.includes(f.division) ? f.division : null };
    });
  };

  // =================================================================
  // THE LIST ALWAYS CONTAINS THE ROLE THE PERSON ACTUALLY HOLDS.
  // -----------------------------------------------------------------
  // A Select whose value matches no item renders an EMPTY trigger. Every
  // role this page cannot grant - alumni, candidate, pending, admin, and
  // until now advisor - therefore opened this dialog with the Role field
  // blank, so the control could not state what it was about to change,
  // and the only thing it could do was move the person off that role.
  //
  // The unassignable ones are shown as the current value and disabled:
  // present, so the field reads correctly, and unselectable, so this page
  // still cannot grant them.
  // =================================================================
  const editRoleOptions = useMemo<{ role: AppRole; disabled: boolean }[]>(() => {
    const list = ASSIGNABLE_ROLES.map((role) => ({ role, disabled: false }));
    if (editing && !ASSIGNABLE_ROLES.includes(editing.role)) {
      return [{ role: editing.role, disabled: true }, ...list];
    }
    return list;
  }, [editing]);

  const editValid = useMemo(() => {
    if (!editing) return false;
    if (roleNeedsDivision(editForm.role)) {
      if (!editForm.division || !divisionsForRole(editForm.role).includes(editForm.division)) return false;
    }
    const changed = editForm.role !== editing.role || (editForm.division ?? null) !== (editing.division ?? null);
    return changed;
  }, [editing, editForm]);

  const applyRole = async () => {
    if (!editing) return;
    setBusyUserId(editing.id);
    try {
      const { data, error } = await callFunction('admin-users', { body: { action: 'set-role', userId: editing.id, role: editForm.role, division: editForm.division }, session });
      // Surface the function's real message (invoke reports non-2xx as `error`).
      if (error) {
        let msg = error.message || 'Failed to update role';
        try {
          const ctx = (error as unknown as { context?: Response }).context;
          if (ctx && typeof ctx.json === 'function') { const b = await ctx.json(); if (b?.error) msg = b.error; }
        } catch { /* keep default */ }
        toast({ title: 'Could not update', description: msg, variant: 'destructive' });
        return;
      }
      if (data?.error) { toast({ title: 'Could not update', description: data.error, variant: 'destructive' }); return; }
      toast({ title: 'Role updated', description: `${editing.full_name || editing.email} is now ${roleLabel(editForm.role, editForm.division)}.` });
      setEditing(null);
      await fetchUsers();
    } catch (e) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Failed to update role', variant: 'destructive' });
    } finally {
      setBusyUserId(null);
    }
  };

  const deleteUser = async (u: UserRow) => {
    setBusyUserId(u.id);
    try {
      const { data, error } = await callFunction('admin-users', { body: { action: 'delete', userId: u.id }, session });
      if (error) throw error;
      if (data?.error) { toast({ title: 'Could not delete', description: data.error, variant: 'destructive' }); return; }
      toast({ title: 'User deleted' });
      await fetchUsers();
    } catch (e) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Failed to delete user', variant: 'destructive' });
    } finally {
      setBusyUserId(null);
      setConfirmDelete(null);
    }
  };

  const pendingUsers = useMemo(() => users.filter((u) => PENDING_ROLES.includes(u.role)), [users]);

  // Every pending approval at once (Step 110): the accounts this list
  // shows, each checked again by the server before it goes.
  const deleteAllPending = async () => {
    setDeletingAll(true);
    try {
      const ids = pendingUsers.filter((u) => u.id !== currentUser?.id).map((u) => u.id);
      const { data, error } = await callFunction('admin-users', { body: { action: 'delete-pending', userIds: ids }, session });
      if (error) throw error;
      if (data?.error) { toast({ title: 'Could not delete', description: data.error, variant: 'destructive' }); return; }
      const kept = (data?.kept ?? []) as { name: string; reason: string }[];
      toast({
        title: `${data?.deleted ?? 0} pending ${data?.deleted === 1 ? 'account' : 'accounts'} deleted`,
        description: kept.length ? `Kept: ${kept.map((k) => `${k.name} (${k.reason})`).join('; ')}.` : undefined,
      });
      await fetchUsers();
    } catch (e) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Failed to delete the pending accounts', variant: 'destructive' });
    } finally {
      setDeletingAll(false);
      setConfirmDeleteAll(false);
    }
  };
  const approvedUsers = useMemo(() => users.filter((u) => !PENDING_ROLES.includes(u.role)), [users]);
  const memberIds = useMemo(() => approvedUsers.map((u) => u.member?.id).filter((id): id is string => !!id), [approvedUsers]);
  useEffect(() => {
    if (!seesEmails || !memberIds.length) return;
    let live = true;
    memberEmailRegister(sessionRef.current, memberIds, new Date(`${currentSemester().start}T00:00:00`).toISOString())
      .then((r) => { if (live) setEmailsOf(r); })
      .catch(() => { if (live) setEmailsOf(null); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seesEmails, memberIds.join(','), userId]);
  const emailsFor = (u: UserRow) => (u.member ? emailsOf?.[u.member.id] ?? { received: 0, items: [] } : null);
  const openEmails = (u: UserRow) => {
    const e = emailsFor(u);
    if (!u.member || !e) return;
    setEmailListOf({ memberId: u.member.id, name: u.full_name || u.email, semester: currentSemester().label, registerEmail: u.email, items: e.items });
  };

  const roleOptions = useMemo(() => {
    const present = [...new Set(approvedUsers.map((u) => u.role))];
    return present.map((r) => ({ value: r, label: roleLabel(r, null) }));
  }, [approvedUsers]);
  const divisionOptions = useMemo(() => {
    const present = [...new Set(approvedUsers.map((u) => u.division).filter(Boolean) as OrgDivision[])];
    return present.map((d) => ({ value: d, label: divisionLabels[d] ?? d }));
  }, [approvedUsers]);


  const clearAllFilters = () => {
    setRoleFilter([]);
    setDivFilter([]);
    setSearchQuery('');
  };

  const filteredApproved = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return approvedUsers
      .filter((u) => roleFilter.length === 0 || roleFilter.includes(u.role))
      .filter((u) => divFilter.length === 0 || (u.division && divFilter.includes(u.division)))
      .filter((u) =>
        u.email.toLowerCase().includes(q) ||
        (u.full_name?.toLowerCase().includes(q) ?? false) ||
        roleLabel(u.role, u.division).toLowerCase().includes(q));
  }, [approvedUsers, searchQuery, roleFilter, divFilter]);

  if (isLoading) {
    return <div><WorkspacePageHeader title="Users" description="Assign workspace roles and manage access." /><WorkspaceLoader /></div>;
  }

  // Row action buttons (edit + delete), shown only to those who may manage users.
  const rowActions = (u: UserRow) => {
    const isSelf = u.id === currentUser?.id;
    const isAdminAccount = u.email === ADMIN_EMAIL;
    if (!canEdit) return <Badge variant="secondary">{roleLabel(u.role, u.division)}</Badge>;
    if (isAdminAccount) return <Badge variant="secondary">Association account</Badge>;
    // Nobody edits their own role, the President included: a role is always
    // assigned by someone else (the server rejects self-changes too).
    if (isSelf) return <Badge variant="secondary" title="Your own role can only be changed by another President or the association account.">Your account</Badge>;
    // Change role on the row; removing the account in More, last and in
    // red, behind the same confirmation as before (Step 98).
    return (
      <div className="flex items-center gap-2 justify-end">
        <Button variant="outline" size="sm" className="h-11 lg:h-8 max-lg:flex-1" disabled={busyUserId === u.id} onClick={() => openEdit(u)}>
          <Pencil className="h-3.5 w-3.5 mr-1.5" />Change role
        </Button>
        <MoreMenu
          label={`More actions for ${u.full_name || u.email}`}
          title={u.full_name || u.email}
          triggerClassName="lg:h-8 lg:w-8"
          actions={[{ key: 'remove', label: 'Remove this account', icon: Trash2, destructive: true, disabled: busyUserId === u.id, onSelect: () => setConfirmDelete(u) }]}
        />
      </div>
    );
  };
  // The column funnels as a list, for the phone's Filters sheet and the
  // line that names every filter that is on (Step 98).
  const filterGroups: FilterGroup[] = [
    { key: 'role', label: 'Role', options: roleOptions, selected: roleFilter, onChange: setRoleFilter },
    { key: 'division', label: 'Division', options: divisionOptions, selected: divFilter, onChange: setDivFilter },
  ];
  const noun = { one: 'approved user', many: 'approved users' };

  return (
    <div className="space-y-6">
      <WorkspacePageHeader
        title="Users"
        description="The accounts connected to the workspace, and their roles."
      />

      {!canEdit && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground font-body border border-separator rounded-lg px-4 py-2">
          <ShieldCheck className="h-4 w-4 text-accent" /> You can view who has which role. Only the President and Admin can change roles.
        </div>
      )}

      {/* Pending approvals: secondary, collapsed by default. */}
      <div className="border border-separator rounded-lg">
        <button type="button" onClick={() => setPendingOpen((o) => !o)}
          className="w-full flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 min-h-11 font-body">
          <span className="flex items-center gap-2 text-sm">
            {pendingOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            <Clock className="h-4 w-4 text-amber-600" />
            <span className="text-foreground">Pending approvals</span>
            <Badge variant={pendingUsers.length ? 'default' : 'secondary'}>{pendingUsers.length}</Badge>
          </span>
          <span className="text-xs text-muted-foreground">Accounts without a workspace role yet</span>
        </button>
        {pendingOpen && (
          <div className="border-t border-separator">
            {canEdit && pendingUsers.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-separator bg-muted/30 px-4 py-2.5 font-body">
                <span className="text-xs text-muted-foreground">Remove every account in this list in one go, for example after a recruiting season.</span>
                <Button variant="outline" size="sm" className="h-11 border-destructive/50 text-destructive hover:bg-destructive hover:text-destructive-foreground lg:h-8"
                  disabled={deletingAll} onClick={() => setConfirmDeleteAll(true)}>
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />Delete all {pendingUsers.length}
                </Button>
              </div>
            )}
            {pendingUsers.length === 0
              ? <p className="px-4 py-6 text-center text-sm text-muted-foreground font-body">No accounts are waiting for a role.</p>
              : pendingUsers.map((u) => (
                <div key={u.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 border-b border-separator last:border-b-0 font-body">
                  <div className="min-w-0 flex-1">
                    <div className="text-foreground truncate">{u.full_name || '-'}</div>
                    <div className="text-xs text-muted-foreground truncate">{u.email}</div>
                  </div>
                  {/* An account waiting here is not always one to admit. A
                      duplicate sign-up, a typo in an address, somebody who
                      never went on to apply: the only thing this list could
                      do with them was give them a role, so they accumulated
                      with no way out. Removing is the same guarded action
                      the approved list already has, and runs through the
                      same confirmation. */}
                  {canEdit
                    ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="outline" size="sm" className="h-11 lg:h-8 max-lg:flex-1" onClick={() => openEdit(u)}><Pencil className="h-3.5 w-3.5 mr-1.5" />Assign role</Button>
                        <MoreMenu
                          label={`More actions for ${u.full_name || u.email}`}
                          title={u.full_name || u.email}
                          triggerClassName="lg:h-8 lg:w-8"
                          actions={[{ key: 'remove', label: 'Remove this account', icon: Trash2, destructive: true, disabled: busyUserId === u.id, onSelect: () => setConfirmDelete(u) }]}
                        />
                      </div>
                    )
                    : <Badge variant="secondary" className="shrink-0">{roleLabel(u.role, u.division)}</Badge>}
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Approved users: primary. */}
      <div>
        <div className="mb-3 flex flex-col gap-3 sm:flex-row">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input className="pl-10 font-body h-11 lg:h-10" placeholder="Search by name, email or role"
              value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
          </div>
          <FilterSheet groups={filterGroups} shown={filteredApproved.length} noun={noun} onClearAll={clearAllFilters} />
        </div>
        {approvedUsers.length > 0 && (
          <FilterSummary
            shown={filteredApproved.length}
            total={approvedUsers.length}
            noun={noun}
            chips={filterChips(filterGroups, { value: searchQuery, clear: () => setSearchQuery('') })}
            onClearAll={clearAllFilters}
          />
        )}

        {approvedUsers.length === 0 ? (
          <Card><CardContent className="py-12 text-center"><p className="font-body text-muted-foreground">No users with a role yet.</p></CardContent></Card>
        ) : filteredApproved.length === 0 ? (
          <Card><CardContent className="py-12 text-center"><p className="font-body text-muted-foreground">No users match the current filters.</p></CardContent></Card>
        ) : (
          <>
          {/* On a phone, a card per account: the name, the address, the
              role; Change role at the foot (Step 98). */}
          <RecordList label="Approved users">
            {filteredApproved.map((u) => (
              <RecordCard
                key={u.id}
                title={(
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden bg-muted" aria-hidden="true">
                      {u.member?.photo_url ? <img src={u.member.photo_url} alt="" className="h-full w-full object-cover" /> : <UserIcon className="h-4 w-4 text-muted-foreground" />}
                    </span>
                    <span>{u.full_name || '-'} {u.id === currentUser?.id && <span className="text-xs text-muted-foreground">(you)</span>}</span>
                  </span>
                )}
                meta={u.email}
                lines={(
                  <div>
                    {roleLabel(u.role, u.division)}
                    {u.division && <span className="text-muted-foreground"> · {divisionLabels[u.division] ?? u.division}</span>}
                    {u.member?.phone && <div className="text-xs text-muted-foreground">{u.member.phone}</div>}
                    {u.member?.membership_status && <div className="text-xs text-muted-foreground">{MEMBERSHIP_STATUS_LABELS[u.member.membership_status as keyof typeof MEMBERSHIP_STATUS_LABELS] ?? u.member.membership_status}</div>}
                    {seesEmails && emailsOf && emailsFor(u) && (
                      <button type="button" data-ro className="min-h-11 text-xs underline decoration-dotted underline-offset-4" onClick={() => openEmails(u)}>
                        {emailsFor(u)!.received} automatic emails received this semester
                      </button>
                    )}
                  </div>
                )}
                actions={canEdit ? <div className="w-full">{rowActions(u)}</div> : undefined}
              />
            ))}
          </RecordList>
          <RegisterFrame>
            <table className="w-full text-left font-body text-sm">
              <thead className={REGISTER_HEAD}>
                <tr>
                  <th className="px-3 py-2 font-normal"><span className="sr-only">Photo</span></th>
                  <th className="px-3 py-2 font-normal">Name</th>
                  <th className="px-3 py-2 font-normal">Email</th>
                  <th className="px-3 py-2 font-normal">Phone</th>
                  <th className="px-3 py-2 font-normal"><ColumnFilter label="Role" options={roleOptions} selected={roleFilter} onChange={setRoleFilter} /></th>
                  <th className="px-3 py-2 font-normal"><ColumnFilter label="Division" options={divisionOptions} selected={divFilter} onChange={setDivFilter} /></th>
                  <th className="px-3 py-2 font-normal text-center">In</th>
                  <th className="px-3 py-2 font-normal">Membership</th>
                  {seesEmails && <th className="px-3 py-2 font-normal whitespace-nowrap" title={`Automatic emails received since ${currentSemester().label} began`}>Emails</th>}
                  <th className="px-3 py-2 font-normal text-right">{canEdit ? 'Actions' : ' '}</th>
                </tr>
              </thead>
              <tbody>
                {filteredApproved.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="border-t border-separator align-middle">
                      <td className="px-3 py-2">
                        <div className="flex h-9 w-9 items-center justify-center overflow-hidden bg-muted">
                          {u.member?.photo_url ? <img src={u.member.photo_url} alt="" className="h-full w-full object-cover" /> : <UserIcon className="h-4 w-4 text-muted-foreground" />}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-foreground whitespace-nowrap">
                        {u.full_name || '-'} {isSelf && <span className="text-xs text-muted-foreground">(you)</span>}
                      </td>
                      {/* Step 127: ten columns fit a computer's pane: a long address is
                          shortened (the whole of it on hover), a role and a division may
                          take two lines. */}
                      <td className="max-w-[13rem] truncate px-3 py-2 text-muted-foreground" title={u.email}>{u.email}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{u.member?.phone || '-'}</td>
                      <td className="min-w-[8.5rem] px-3 py-2 text-foreground">{roleLabel(u.role, u.division)}</td>
                      <td className="min-w-[7rem] px-3 py-2">{u.division ? (divisionLabels[u.division] ?? u.division) : '-'}</td>
                      <td className="px-3 py-2 text-center">
                        {u.member?.linkedin_url ? (
                          <a href={u.member.linkedin_url} target="_blank" rel="noopener noreferrer" title="Open LinkedIn profile" className="inline-flex">
                            <img src={linkedinIcon} alt="LinkedIn" width={18} height={18} className="h-[1.15rem] w-[1.15rem] shrink-0 object-contain opacity-80" />
                          </a>
                        ) : <span className="text-muted-foreground">-</span>}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{u.member?.membership_status ? (MEMBERSHIP_STATUS_LABELS[u.member.membership_status as keyof typeof MEMBERSHIP_STATUS_LABELS] ?? u.member.membership_status) : '-'}</td>
                      {seesEmails && (
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums text-muted-foreground">
                          {emailsOf && emailsFor(u) ? (
                            <button
                              type="button" data-ro
                              onClick={() => openEmails(u)}
                              className="rounded-sm underline decoration-dotted underline-offset-4 hover:text-accent hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              aria-label={`Automatic emails received by ${u.full_name || u.email} this semester: ${emailsFor(u)!.received}. Show which.`}
                            >
                              <span className="text-foreground">{emailsFor(u)!.received}</span>
                            </button>
                          ) : '-'}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right">{rowActions(u)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </RegisterFrame>
          </>
        )}
      </div>

      {/* STEP 127: THE ALUMNI ON THE REGISTER (former advisors included
          since Step 128), never in People > Members: the same page and
          edit window, for the readers of People > Members. */}
      {canView('people-members') && (
        <section className="border-t border-separator pt-6" data-users-advisors>
          <MembersManagement scope="advisors" />
        </section>
      )}

      <MemberEmailsDialog target={emailListOf} onClose={() => setEmailListOf(null)} />

      {/* Change-role dialog (also used to assign a pending account). */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif inline-flex items-center gap-2">Change role <HelpDot page="settings-users" topic="change-role" /></DialogTitle>
            <DialogDescription className="font-body">
              {editing && <><span className="text-foreground">{editing.full_name || editing.email}</span> is currently <span className="text-foreground">{roleLabel(editing.role, editing.division)}</span>. This writes the person's member profile (the single record behind People &gt; Members and this page); permissions follow immediately and the change is recorded in the activity log.</>}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 font-body">
            <div className="space-y-1">
              <Label>Role</Label>
              <Select value={editForm.role} onValueChange={(v) => changeEditRole(v as AppRole)}>
                <SelectTrigger aria-label="Role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {editRoleOptions.map(({ role, disabled }) => (
                    <SelectItem key={role} value={role} disabled={disabled}>
                      {roleLabel(role, null)}{disabled ? ' (current, set elsewhere)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {roleNeedsDivision(editForm.role) && (
              <div className="space-y-1">
                <Label>Division</Label>
                <Select value={editForm.division ?? ''} onValueChange={(v) => setEditForm((f) => ({ ...f, division: v as OrgDivision }))}
                  disabled={divisionsForRole(editForm.role).length === 1}>
                  <SelectTrigger aria-label="Division" className={!editForm.division ? 'border-amber-400' : ''}><SelectValue placeholder="Select a division…" /></SelectTrigger>
                  <SelectContent>
                    {divisionsForRole(editForm.role).map((d) => <SelectItem key={d} value={d}>{divisionLabels[d]}</SelectItem>)}
                  </SelectContent>
                </Select>
                {divisionsForRole(editForm.role).length === 1 && (
                  <p className="text-xs text-muted-foreground">{roleLabel(editForm.role, null)} always belongs to {divisionLabels[divisionsForRole(editForm.role)[0]]}.</p>
                )}
              </div>
            )}
            {!roleNeedsDivision(editForm.role) && (
              <p className="text-xs text-muted-foreground">This role carries no division: the board is not a division.</p>
            )}
            {/* Step 128: what granting Alumni here does, said at the moment of
                choosing rather than left for the person to discover later. */}
            {normalizeRole(editForm.role) === 'alumni' && normalizeRole(editing?.role ?? 'member') !== 'alumni' && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 space-y-1.5">
                <p>
                  An alumnus keeps the Workspace with the alumni pages: the Dashboard, their profile, Career,
                  and the Calendar, Reports, Events and People to read. Everything else closes.
                </p>
                <p>
                  They leave People &gt; Members, the membership fee and every member count. Any fee they have
                  not yet paid for an open collection is cleared; a payment already made is kept.
                </p>
                <p>
                  This grants the role only. It does <strong>not</strong> add them to the alumni directory:
                  to do both at once, use <strong>People &gt; Members</strong> and move them to alumni.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={applyRole} disabled={!editValid || busyUserId === editing?.id}>
              {busyUserId === editing?.id ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving</> : <><Save className="h-4 w-4 mr-2" />Save role</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm delete */}
      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this user?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete && <>This permanently deletes <span className="text-foreground font-medium">{confirmDelete.full_name || confirmDelete.email}</span>, their profile and role. This cannot be undone.</>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => confirmDelete && deleteUser(confirmDelete)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Every pending approval at once (Step 110). */}
      <AlertDialog open={confirmDeleteAll} onOpenChange={(o) => { if (!o && !deletingAll) setConfirmDeleteAll(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all {pendingUsers.length} pending accounts?</AlertDialogTitle>
            <AlertDialogDescription>
              Every account in Pending approvals is deleted permanently, with its profile. Anyone who has been given a role in the meantime, an applicant or the association account is kept. A person on the members register stays on it and only loses the account link. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingAll}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deletingAll}
              onClick={(e) => { e.preventDefault(); void deleteAllPending(); }}>
              {deletingAll ? 'Deleting' : `Delete all ${pendingUsers.length}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default UserManagement;
