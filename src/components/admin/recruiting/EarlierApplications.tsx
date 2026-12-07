import { History, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  STATUS_LABELS, applyDivisionLabel, evaluationDivision,
  type ApplicationRow, type EarlierApplication,
} from '@/lib/applications-api';
import { lockDate, roundOf, type ApplicationLock } from '@/lib/application-rounds';
import { ControlCard } from '@/components/admin/recruiting/CandidateStatusControl';

// =====================================================================
// AN APPLICANT'S OTHER APPLICATIONS, AND THE LOCK (Step 122).
// ---------------------------------------------------------------------
// The server links one person's applications across rounds (the same
// email, Bocconi ID or account, never a name alone) and says which are
// locked. Candidates Screening marks a candidate who applied before, and
// the candidate's window lists every other application still kept, each
// opened read-only in the same window. An application deleted under the
// Privacy Policy's retention periods is not there to list.
// =====================================================================

type Linkable = Pick<ApplicationRow, 'id' | 'created_at' | 'status' | 'first_choice' | 'evaluation_division' | 'interview_division' | 'earlier_ids' | 'later_ids'>;

/** The other applications of this applicant, from the server's list when the window has it, else from the register. */
function otherApplications(app: Linkable, apps: readonly Linkable[], history?: EarlierApplication[] | null): EarlierApplication[] {
  if (history) return history;
  const byId = new Map(apps.map((a) => [a.id, a]));
  const pick = (id: string, when: 'earlier' | 'later'): EarlierApplication | null => {
    const r = byId.get(id) as (Linkable & Partial<ApplicationRow>) | undefined;
    return r ? {
      id: r.id, when, created_at: r.created_at, round: roundOf(r.created_at).label, semester_label: r.semester_label ?? null,
      status: r.status, first_choice: r.first_choice, second_choice: r.second_choice ?? null,
      evaluation_division: r.evaluation_division ?? null, interview_division: r.interview_division ?? null,
    } : null;
  };
  return [
    ...(app.earlier_ids ?? []).map((id) => pick(id, 'earlier')),
    ...(app.later_ids ?? []).map((id) => pick(id, 'later')),
  ].filter((x): x is EarlierApplication => !!x);
}

/** The short mark beside a name in the register. */
export function AppliedBeforeMark({ app, apps }: { app: Linkable; apps: readonly Linkable[] }) {
  const before = otherApplications(app, apps).filter((o) => o.when === 'earlier');
  if (!before.length) return null;
  const said = before.map((o) => `${o.round}: ${STATUS_LABELS[o.status] ?? o.status}`).join('; ');
  return (
    <span
      className="ml-2 inline-flex items-center gap-1 border border-accent/30 bg-accent/5 px-1.5 py-0.5 align-middle text-[10px] uppercase tracking-wide text-accent"
      title={`Applied before. ${said}`}
      data-applied-before
    >
      <History className="h-3 w-3" aria-hidden="true" />Applied before<span className="sr-only">: {said}</span>
    </span>
  );
}

function shortDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}

/** The card in the candidate's window: every other application still kept, each one press away. */
export function OtherApplicationsCard({ app, apps, history, onOpen }: {
  app: Linkable;
  apps: readonly Linkable[];
  history?: EarlierApplication[] | null;
  onOpen: (id: string) => void;
}) {
  const others = otherApplications(app, apps, history);
  if (!others.length) return null;
  const before = others.filter((o) => o.when === 'earlier').length;
  return (
    <ControlCard label={before ? 'Applied before' : 'Applied again'}>
      <ul className="divide-y divide-separator" data-other-applications>
        {others.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
            <div className="min-w-0 text-sm">
              <div className="text-foreground">
                {o.round}
                <span className="text-muted-foreground"> · {o.when === 'earlier' ? 'received' : 'applied again'} {shortDate(o.created_at)}</span>
              </div>
              <div className="text-xs text-muted-foreground">
                {applyDivisionLabel(evaluationDivision(o))} · {STATUS_LABELS[o.status] ?? o.status}
              </div>
            </div>
            <Button type="button" data-ro variant="outline" size="sm" className="h-11 shrink-0 lg:h-8" onClick={() => onOpen(o.id)}>
              Open<span className="sr-only"> the {o.round} application</span>
            </Button>
          </li>
        ))}
      </ul>
    </ControlCard>
  );
}

/** Said in the window of a locked application, above its controls. */
export function LockedNotice({ lock }: { lock: ApplicationLock }) {
  return (
    <div className="flex items-start gap-2.5 border border-accent/30 bg-accent/5 p-3 text-sm text-muted-foreground sm:col-span-2" role="note" data-application-locked>
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
      <p>
        <span className="text-foreground">Locked.</span> The {lock.collection} membership fee collection closed on {lockDate(lock.closedAt)}, so this application is kept as it is: it can be read and its documents downloaded, but its status, division, priority and notes cannot change.
      </p>
    </div>
  );
}
