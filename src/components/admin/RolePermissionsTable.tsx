import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { History, Info, Lock, ShieldCheck, Table2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ViewTabs } from '@/components/admin/calendar/CalendarKit';
import { useConfirm } from '@/components/admin/kit/ConfirmDialog';
import { Pinned, RegisterPage } from '@/components/admin/kit/Register';
import { supabase } from '@/integrations/supabase/client';
import { useAccess } from '@/hooks/useAccess';
import {
  resolveLevel, specialRulesFor, SPECIAL_RULES, DIVISION_SCOPED_RESOURCES, CANDIDATE_RESOURCES,
  type AccessChanges, type AccessLevel, type ResourceKey,
} from '@/lib/access/matrix';
import {
  LOCKED_ROLES, PAGE_RULES, FIXED_REASONS, SENSITIVE_PAGES, LEVEL_NAMES,
  allowedLevels, changesFromRows, defaultLevel, pageName,
} from '@/lib/access/role-access';
import type { AppRole } from '@/lib/roles';
import { SECTIONS } from '@/lib/workspace-sections';
import { isStepUpError, requestStepUp } from '@/lib/step-up';

// =====================================================================
// SETTINGS > ROLE PERMISSIONS (Step 124: changed here, by the President).
// ---------------------------------------------------------------------
// The grid is the page: who can use which part of the workspace, and how,
// for every role, with the President's changes applied and each changed
// cell marked. The President and the association account press a cell
// (on a computer or a phone: the page is in MOBILE_FULL_SUBSECTIONS, and
// the window fits 360 pixels), and a window asks the details: the level (Hidden, View
// or Full, the ones the rules do not allow greyed out with why), the
// default beside it, what the page holds and the special rules that stay.
// Applying takes effect at once on every layer (the menu, the server and
// the database) and is recorded in the Activity Log; History lists every
// change with Undo. A cell that cannot change opens the same window, to
// say why. What may change, and how far: src/lib/access/role-access.ts,
// checked again by the database (role_access_apply).
// =====================================================================

// Presentation metadata: the subsection order mirrors the workspace navigation.
const ROLES: { key: AppRole; label: string }[] = [
  { key: 'admin', label: 'Admin' }, { key: 'president', label: 'President' }, { key: 'vice_president', label: 'Vice President' },
  { key: 'head_of_asset_management', label: 'Head of Asset Management' }, { key: 'head_of_division', label: 'Head of Division' },
  { key: 'portfolio_manager', label: 'Portfolio Manager' }, { key: 'team_leader', label: 'Team Leader' }, { key: 'senior_analyst', label: 'Senior Analyst' },
  { key: 'analyst', label: 'Analyst' }, { key: 'head_of_media', label: 'Head of Media & Communication' }, { key: 'media_analyst', label: 'Media & Comm. Analyst' }, { key: 'operations_analyst', label: 'Operations Analyst' },
  { key: 'head_of_operations', label: 'Head of Operations' },
  // Step 128: one alumni role, former advisors included.
  { key: 'alumni', label: 'Alumni' }, { key: 'member', label: 'Member' }, { key: 'candidate', label: 'Applicant' }, { key: 'pending', label: 'Pending' },
];
const roleName = (r: AppRole) => ROLES.find((x) => x.key === r)?.label ?? r;

function cellLevel(role: AppRole, resource: ResourceKey, changes: AccessChanges): AccessLevel {
  if (role === 'candidate') return CANDIDATE_RESOURCES[resource] ?? 'none';
  return resolveLevel([role], resource, changes);
}

// On a computer the first column covers the strip of the pane's padding to
// its left, where the roles scrolling under it would otherwise show
// (as the kit's REGISTER_FIRST_COLUMN does, from lg up only: a phone scrolls the
// grid inside its frame, which has no such strip).
// Written out in full, because the stylesheet is built from the class names
// it finds in the source.
const FIRST_STRIP = "lg:before:absolute lg:before:inset-y-0 lg:before:-left-6 lg:before:w-6 lg:before:bg-background lg:before:content-['']";

const LEVEL_STYLE: Record<AccessLevel, { text: string; cls: string }> = {
  none: { text: '-', cls: 'text-muted-foreground/50' },
  view: { text: 'View', cls: 'bg-amber-50 text-amber-700' },
  edit: { text: 'Edit', cls: 'bg-sky-50 text-sky-700' },
  manage: { text: 'Full', cls: 'bg-emerald-50 text-emerald-700' },
};

/** What each level means, in the window that changes it. */
const LEVEL_MEANING: Record<'none' | 'view' | 'manage', string> = {
  none: 'The page is not in this role\'s menu, and the server gives this role nothing from it.',
  view: 'Opens the page and reads it, with light actions such as registering, previewing and downloading.',
  manage: 'Everything on the page, including creating, changing and removing.',
};

type Tab = 'grid' | 'history';

interface HistoryRow {
  id: number;
  role: string;
  resource: string;
  from: AccessLevel;
  to: AccessLevel;
  summary: string;
  by: string | null;
  at: string;
  undo_of: number | null;
}

interface Overview {
  can_edit: boolean;
  changes: { role: string; resource: string; level: string; changed_at?: string }[];
  history: HistoryRow[];
}

interface OpenCell { role: AppRole; resource: ResourceKey; label: string }

const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;

/**
 * Step 128: a change asks for the six-digit code (src/lib/step-up.ts); the
 * window opens and, once the code is confirmed, the change is sent again.
 */
async function withCode(run: () => PromiseLike<{ data: unknown; error: { message?: string } | null }>) {
  const first = await run();
  if (first.error && isStepUpError(first.error) && await requestStepUp()) return run();
  return first;
}

/** The workspace's date and time, on Rome's clock. */
function when(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function RolePermissionsTable() {
  const access = useAccess();
  const { confirm, dialog: confirmDialog } = useConfirm();
  // Whether the grid has more columns to its right, for the fade that says
  // so (Step 98). A true grid keeps its columns on a phone too, so it must
  // show that it scrolls.
  const [moreRight, setMoreRight] = useState(true);
  const [tab, setTab] = useState<Tab>('grid');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The cell whose window is open, and the level chosen in it.
  const [cell, setCell] = useState<OpenCell | null>(null);
  const [choice, setChoice] = useState<AccessLevel | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await rpc('role_access_overview');
    if (error) { setLoadError(error.message ?? 'The changes could not be read.'); return; }
    setLoadError(null);
    setOverview(data as Overview);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const changes = useMemo(() => changesFromRows(overview?.changes), [overview]);
  // Only the President and the association account change cells (the server checks again).
  const canEdit = !!overview?.can_edit && access.canManage('settings-roles');

  // The grid, with the changes applied.
  const grid = useMemo(() =>
    SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.map((it) => ({
        ...it,
        scoped: DIVISION_SCOPED_RESOURCES.includes(it.key),
        cells: ROLES.map((r) => ({
          role: r.key,
          level: cellLevel(r.key, it.key, changes),
          changed: !!changes[r.key]?.[it.key],
          special: specialRulesFor([r.key], it.key).length > 0,
        })),
      })),
    })), [changes]);

  const openCell = (role: AppRole, resource: ResourceKey, label: string) => {
    setCell({ role, resource, label });
    setChoice(null);
  };

  // The open cell's facts.
  const current = cell ? cellLevel(cell.role, cell.resource, changes) : 'none';
  const def = cell ? (cell.role === 'candidate' ? (CANDIDATE_RESOURCES[cell.resource] ?? 'none') : defaultLevel(cell.role, cell.resource)) : 'none';
  const allowed = cell ? allowedLevels(cell.role, cell.resource) : [];
  const editable = allowed.length > 1;
  const chosen = choice ?? current;
  const changedAt = cell ? overview?.changes.find((c) => c.role === cell.role && c.resource === cell.resource)?.changed_at : undefined;
  const whyFixed = !cell ? '' : LOCKED_ROLES[cell.role]
    ?? FIXED_REASONS[cell.resource]
    ?? 'This page is fixed for every role.';
  const cellRules = cell ? SPECIAL_RULES.filter((s) => s.resource === cell.resource && s.roles.includes(cell.role)) : [];
  const fullName = cell ? pageName(cell.resource) : '';
  const named = !!cell && fullName !== cell.resource;

  const apply = async (level: AccessLevel) => {
    if (!cell || saving) return;
    setSaving(true);
    // Step 128: a change of permissions asks for the six-digit code.
    const { data, error } = await withCode(() => rpc('role_access_apply', {
      p_changes: [{ role: cell.role, resource: cell.resource, level }],
    }));
    setSaving(false);
    if (error) { toast.error(isStepUpError(error) ? 'Not changed: the change needs the code we email you.' : (error.message ?? 'The change could not be applied.')); return; }
    setOverview(data as Overview);
    toast.success(`${roleName(cell.role)} · ${named ? fullName : cell.label}: ${LEVEL_NAMES[level]}`);
    setCell(null);
  };

  const undo = async (h: HistoryRow) => {
    const ok = await confirm({
      title: 'Undo this change?',
      body: <p><span className="text-foreground">{h.summary}</span>. The page goes back to {LEVEL_NAMES[h.from]} for this role, recorded as a change of its own.</p>,
      action: 'Undo change',
    });
    if (!ok) return;
    const { data, error } = await withCode(() => rpc('role_access_undo', { p_id: h.id }));
    if (error) { toast.error(isStepUpError(error) ? 'Not undone: the change needs the code we email you.' : (error.message ?? 'The change could not be undone.')); return; }
    setOverview(data as Overview);
    toast.success('Change undone');
  };

  const tabs = [
    { value: 'grid' as Tab, label: 'Permissions', icon: <Table2 className="h-4 w-4" aria-hidden /> },
    { value: 'history' as Tab, label: 'History', icon: <History className="h-4 w-4" aria-hidden /> },
  ];
  const changedCount = overview?.changes.length ?? 0;

  return (
    <RegisterPage>
      <Pinned>
      <WorkspacePageHeader
        title="Role Permissions"
        description="Who can use which parts of the workspace, and how."
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ViewTabs views={tabs} value={tab} onChange={(v) => setTab(v as Tab)} />
        {tab === 'grid' && (
          <span className="font-body text-xs text-muted-foreground" data-changed-count>
            {canEdit ? 'Press a cell to change it. ' : ''}
            {changedCount === 1 ? 'One cell changed by the President.' : changedCount > 1 ? `${changedCount} cells changed by the President.` : ''}
          </span>
        )}
        {loadError && <span role="alert" className="font-body text-xs text-destructive">{loadError}</span>}
      </div>

      {tab === 'grid' && (
        <div className="flex flex-wrap items-center gap-4 mb-4 font-body text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-100 inline-block" /> Full: interact plus create, edit and remove</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-amber-100 inline-block" /> View: open plus light actions (register, preview)</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-muted inline-block" /> - Hidden</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-accent inline-block" /> changed by the President</span>
          <span className="inline-flex items-center gap-1.5"><span className="text-accent">✦</span> special rule (see below)</span>
          <span className="inline-flex items-center gap-1.5"><span className="text-accent">÷</span> own-division data only</span>
          <HelpDot page="settings-roles" topic="levels" />
        </div>
      )}
      </Pinned>

      {tab === 'grid' && (
        <>
          {/* ONE SCROLL BAR UP AND DOWN: THE PAGE'S (Step 112). On a computer
              the page scrolls, the roles stay at the top of the window and
              the subsections on the left; on a phone the grid keeps its
              sideways scroll in its frame, and the fade on the right says
              there are more roles that way. */}
          <div className="relative">
            <div
              className="max-w-full border border-separator max-lg:overflow-x-auto max-lg:overscroll-x-contain"
              data-roles-grid
              onScroll={(e) => { const el = e.currentTarget; setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2); }}
            >
            <table className="border-collapse font-body text-xs">
              <thead>
                <tr>
                  <th className={`sticky left-0 top-0 z-30 bg-muted text-left px-3 py-2 font-serif text-sm border-b border-r border-separator min-w-[160px] sm:min-w-[210px] lg:-top-6 ${FIRST_STRIP}`}>Subsection</th>
                  {ROLES.map((r) => (
                    <th key={r.key} className="sticky top-0 z-20 bg-muted px-2 py-2 border-b border-separator align-bottom min-w-[84px] max-w-[110px] lg:-top-6">
                      <div className="text-[12px] font-normal text-muted-foreground text-center leading-tight">
                        {r.label}{LOCKED_ROLES[r.key] && <Lock className="ml-0.5 inline h-2.5 w-2.5 align-baseline opacity-60" aria-label="Fixed" />}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.map((sec) => (
                  <Fragment key={sec.section}>
                    <tr>
                      <td colSpan={ROLES.length + 1} className="bg-accent/5 border-b border-separator p-0">
                        <span className="sticky left-0 inline-block text-accent font-serif px-3 py-1.5 uppercase tracking-wider text-[12px]">{sec.section}</span>
                      </td>
                    </tr>
                    {sec.items.map((it) => (
                      <tr key={it.key} className="hover:bg-muted/30">
                        <th className={`sticky left-0 z-10 bg-background text-left font-normal px-3 py-1.5 border-b border-r border-separator ${FIRST_STRIP}`}>
                          {it.label}{it.scoped && <span className="text-accent ml-1" title="Data limited to the viewer's own division">÷</span>}
                        </th>
                        {it.cells.map((c) => {
                          const s = LEVEL_STYLE[c.level];
                          const content = (
                            <span className="whitespace-nowrap">{s.text}{c.special && <span className="text-accent align-super text-[9px]">✦</span>}</span>
                          );
                          return (
                            <td
                              key={c.role}
                              className={`relative text-center border-b border-separator ${s.cls} ${canEdit ? 'p-0' : 'px-2 py-1.5'}`}
                              title={c.changed ? `Changed by the President (default: ${LEVEL_NAMES[defaultLevel(c.role, it.key)]})` : undefined}
                              data-changed={c.changed ? '' : undefined}
                            >
                              {canEdit ? (
                                <button
                                  type="button"
                                  data-cell={`${c.role}:${it.key}`}
                                  onClick={() => openCell(c.role, it.key, it.label)}
                                  aria-label={`${roleName(c.role)}, ${it.label}: ${LEVEL_NAMES[c.level]}`}
                                  className="block w-full px-2 py-1.5 outline-none transition-[box-shadow] duration-150 hover:shadow-[inset_0_0_0_1px_hsl(var(--accent)/0.5)] focus-visible:shadow-[inset_0_0_0_2px_hsl(var(--accent))]"
                                >
                                  {content}
                                </button>
                              ) : content}
                              {c.changed && <span aria-label="Changed by the President" className="pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-accent" />}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
            </div>
            {moreRight && <div aria-hidden="true" className="pointer-events-none absolute inset-y-px right-px w-10 bg-gradient-to-l from-background to-transparent lg:hidden" />}
          </div>

          {/* Special rules */}
          <Pinned>
          <div className="mt-6 font-body">
            <div className="flex items-center gap-2 mb-2">
              <Info className="h-4 w-4 text-accent" />
              <span className="font-serif text-heading text-accent">Special rules</span>
            </div>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2 text-sm text-muted-foreground">
              {SPECIAL_RULES.map((s, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-accent mt-0.5">✦</span>
                  <span><span className="text-foreground">{s.roles.map((r) => roleName(r)).join(', ')}</span>: {s.label}</span>
                </li>
              ))}
              <li className="flex gap-2">
                <span className="text-accent mt-0.5">÷</span>
                <span>On Reports and Templates, analysts, senior analysts, team leaders and portfolio managers see only their <span className="text-foreground">own division's</span> material; a Head of Division sees their own by default and can switch to view other divisions; the Head of Asset Management sees all divisions.</span>
              </li>
              <li className="flex gap-2">
                <span className="text-accent mt-0.5">÷</span>
                <span>On People &gt; Members, portfolio managers, team leaders, senior analysts and analysts see only the people of their <span className="text-foreground">own division</span> (names, search and filters; no contact columns). Roles are assigned ONLY by the President and the association account, and nobody can ever change their own role: both rules are enforced by the server and the database.</span>
              </li>
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                <span>The President and the association account change a level by pressing its cell. Special rules stay as they are.</span>
              </li>
            </ul>
          </div>
          </Pinned>
        </>
      )}

      {tab === 'history' && (
        <div className="font-body" data-role-history>
          {!overview ? (
            <p className="text-sm text-muted-foreground">Loading the history.</p>
          ) : overview.history.length === 0 ? (
            <p className="border border-dashed border-separator px-4 py-5 text-sm text-muted-foreground">No change has been made: every role has the levels of the table.</p>
          ) : (
            <ul className="divide-y divide-separator border-y border-separator">
              {overview.history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="text-sm text-foreground">{h.summary}</p>
                    <p className="text-xs text-muted-foreground">{when(h.at)}{h.by ? ` · ${h.by}` : ''}{h.undo_of ? ' · an undo' : ''}</p>
                  </div>
                  {canEdit && (
                    <button type="button" onClick={() => void undo(h)} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-accent">
                      <Undo2 className="h-3.5 w-3.5" aria-hidden />Undo
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* The window a cell opens: the details of one role on one page. */}
      <Dialog open={!!cell} onOpenChange={(o) => { if (!o && !saving) setCell(null); }}>
        <DialogContent className="max-w-[30rem] font-body" data-cell-window>
          {cell && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl font-normal text-accent">{named ? fullName.split(' > ').slice(-1)[0] : cell.label}</DialogTitle>
                <DialogDescription>
                  {roleName(cell.role)}{named ? ` · ${fullName.split(' > ')[0]}` : ''}
                </DialogDescription>
              </DialogHeader>

              {editable ? (
                <div className="space-y-4">
                  <div role="radiogroup" aria-label="Level" className="space-y-2">
                    {(['none', 'view', 'manage'] as const).map((l) => {
                      const offered = allowed.includes(l);
                      const on = chosen === l;
                      return (
                        <button
                          key={l}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          disabled={!offered}
                          onClick={() => setChoice(l)}
                          data-level={l}
                          className={`flex w-full items-start gap-3 border px-3 py-2.5 text-left transition-colors duration-150 ${
                            on ? 'border-accent bg-accent/[0.05]'
                              : offered ? 'border-separator hover:border-accent/50'
                                : 'cursor-not-allowed border-separator/60 opacity-45'
                          }`}
                        >
                          <span aria-hidden className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${on ? 'border-accent' : 'border-muted-foreground/50'}`}>
                            {on && <span className="h-2 w-2 rounded-full bg-accent" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm text-foreground">
                              {LEVEL_NAMES[l]}
                              {l === def && <span className="ml-2 text-xs text-muted-foreground">default</span>}
                              {l === current && l !== def && <span className="ml-2 text-xs text-accent">now</span>}
                            </span>
                            <span className="block text-xs text-muted-foreground">{LEVEL_MEANING[l]}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    {changedAt && <p>Changed by the President on {when(changedAt)}; the table's level is {LEVEL_NAMES[def]}.</p>}
                    {PAGE_RULES[cell.resource] === 'hide' && <p>Here a role can be lowered or given its level back, not raised: what it would see depends on rules the server keeps for each role.</p>}
                    {PAGE_RULES[cell.resource] === 'view_max' && <p>Role Permissions can be shown or hidden, never given in full: only the President and the association account change permissions.</p>}
                    {SENSITIVE_PAGES.includes(cell.resource) && <p className="text-foreground">This page holds people's personal or financial data.</p>}
                    {cellRules.length > 0 && <p>Special rules stay as they are: {cellRules.map((s) => s.label).join(' ')}</p>}
                    <p>It applies to everyone with this role, at once: in the menu at their next page load, and on the server within half a minute. It is recorded in the Activity Log and can be undone from History.</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-sm">
                  <p className="flex items-center gap-2 text-foreground"><Lock className="h-4 w-4 text-muted-foreground" aria-hidden />{LEVEL_NAMES[current]}</p>
                  <p className="text-muted-foreground">{whyFixed}</p>
                </div>
              )}

              <DialogFooter className="gap-2 sm:gap-2">
                {editable && current !== def && (
                  <Button type="button" variant="ghost" className="mr-auto" disabled={saving} onClick={() => void apply(def)}>Reset to {LEVEL_NAMES[def]}</Button>
                )}
                <Button type="button" variant="outline" disabled={saving} onClick={() => setCell(null)}>{editable ? 'Cancel' : 'Close'}</Button>
                {editable && (
                  <Button type="button" disabled={saving || chosen === current} onClick={() => void apply(chosen)} data-cell-apply>
                    {saving ? 'Applying' : 'Apply'}
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </RegisterPage>
  );
}
