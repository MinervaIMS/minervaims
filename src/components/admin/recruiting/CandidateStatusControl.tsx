import { useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { useToast } from '@/hooks/use-toast';
import { type OrgDivision } from '@/lib/roles';
import {
  updateApplicationStatus, allowedNextStatuses, isLockedStatus,
  STATUS_LABELS, statusBadgeClass, evaluationDivision,
  type ApplicationRow, type ApplicationStatus, applyDivisionLabel
} from '@/lib/applications-api';
import { listSlots, isFutureSlot } from '@/lib/interviews-api';

// =====================================================================
// MOVING A CANDIDACY, IN ONE PLACE.
// ---------------------------------------------------------------------
// This was written inside Candidates Screening, which was the only page
// that could move a candidate. The Interview Calendar can now open the
// candidate who booked a slot, and the thing an examiner wants to do
// immediately after an interview is exactly this: record the outcome.
//
// SO IT IS ONE COMPONENT AND NOT TWO COPIES. The rule that a candidacy
// only moves forward, the confirmation before anything that emails the
// applicant, and above all the check that an invitation is never sent to
// a division with no slot a candidate could book, are not rules that
// survive being written twice. A second copy is a second place to forget
// them, and the one that would be forgotten is the one that stops an
// applicant being told to book a time in an empty calendar.
// =====================================================================

// Statuses whose selection sends an automatic email to the candidate: these
// require an explicit confirmation before they are applied.
const EMAIL_ON_STATUS: Record<string, string> = {
  interview_invitation_sent: 'The candidate will be invited to interview, will gain access to their Interview page, and will receive an interview-invitation email.',
  rejected: 'The candidate will be moved to “Rejected” and will receive a rejection email (before- or after-interview, chosen automatically).',
  offer_accepted: 'The candidate will receive a welcome email and be prompted to complete their member profile.',
};

interface Props {
  session: Session | null;
  /** The candidacy being looked at. */
  app: ApplicationRow;
  /** May this reader move candidacies at all (role, and not an archived semester)? */
  canChangeStatus: boolean;
  /**
   * Is THIS candidacy one the reader may ADVANCE? Progression belongs to
   * the assessing division; moving a candidate to another division does
   * not, and is offered separately by the page.
   */
  canProgress: boolean;
  /** Applied after a successful change, so the host can patch its own rows. */
  onChanged: (change: { id: string; status: ApplicationStatus; division?: OrgDivision | null }) => void;
  /** Screening carries the help dots; other pages have their own help. */
  showHelp?: boolean;
  /** Step 122: the application is locked (its fee collection has closed), so nothing about it can change. */
  locked?: boolean;
}

export function CandidateStatusControl({
  session, app, canChangeStatus, canProgress, onChanged, showHelp = true, locked = false,
}: Props) {
  const { toast } = useToast();
  const [pendingStatus, setPendingStatus] = useState<ApplicationStatus | null>(null);
  const [confirming, setConfirming] = useState(false);

  const changeStatus = async (status: ApplicationStatus, division?: OrgDivision | null) => {
    try {
      await updateApplicationStatus(session, app.id, status, division);
      onChanged({ id: app.id, status, division });
      toast({ title: 'Status updated' });
    } catch (e) { toast({ title: 'Could not update', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
  };

  // Status changes that send an email need explicit confirmation first.
  // =====================================================================
  // THE CURRENT STATUS IS SHOWN ONCE, AND IN THE CONTROL WHEN THERE IS ONE.
  // ---------------------------------------------------------------------
  // It used to sit as a badge beside the card's heading while the control
  // underneath read "Advance to…", so the card carried the status in one
  // place and a placeholder in another, and the control - the thing a
  // reviewer looks at - was the half that did not say where the candidate
  // had got to.
  //
  // The pill is now the closed state of the dropdown, which is how the
  // Evaluated for control beside it already reads. The heading badge is
  // kept for the four cases where there IS no dropdown (a reader who
  // cannot change it, another division's candidate, a withdrawal, an
  // offer outcome), because the status still has to be visible there and
  // the paragraph in its place cannot carry it.
  // =====================================================================
  const statusPill = (
    <span className={`inline-block px-2 py-0.5 text-xs border ${statusBadgeClass(app.status)}`}>
      {STATUS_LABELS[app.status]}
    </span>
  );
  const hasDropdown = canChangeStatus && canProgress
    && app.status !== 'withdrawn' && !isLockedStatus(app.status);

  const requestStatusChange = (status: ApplicationStatus) => {
    if (EMAIL_ON_STATUS[status]) setPendingStatus(status);
    else changeStatus(status);
  };

  // Confirm the pending change. For "Invited to interview" this enforces that
  // the inviting division has at least one slot the candidate could book.
  const confirmPendingStatus = async () => {
    if (!pendingStatus) return;
    if (pendingStatus === 'interview_invitation_sent') {
      // The invitation goes out for the division that is evaluating the
      // candidate: the "Evaluated for" column is the one place that is set.
      const division = evaluationDivision(app);
      if (!division) { toast({ title: 'Choose an interview division first', variant: 'destructive' }); return; }
      setConfirming(true);
      try {
        const res = await listSlots(session, division);
        // ═════════════════════════════════════════════════════════════
        // A SLOT THAT HAS ALREADY HAPPENED IS NOT AN OPEN SLOT.
        // -------------------------------------------------------------
        // Counting `is_active && !is_booked` alone lets a division whose
        // only remaining slots were this morning pass the check: the
        // invitation goes out, the email tells the candidate to book a
        // time, and the Interview Calendar they open is empty. The stage
        // cannot be undone afterwards except through the division
        // transfer. The rule here is the same one the candidate's own
        // booking list uses and the same one the server enforces before
        // it sends anything: active, unbooked, and still to come.
        const open = res.slots.filter((s) => s.is_active && !s.is_booked && isFutureSlot(s)).length;
        if (open === 0) {
          const stale = res.slots.filter((s) => s.is_active && !s.is_booked).length;
          toast({
            title: 'No interview slot this candidate could book',
            description: stale > 0
              ? `Every open slot for ${applyDivisionLabel(division)} is already in the past. Add a future slot in Recruiting, Technical Interviews before inviting this candidate.`
              : `Open at least one slot for ${applyDivisionLabel(division)} in Recruiting, Technical Interviews before inviting this candidate.`,
            variant: 'destructive',
          });
          return;
        }
      } catch (e) {
        toast({ title: 'Could not verify interview slots', description: e instanceof Error ? e.message : 'Please try again.', variant: 'destructive' });
        return;
      } finally { setConfirming(false); }
      changeStatus(pendingStatus, division);
    } else {
      changeStatus(pendingStatus);
    }
    setPendingStatus(null);
  };

  return (
    <>
      {/* =================================================================
          THE CONTROL, AND NOTHING ELSE.
          -----------------------------------------------------------------
          Four paragraphs used to stand under this dropdown, explaining the
          forward-only rule, which statuses send an email, where offer
          outcomes live, and what "Accepted" does not mean. Every word was
          true and every word was in the way: they were read once, by each
          reviewer, and then scrolled past a hundred times in a round.
          They are now in the help topic behind the (?), which is where the
          workspace puts standing explanations everywhere else, and which a
          reviewer can open on the day they need it.
          WHAT STAYS VISIBLE is anything that is true of THIS candidate and
          not of candidates in general: a warning that only applies to the
          one in front of you is news, not documentation.
          ================================================================= */}
      <ControlCard
        label="Candidate status"
        help={showHelp ? <HelpDot page="applications-screening" topic="status" /> : null}
        badge={hasDropdown ? undefined : statusPill}
      >
        {locked ? (
          <p className="text-xs text-muted-foreground border border-separator bg-muted/40 p-2">
            Locked: this application is kept as it is, so its status cannot change.
          </p>
        ) : !canChangeStatus ? (
          <p className="text-xs text-muted-foreground border border-separator bg-muted/40 p-2">
            You can review this candidate and add notes below, but changing the status is reserved for the President, Vice President and the Heads. Your notes are visible to them.
          </p>
        ) : !canProgress ? (
          <p className="text-xs text-muted-foreground border border-separator bg-muted/40 p-2">
            This candidate is being assessed by <strong>{applyDivisionLabel(evaluationDivision(app))}</strong>.
            You can read their whole application, add a note their division will see, and move them to
            another division if they belong in one. Inviting, rejecting and advancing them is theirs to do,
            or the President's.
          </p>
        ) : app.status === 'withdrawn' ? (
          /* ASKED BEFORE THE LOCKED BRANCH BELOW. A withdrawal is locked
             too, but it is not an offer outcome, and the message written
             for offer outcomes would tell a reviewer something untrue
             about how this candidacy ended. */
          <p className="text-xs text-muted-foreground border border-separator bg-muted/40 p-2">
            This candidate withdrew their own application
            {app.withdrawn_at ? ` on ${new Date(app.withdrawn_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.
            Their application stays here in full, and everything on it can still be read, but the candidacy
            itself is closed: it cannot be advanced, invited, offered or moved to another division.
          </p>
        ) : isLockedStatus(app.status) ? (
          <p className="text-xs text-muted-foreground border border-separator bg-muted/40 p-2">
            This is an offer outcome, managed automatically by the offer process (New Joiners) and the applicant’s response. It cannot be changed here.
          </p>
        ) : (
          <>
            <Select
              key={app.status}
              value={app.status}
              onValueChange={(v) => requestStatusChange(v as ApplicationStatus)}
            >
              {/* `SelectValue` is given children, so it prints the pill
                  rather than looking the value up among the items: the
                  current status is deliberately NOT one of them, since
                  only later stages can be chosen. */}
              <SelectTrigger aria-label="Candidate status" className="font-body"><SelectValue>{statusPill}</SelectValue></SelectTrigger>
              <SelectContent>
                {allowedNextStatuses(app.status).map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}{o.effect === 'action' ? '  ·  sends an email / action' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
        {/* Step 97: the phone call moves itself, from its own page. */}
        {(app.status === 'call_invitation_sent' || app.status === 'call_confirmed' || app.status === 'call_on_hold') && (
          <p className="text-xs text-muted-foreground">
            This candidate is at the phone call with the President or the Vice President. Its outcome (Pass, Hold or Decline) is recorded in <strong>Recruiting, Phone Interviews</strong>, and the caller&rsquo;s notes appear below.
          </p>
        )}
        {/* TRUE OF THIS CANDIDATE, so it stays on the page. */}
        {app.status === 'accepted' && (
          <p className="text-xs text-amber-700">
            “Accepted” is <strong>not</strong> yet visible to the candidate. They still see their outcome as pending until the president sends the final offers to <strong>New Joiners</strong>.
          </p>
        )}
      </ControlCard>

      {/* Confirmation before an email-triggering status change. */}
      <AlertDialog open={!!pendingStatus} onOpenChange={(o) => { if (!o) setPendingStatus(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send this update to the candidate?</AlertDialogTitle>
            <AlertDialogDescription>
              By changing this status to “{pendingStatus ? STATUS_LABELS[pendingStatus] : ''}”, the candidate moves to the next step and <strong>receives an automatic email</strong>.
              {pendingStatus && EMAIL_ON_STATUS[pendingStatus] ? ` ${EMAIL_ON_STATUS[pendingStatus]}` : ''}
              {' '}Please check the details are correct; this cannot be undone. Are you sure you want to proceed?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {pendingStatus === 'interview_invitation_sent' && (
            <div className="font-body">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Interview division</div>
              <div className="border border-separator bg-muted/30 px-3 py-2 text-sm text-foreground">
                {applyDivisionLabel(evaluationDivision(app))}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                The division this candidate is being evaluated for, and the only one they will be able to book
                an interview with. To invite them for a different division, change <strong>Evaluated for</strong> first.
              </p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>No, cancel</AlertDialogCancel>
            <AlertDialogAction disabled={confirming} onClick={(e) => { e.preventDefault(); confirmPendingStatus(); }}>
              {confirming ? 'Checking…' : 'Yes, proceed'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * The shape every control in this window shares.
 *
 * A label, the (?) that holds its explanation, the current value on the
 * right, and the control underneath. Status, Priority and Evaluated for
 * were three different shapes doing the same job, each with its own
 * paragraph of prose; one shape makes the window scannable and puts the
 * words where the workspace already keeps them.
 */
export function ControlCard({ label, help, badge, children }: {
  label: string;
  help?: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-separator p-3 space-y-2">
      {/* The label keeps its line and the badge gives way: a heading that
          wraps to two lines to make room for a status pill reads as two
          headings, and these cards now sit two to a row. */}
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
          {label}{help}
        </div>
        {badge && <div className="min-w-0 text-right">{badge}</div>}
      </div>
      {children}
    </div>
  );
}

export default CandidateStatusControl;
