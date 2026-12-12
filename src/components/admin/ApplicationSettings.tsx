import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { callFunction, friendlyError } from '@/lib/errors';
import { useAuth } from '@/contexts/AuthContext';
import { Save, Loader2, Lock, Unlock, Eye, ExternalLink, Pencil, ArrowDown } from 'lucide-react';
import { formatStamp } from '@/lib/event-time';
import { Textarea } from '@/components/ui/textarea';
import type { DivisionQuestions } from '@/components/admin/FormSettings';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { Switch } from '@/components/ui/switch';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { APPLY_DIVISIONS, applyDivisionLabel, closedApplyDivisions } from '@/lib/applications-api';
import { formatFilledDivisionsSentence } from '@/lib/join-content';
import type { OrgDivision } from '@/lib/roles';
import logoWhite from '@/assets/logo-white.svg';
import { JOIN_STATUS_COPY, formatDeadlineSentence, JOIN_DECLARATION, joinDeclarationParagraphs } from '@/lib/join-content';
import { ApplicationsOpenLabel } from '@/components/shared/ApplicationsOpenLabel';
import { ONE_ASSOCIATION, BOCCONI_ASSOCIATIONS_URL } from '@/lib/declaration-text';
import { DeclarationBody } from '@/components/shared/DeclarationBody';
import type { DeclarationSwitches } from '@/lib/declarations-api';
import { useAccess } from '@/hooks/useAccess';

// ═══════════════════════════════════════════════════════════════════════
// THE ONE-ASSOCIATION DECLARATION (Step 97): three switches, all off until
// turned on. The first two decide who is asked to sign it; the third
// decides whether the Join page explains it. Like the divisions, each is
// saved the moment it moves. The two that change what people must sign
// are confirmed first.
// ═══════════════════════════════════════════════════════════════════════
const DECLARATION_ROWS: { key: keyof DeclarationSwitches; title: string; on: string; off: string; confirmOn?: string; confirmOff?: string }[] = [
  {
    key: 'declaration_at_offer', title: 'Before accepting an offer',
    on: 'New members sign it to accept their offer', off: 'Offers are accepted without it',
    confirmOn: 'From now on, a candidate cannot accept an offer without also signing the one-association declaration, as a separate signature with their typed name. Offers already accepted are not affected.',
    confirmOff: 'Offers are accepted as before, without the declaration. Declarations already signed are kept.',
  },
  {
    key: 'declaration_at_commitment', title: 'With the semester commitment',
    on: 'Members sign it when they confirm their commitment', off: 'The commitment does not ask for it',
    confirmOn: 'From now on, members who confirm their semester commitment also sign the one-association declaration, as a separate signature, unless they have already signed it for the semester. The commitment emails say so.',
    confirmOff: 'The semester commitment no longer asks for the declaration. Declarations already signed are kept.',
  },
  {
    key: 'declaration_on_join', title: 'Explained on the Join page',
    on: 'The Join page has a section about it', off: 'The Join page does not mention it',
  },
];
const SWITCHES_OFF: DeclarationSwitches = { declaration_at_offer: false, declaration_at_commitment: false, declaration_on_join: false };

// timestamptz <-> datetime-local helpers
const toLocal = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);

function windowState(startLocal: string, endLocal: string): { label: string; tone: string } {
  if (!startLocal || !endLocal) return { label: 'Schedule incomplete - applications stay closed until both dates are set.', tone: 'text-amber-700' };
  const now = Date.now();
  const s = new Date(startLocal).getTime();
  const e = new Date(endLocal).getTime();
  if (e <= s) return { label: 'The closing time must be after the opening time.', tone: 'text-destructive' };
  if (now < s) return { label: 'Scheduled - applications will open automatically at the start time.', tone: 'text-muted-foreground' };
  if (now > e) return { label: 'Closed - the scheduled window has ended.', tone: 'text-muted-foreground' };
  return { label: 'Open now - applications are accepting submissions.', tone: 'text-green-700' };
}

// ═══════════════════════════════════════════════════════════════════════
// ONE PAGE FOR THE WHOLE SETUP (Step 114). Application Setup used to show
// the dates and divisions and the division questions as two tabs, two
// different pages of the same job. It is now one page in the order the
// job is done, each part a numbered section drawn the same way:
//
//   1 The round                        status, semester, open and close
//   2 Divisions and their questions    each division's switch, and under
//                                      it the written question it asks
//   3 One-association declaration      its three switches
//   4 What applicants see              Preview the form, and what the
//                                      homepage and /join show open and
//                                      closed (beside the rest on a wide
//                                      screen, below it on a narrow one)
// ═══════════════════════════════════════════════════════════════════════
function SetupSection({ n, id, title, description, children, aside, flash = false }: {
  n: number; id: string; title: string; description?: React.ReactNode; children: React.ReactNode; aside?: React.ReactNode;
  /** Step 116: just reached from the overview, so it shows which part it is. */
  flash?: boolean;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-4 rounded-lg border bg-background p-4 transition-[border-color,box-shadow] duration-300 motion-reduce:transition-none max-lg:scroll-mt-[calc(var(--ws-mobile-top,0px)+1rem)] sm:p-5 ${flash ? 'border-accent ring-2 ring-accent/30' : 'border-separator'}`} data-setup-section={n}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent font-serif text-sm text-accent-foreground">{n}</span>
          <div className="min-w-0">
            <h3 id={`${id}-title`} tabIndex={-1} className="font-serif text-xl leading-tight text-accent focus:outline-none">{title}</h3>
            {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// AT A GLANCE (Step 116). The four parts were drawn one under the other,
// and the second (five divisions, each with its question open for
// editing) pushed the declaration so far down that people never found
// it. The page now opens on one row with every part, where it stands and
// what can be done there; pressing a part goes to it. Each division's
// question is shown as text with an Edit button, so the editor opens only
// for the question being changed.
// ═══════════════════════════════════════════════════════════════════════
function OverviewTile({ n, title, status, tone = 'text-muted-foreground', detail, action, onGo, target }: {
  n: number; title: string; status: string; tone?: string; detail?: string; action: string; onGo: () => void; target: string;
}) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        data-ro
        onClick={onGo}
        aria-controls={target}
        className="group flex h-full w-full flex-col items-start gap-2 rounded-lg border border-separator bg-background p-4 text-left transition-colors hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        data-setup-jump={target}
      >
        <span className="flex w-full items-center gap-2">
          <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent font-serif text-xs text-accent-foreground">{n}</span>
          <span className="min-w-0 font-serif text-[17px] leading-tight text-accent">{title}</span>
        </span>
        <span className={`flex items-start gap-1.5 text-sm ${tone}`}>
          <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
          <span>{status}</span>
        </span>
        {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
        <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm text-accent underline-offset-4 group-hover:underline">
          {action}<ArrowDown aria-hidden className="h-3.5 w-3.5" />
        </span>
      </button>
    </li>
  );
}

/** Opens the application form as applicants see it (Step 114: inside the page, not in its header). */
export function FormPreviewButton() {
  return (
    <div className="space-y-2" data-form-preview>
      <Button data-ro variant="outline" className="h-11 w-full font-body lg:h-10" onClick={() => window.open('/apply?preview=1', '_blank', 'noopener')}>
        <Eye className="mr-2 h-4 w-4" aria-hidden="true" />Preview the form<ExternalLink className="ml-2 h-3.5 w-3.5 opacity-70" aria-hidden="true" />
      </Button>
      <p className="text-xs text-muted-foreground">
        The application form in a new tab, as applicants see it, with the divisions and the questions set here. While applications are closed it cannot be submitted.
      </p>
    </div>
  );
}

/**
 * `embedded`: drawn inside Application Setup, which carries the page's
 * heading. `questions`: the division questions, shown under each division
 * (Step 114), for a reader who may open them.
 */
const ApplicationSettings = ({ embedded = false, questions = null }: { embedded?: boolean; questions?: DivisionQuestions | null } = {}) => {
  const { session } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ semester_label: '', start_local: '', end_local: '' });
  const [previewOpen, setPreviewOpen] = useState(true);

  // ═══════════════════════════════════════════════════════════════════
  // THE DIVISIONS THAT HAVE FILLED THEIR PLACES.
  // -------------------------------------------------------------------
  // Saved the moment a switch is moved, rather than waiting for the Save
  // button beside the dates. The dates are a plan, drafted and then
  // committed; closing a division is a fact that has already happened,
  // and a switch that has visibly moved but not taken effect is the kind
  // of control somebody walks away from believing they have used it.
  //
  // The one exception is closing the LAST division, which ends the round
  // for everybody and changes what the whole public site says. That is
  // confirmed first.
  // ═══════════════════════════════════════════════════════════════════
  const [closed, setClosed] = useState<OrgDivision[]>([]);
  const [savingDivision, setSavingDivision] = useState<OrgDivision | null>(null);
  const [confirmLast, setConfirmLast] = useState<OrgDivision | null>(null);
  const { canManage } = useAccess();
  const managesPage = canManage('applications-website');
  const [decl, setDecl] = useState<DeclarationSwitches>(SWITCHES_OFF);
  const [savingSwitch, setSavingSwitch] = useState<keyof DeclarationSwitches | null>(null);
  const [confirmSwitch, setConfirmSwitch] = useState<{ key: keyof DeclarationSwitches; on: boolean } | null>(null);
  // Step 116: the part just reached from the overview, and the one
  // division question open for editing (with its text before the edit).
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef<number | undefined>(undefined);
  const [editingQ, setEditingQ] = useState<OrgDivision | null>(null);
  const questionBefore = useRef('');
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  /** Goes to one part of the page and marks it for a moment. */
  const goTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    document.getElementById(`${id}-title`)?.focus({ preventScroll: true });
    setFlash(id);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 1600);
  };

  useEffect(() => {
    if (!session?.access_token) return;
    (async () => {
      try {
        const { data } = await callFunction('admin-settings', { body: { action: 'get' }, headers: { Authorization: `Bearer ${session.access_token}` },
        });
        const s = data?.data;
        if (s) {
          setForm({ semester_label: s.semester_label || '', start_local: toLocal(s.start_date), end_local: toLocal(s.end_date) });
          setClosed(closedApplyDivisions(s.closed_divisions));
          setDecl({
            declaration_at_offer: s.declaration_at_offer === true,
            declaration_at_commitment: s.declaration_at_commitment === true,
            declaration_on_join: s.declaration_on_join === true,
          });
        }
      } catch (e) {
        toast({ title: 'Failed to load', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
      } finally { setLoading(false); }
    })();
  }, [session?.access_token, toast]);

  const save = async () => {
    if (!form.start_local || !form.end_local) {
      toast({ title: 'Both dates are required', description: 'Applications open and close strictly by schedule.', variant: 'destructive' });
      return;
    }
    if (new Date(form.end_local).getTime() <= new Date(form.start_local).getTime()) {
      toast({ title: 'Invalid window', description: 'The closing time must be after the opening time.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      // Keep the legacy boolean consistent with the schedule for any reader
      // that still checks it; the schedule is the source of truth.
      const now = Date.now();
      const open = now >= new Date(form.start_local).getTime() && now <= new Date(form.end_local).getTime();
      const { data, error } = await callFunction('admin-settings', {
        body: { action: 'update', settings: { semester_label: form.semester_label, start_date: toIso(form.start_local), end_date: toIso(form.end_local), auto_open: true, applications_open: open } }, session });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: 'Schedule saved' });
    } catch (e) {
      toast({ title: 'Could not save', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { setSaving(false); }
  };

  /** Write the whole list, which is what the column holds. */
  const persistClosed = async (next: OrgDivision[], division: OrgDivision, nowClosed: boolean) => {
    const previous = closed;
    setSavingDivision(division);
    setClosed(next);
    try {
      const { data, error } = await callFunction('admin-settings', {
        body: { action: 'update', settings: { closed_divisions: next } }, session,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({
        title: nowClosed
          ? `${applyDivisionLabel(division)} is no longer taking applications`
          : `${applyDivisionLabel(division)} is taking applications again`,
        description: nowClosed
          ? 'It has been removed from the application form, and the Join page says its places are filled.'
          : 'It is back on the application form.',
      });
    } catch (e) {
      // The switch goes back where it was: a control that stays moved
      // after a failed write is a control that is lying.
      setClosed(previous);
      toast({ title: 'Could not change the division', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { setSavingDivision(null); }
  };

  const toggleDivision = (division: OrgDivision, open: boolean) => {
    const next = open ? closed.filter((d) => d !== division) : [...closed, division];
    // Closing the last one ends the round for everybody: confirm first.
    if (!open && next.length >= APPLY_DIVISIONS.length) { setConfirmLast(division); return; }
    persistClosed(closedApplyDivisions(next), division, !open);
  };

  /** Save one of the declaration's switches, and put it back if the write fails. */
  const persistSwitch = async (key: keyof DeclarationSwitches, on: boolean) => {
    const previous = decl;
    setSavingSwitch(key);
    setDecl({ ...decl, [key]: on });
    try {
      const { data, error } = await callFunction('admin-settings', { body: { action: 'update', settings: { [key]: on } }, session });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const row = DECLARATION_ROWS.find((r) => r.key === key)!;
      toast({ title: `${row.title}: ${on ? 'on' : 'off'}`, description: on ? row.on : row.off });
    } catch (e) {
      setDecl(previous);
      toast({ title: 'Could not change the switch', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { setSavingSwitch(null); }
  };
  const toggleSwitch = (key: keyof DeclarationSwitches, on: boolean) => {
    const row = DECLARATION_ROWS.find((r) => r.key === key)!;
    if (row.confirmOn) { setConfirmSwitch({ key, on }); return; }
    persistSwitch(key, on);
  };

  if (loading) {
    return <div>{!embedded && <WorkspacePageHeader title="Application Page" description="Control the public application area of the website." />}<WorkspaceLoader /></div>;
  }

  const state = windowState(form.start_local, form.end_local);
  const now = Date.now();
  const s = form.start_local ? new Date(form.start_local).getTime() : NaN;
  const e = form.end_local ? new Date(form.end_local).getTime() : NaN;
  const isOpenNow = !Number.isNaN(s) && !Number.isNaN(e) && e > s && now >= s && now <= e;

  const coreQuestion = (d: OrgDivision) => !!questions && (questions.divisions as string[]).includes(d);

  // The overview's words: where each part stands.
  const roundStatus = !form.start_local || !form.end_local ? 'Dates not set'
    : e <= s ? 'The dates need fixing'
      : isOpenNow ? 'Open now'
        : now < s ? 'Scheduled' : 'Closed';
  const roundDetail = !form.start_local || !form.end_local || e <= s ? (form.semester_label || undefined)
    : isOpenNow ? `${form.semester_label ? `${form.semester_label}, closes` : 'Closes'} ${formatStamp(new Date(e))}`
      : now < s ? `${form.semester_label ? `${form.semester_label}, opens` : 'Opens'} ${formatStamp(new Date(s))}`
        : `${form.semester_label ? `${form.semester_label}, closed` : 'Closed'} ${formatStamp(new Date(e))}`;
  const openCount = APPLY_DIVISIONS.length - closed.filter((d) => (APPLY_DIVISIONS as string[]).includes(d)).length;
  const questionsSet = questions ? questions.divisions.filter((d) => (questions.questions[d] ?? '').trim()).length : 0;
  const declOn = DECLARATION_ROWS.filter((r) => decl[r.key]);

  return (
    <div data-application-setup>
      {!embedded && (
        <WorkspacePageHeader
          title="Application Page"
          description="The recruitment window that opens and closes applications."
        />
      )}

      <nav aria-label="Application Setup at a glance" className="mb-6 font-body" data-setup-overview>
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <OverviewTile
            n={1} title="The round" target="setup-round" onGo={() => goTo('setup-round')}
            status={roundStatus} tone={isOpenNow ? 'text-green-700' : !form.start_local || !form.end_local || e <= s ? 'text-amber-700' : 'text-muted-foreground'}
            detail={roundDetail}
            action="Set the dates"
          />
          <OverviewTile
            n={2} title={questions ? 'Divisions and questions' : 'Divisions'} target="setup-divisions" onGo={() => goTo('setup-divisions')}
            status={openCount === 0 ? 'No division is taking applications' : `${openCount} of ${APPLY_DIVISIONS.length} divisions taking applications`}
            tone={openCount === 0 ? 'text-amber-700' : 'text-green-700'}
            detail={questions ? `${questionsSet} of ${questions.divisions.length} written questions set${questions.questionsLocked ? ', locked while open' : ''}` : undefined}
            action={questions ? 'Open or close, edit questions' : 'Open or close divisions'}
          />
          <OverviewTile
            n={3} title="One-association declaration" target="setup-declaration" onGo={() => goTo('setup-declaration')}
            status={declOn.length === 0 ? 'Off: nobody is asked to sign it' : `On: ${declOn.map((r) => r.title.charAt(0).toLowerCase() + r.title.slice(1)).join('; ')}`}
            tone={declOn.length ? 'text-green-700' : 'text-muted-foreground'}
            detail={`${declOn.length} of ${DECLARATION_ROWS.length} switches on`}
            action="Choose when it is signed"
          />
          <OverviewTile
            n={4} title="What applicants see" target="setup-preview" onGo={() => goTo('setup-preview')}
            status={isOpenNow ? 'Visitors see the open state' : 'Visitors see the closed state'}
            detail="The form, the homepage and the Join page"
            action="Preview the form and the website"
          />
        </ol>
      </nav>

      <div className="grid grid-cols-1 items-start gap-6 font-body xl:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)]">
      <div className="min-w-0 space-y-6">
        {/* 1. THE ROUND ═════════════════════════════════════════════ */}
        <SetupSection n={1} id="setup-round" flash={flash === 'setup-round'} title="The round" description="When applications open and close. The website opens and closes them at these times by itself.">
          <div className={`mb-4 flex items-start gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm ${state.tone}`} data-round-status>
            <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-current" />
            <span>{state.label}</span>
          </div>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="setup-semester">Semester label</Label>
              <Input id="setup-semester" className="h-11 lg:h-10" value={form.semester_label} onChange={(e) => setForm({ ...form, semester_label: e.target.value })} placeholder="e.g. Fall 2026" />
              <p className="text-xs text-muted-foreground">Shown on the Join page and the application form.</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="setup-open">Applications open at *</Label>
                <Input id="setup-open" type="datetime-local" className="h-11 lg:h-10" value={form.start_local} onChange={(e) => setForm({ ...form, start_local: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="setup-close">Applications close at *</Label>
                <Input id="setup-close" type="datetime-local" className="h-11 lg:h-10" value={form.end_local} onChange={(e) => setForm({ ...form, end_local: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end">
              <Button className="h-11 lg:h-10" onClick={save} disabled={saving}>
                {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving</> : <><Save className="h-4 w-4 mr-2" />Save schedule</>}
              </Button>
            </div>
          </div>
        </SetupSection>

        {/* 2. DIVISIONS AND THEIR QUESTIONS ══════════════════════════
            The dates decide when the round runs; these decide who takes
            part in it, and what each division asks. A division that has
            filled its places three days into a fortnight has nothing left
            to offer, and every application it receives afterwards is a
            candidate who will be turned away. */}
        <SetupSection
          n={2}
          id="setup-divisions"
          flash={flash === 'setup-divisions'}
          title={questions ? 'Divisions and their questions' : 'Divisions taking applications'}
          description={<>
            Switch a division off once its places are filled: it leaves the application form at once, and the Join page congratulates the students who got in. It can be switched back on at any time.
            {questions && ' Each research division asks one written question, answered with a PDF.'}
          </>}
        >
          {questions && (
            <p className="mb-3 flex items-start gap-2 rounded-md border border-separator bg-muted/40 px-3 py-2 text-sm text-muted-foreground" data-questions-lock>
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                The questions are locked while applications are open, so every applicant answers the same one.
                {questions.questionsLocked
                  ? <span className="text-foreground"> Applications are open now, so they cannot be edited.</span>
                  : questions.canEditQuestions && !questions.isFullAccess ? ' You edit your own division\'s question; the others are shown for reference.' : ''}
              </span>
            </p>
          )}
          <ul className="divide-y divide-separator border border-separator">
            {APPLY_DIVISIONS.map((d) => {
              const isClosed = closed.includes(d);
              const busy = savingDivision === d;
              const q = questions?.questions[d] ?? '';
              return (
                <li key={d} className="px-4 py-3" data-setup-division={d}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-foreground">{applyDivisionLabel(d)}</div>
                      <div className={`text-xs ${isClosed ? 'text-amber-700' : 'text-green-700'}`}>
                        {isClosed ? 'Places filled, not on the form' : 'Taking applications'}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                      {isClosed
                        ? <Lock className="h-4 w-4 text-amber-700" aria-hidden />
                        : <Unlock className="h-4 w-4 text-muted-foreground" aria-hidden />}
                      <Switch
                        checked={!isClosed}
                        disabled={busy}
                        onCheckedChange={(v) => toggleDivision(d, v === true)}
                        aria-label={`${applyDivisionLabel(d)} is taking applications`}
                      />
                    </div>
                  </div>
                  {coreQuestion(d) && questions && (
                    questions.editable(d) && editingQ === d ? (
                      <div className="mt-3 space-y-2" data-question-edit>
                        <Label htmlFor={`setup-q-${d}`} className="text-xs uppercase tracking-wider text-muted-foreground">Written question</Label>
                        <Textarea id={`setup-q-${d}`} rows={3} autoFocus value={q} onChange={(e) => questions.setQuestion(d, e.target.value)} placeholder="The question applicants to this division answer" />
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button size="sm" variant="ghost" className="h-11 lg:h-9" disabled={questions.savingQ === d}
                            onClick={() => { questions.setQuestion(d, questionBefore.current); setEditingQ(null); }}>
                            Cancel
                          </Button>
                          <Button size="sm" className="h-11 lg:h-9" disabled={questions.savingQ === d}
                            onClick={() => { void questions.saveQuestion(d).then((ok) => { if (ok) setEditingQ(null); }); }}>
                            {questions.savingQ === d ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Save question
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-start gap-3 border-l-2 border-separator pl-3" data-question-read>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] uppercase tracking-wider text-muted-foreground">Written question</div>
                          <p className={`mt-0.5 whitespace-pre-wrap text-sm ${q ? 'text-foreground/85' : 'text-amber-700'}`}>{questions.loading ? 'Reading the question' : (q || 'No question set yet.')}</p>
                        </div>
                        {questions.editable(d) && (
                          <Button size="sm" variant="outline" className="h-11 shrink-0 lg:h-9" disabled={!!editingQ && editingQ !== d}
                            onClick={() => { questionBefore.current = q; setEditingQ(d); }}
                            aria-label={`Edit the ${applyDivisionLabel(d)} question`} data-question-edit-open>
                            <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />Edit
                          </Button>
                        )}
                      </div>
                    )
                  )}
                  {questions && !coreQuestion(d) && (
                    <p className="mt-2 text-xs text-muted-foreground">No written question: applicants to this division attach their CV only.</p>
                  )}
                </li>
              );
            })}
          </ul>

          {/* What the public will read, built by the same function /join
              calls, so this is the sentence and not a description of it. */}
          {closed.length > 0 && (
            <div className="mt-4 border border-separator bg-muted/30 p-3">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">On the Join page, under the Apply block</div>
              <p className="text-sm text-foreground">
                {formatFilledDivisionsSentence(closed.map(applyDivisionLabel), closed.length >= APPLY_DIVISIONS.length)}
              </p>
            </div>
          )}

          {closed.length >= APPLY_DIVISIONS.length && (
            <p className="mt-3 text-sm text-amber-700">
              Every division is closed, so the whole site shows the round as finished: the homepage drops its
              applications button and the Join page shows its closed state, exactly as it does after the closing date.
            </p>
          )}

          <p className="mt-3 text-xs text-muted-foreground">
            Closing a division here does not affect the candidates already in the process, and the Heads can still
            move an applicant into a closed division from <span className="text-foreground">Candidates Screening</span>:
            this controls the public form, not the association's own assessment.
          </p>
        </SetupSection>

        {/* 3. THE ONE-ASSOCIATION DECLARATION (Step 97) ═════════════ */}
        <SetupSection
          n={3}
          id="setup-declaration"
          flash={flash === 'setup-declaration'}
          title="One-association declaration"
          description={<>
            Members do not belong, at the same time, to another Bocconi student association that the University lists
            under Management, Finance or Economics and Social Sciences, as{' '}
            <a href={BOCCONI_ASSOCIATIONS_URL} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">its list of student associations</a>{' '}
            stands at the time. Where it is switched on, people sign it in the Workspace with their typed name, as a
            separate signature, and receive a short email confirming it. Each switch takes effect at once.
          </>}
        >
          <div className="border border-separator divide-y divide-separator">
            {DECLARATION_ROWS.map((r) => {
              const on = decl[r.key];
              const busy = savingSwitch === r.key;
              return (
                <div key={r.key} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-foreground">{r.title}</div>
                    <div className={`text-xs ${on ? 'text-green-700' : 'text-muted-foreground'}`}>{on ? r.on : r.off}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                    <Switch
                      checked={on}
                      disabled={busy || !managesPage}
                      onCheckedChange={(v) => toggleSwitch(r.key, v === true)}
                      aria-label={r.title}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* What the Join page prints, from the same function it calls. */}
          {decl.declaration_on_join && (
            <div className="mt-4 border border-separator bg-muted/30 p-3">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">On the Join page: {JOIN_DECLARATION.heading}</div>
              {joinDeclarationParagraphs(decl.declaration_at_offer, decl.declaration_at_commitment).map((p) => (
                <p key={p} className="text-sm text-foreground mt-1">{p}</p>
              ))}
            </div>
          )}

          <details className="mt-4 border border-separator">
            <summary className="cursor-pointer select-none px-3 py-2 text-sm text-accent">Read the declaration ({ONE_ASSOCIATION.version})</summary>
            <DeclarationBody text={ONE_ASSOCIATION} className="px-3 pb-3 text-sm text-foreground space-y-2" />
          </details>
          <p className="mt-3 text-xs text-muted-foreground">
            Who has signed is listed in <span className="text-foreground">Settings, Declarations</span>, and new joiners in
            <span className="text-foreground"> Offers</span> (Signed or Missing).
          </p>
        </SetupSection>
      </div>

      {/* 4. WHAT APPLICANTS SEE ════════════════════════════════════════
          Beside the rest on a wide screen, where it stays in view while the
          sections on the left are worked through. */}
      <div className="min-w-0 xl:sticky xl:top-0">
        <SetupSection n={4} id="setup-preview" flash={flash === 'setup-preview'} title="What applicants see" description="The form they fill in, and what the website shows them while the round is open or closed.">
          <FormPreviewButton />

          <div className="mt-5 border-t border-separator pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="font-serif text-lg text-accent">On the website</h4>
                <p className="text-xs text-muted-foreground">
                  {isOpenNow ? 'The open state is live to visitors right now.' : 'Visitors currently see the closed state.'}
                </p>
              </div>
              {/* `data-ro`: these two only choose WHICH PREVIEW IS SHOWN below.
                  They write nothing, so a reader keeps them. */}
              <div className="inline-flex shrink-0 overflow-hidden rounded-md border border-separator text-sm">
                <button data-ro type="button" onClick={() => setPreviewOpen(true)} aria-pressed={previewOpen} className={`px-3 h-11 lg:h-auto lg:py-1.5 ${previewOpen ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'}`}>Open</button>
                <button data-ro type="button" onClick={() => setPreviewOpen(false)} aria-pressed={!previewOpen} className={`px-3 h-11 lg:h-auto lg:py-1.5 ${!previewOpen ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'}`}>Closed</button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-1">
              {/* Homepage hero mock */}
              <div className="border border-separator rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">Homepage hero</div>
                <div className="p-6 text-center" style={{ backgroundColor: '#0b0720' }}>
                  <img src={logoWhite} alt="" className="h-9 mx-auto opacity-95" />
                  {/* THE SAME COMPONENT THE HOMEPAGE RENDERS, at the mock's size.
                      See components/shared/ApplicationsOpenLabel.tsx. */}
                  {previewOpen ? (
                    <span className="inline-block mt-5 px-6 py-2 bg-background text-foreground font-serif text-sm">
                      <ApplicationsOpenLabel />
                    </span>
                  ) : (
                    <div className="mt-5 h-[36px]" aria-hidden />
                  )}
                </div>
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  {previewOpen
                    ? <>An <span className="text-foreground font-medium"><ApplicationsOpenLabel /></span> button appears under the logo, linking to the Join page.</>
                    : <>No button; the hero shows the logo only.</>}
                </p>
              </div>

              {/* Join page mock: the accent rectangle of the first white
                  section of /join, with the sentence the page will print
                  (src/components/join/ApplicationCta.tsx). */}
              <div className="border border-separator rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">Join page (/join), first white section</div>
                <div className="p-4 bg-background">
                  <div className="bg-accent text-background p-4">
                    <div className="font-serif text-lg leading-tight">
                      {previewOpen ? JOIN_STATUS_COPY.openHeading : JOIN_STATUS_COPY.closedHeading}
                    </div>
                    <div className="font-body text-background/85 text-xs mt-2">
                      {previewOpen
                        ? formatDeadlineSentence(
                            form.semester_label || 'the coming semester',
                            form.end_local ? new Date(form.end_local) : null,
                          )
                        : JOIN_STATUS_COPY.closedBodyTop}
                    </div>
                    <span className="inline-block mt-3 border border-background bg-background px-4 py-2 font-serif text-xs text-accent">
                      {previewOpen ? JOIN_STATUS_COPY.applyLabel : JOIN_STATUS_COPY.archiveLabel}
                    </span>
                  </div>
                </div>
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  {previewOpen
                    ? <>The rectangle sits directly under the dark introduction and its button leads to the <span className="text-foreground font-medium">/apply</span> form. The deadline sentence is built from the closing time.</>
                    : <>The same rectangle explains that admissions open each semester, and its button sends the reader to the research archive instead.</>}
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs text-muted-foreground">
              These states switch by themselves at the opening and closing times, and the same rectangle also closes /join, so both states appear twice there. The dark introduction at the top of /join does not change with the round.
            </p>
          </div>
        </SetupSection>
      </div>
      </div>

      {/* The declaration's two switches that change what people must sign. */}
      <AlertDialog open={!!confirmSwitch} onOpenChange={(o) => { if (!o) setConfirmSwitch(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmSwitch ? `${DECLARATION_ROWS.find((r) => r.key === confirmSwitch.key)!.title}: switch ${confirmSwitch.on ? 'on' : 'off'}?` : ''}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmSwitch ? (confirmSwitch.on
                ? DECLARATION_ROWS.find((r) => r.key === confirmSwitch.key)!.confirmOn
                : DECLARATION_ROWS.find((r) => r.key === confirmSwitch.key)!.confirmOff) : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const c = confirmSwitch; setConfirmSwitch(null); if (c) persistSwitch(c.key, c.on); }}>
              {confirmSwitch?.on ? 'Switch on' : 'Switch off'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Closing the LAST division ends the round for everybody. */}
      <AlertDialog open={!!confirmLast} onOpenChange={(o) => { if (!o) setConfirmLast(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close the last division still open?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmLast ? applyDivisionLabel(confirmLast) : 'This division'} is the only one still taking
              applications. Closing it ends the round for everybody: the application form stops accepting
              submissions, the homepage drops its applications button, and the Join page shows the same closed
              state it shows after the closing date. You can switch any division back on at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No, keep it open</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                const d = confirmLast;
                setConfirmLast(null);
                if (d) persistClosed(closedApplyDivisions([...closed, d]), d, true);
              }}
            >
              Yes, close the round
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ApplicationSettings;
