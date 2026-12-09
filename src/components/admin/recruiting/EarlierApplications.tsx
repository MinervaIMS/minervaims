import { History, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  STATUS_LABELS, applyDivisionLabel, evaluationDivision, hasOtherApplications,
  type ApplicationRow, type EarlierApplication,
} from '@/lib/applications-api';
import { lockDate, roundOf, type ApplicationLock } from '@/lib/application-rounds';
import { ControlCard } from '@/components/admin/recruiting/CandidateStatusControl';
import { divisionName, outcomeLabel, type ArchiveMatch } from '@/lib/application-archive';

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
//
// Step 125: the rounds before the website's form (Fall 2023 to Spring
// 2026) count too. The server links them the same way and hands them
// over as `archive_earlier` (the register) and `archive_history` (the
// window); each opens in its own window, with its documents and notes.
// Having applied before is read as a positive sign of commitment, never
// against a candidate (Privacy Policy, section 7).
// =====================================================================

type Linkable = Pick<ApplicationRow, 'id' | 'created_at' | 'status' | 'first_choice' | 'evaluation_division' | 'interview_division' | 'earlier_ids' | 'later_ids' | 'archive_earlier'>;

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

/** An earlier round's application in a few words: "Spring 2025: Not accepted". */
function archiveSaid(a: ArchiveMatch): string {
  return `${a.round}: ${outcomeLabel(a)}`;
}

/**
 * The Re-app. mark (Step 126): one icon for an applicant who applied in
 * another round, before or after this one, laid out like the Priority mark
 * (its own narrow column in the register, beside the name on a phone).
 * The other applications are named in its tooltip; the window lists them.
 */
export function RepeatMark({ app, apps, className = '' }: { app: Linkable; apps: readonly Linkable[]; className?: string }) {
  if (!hasOtherApplications(app)) return <span className="sr-only">Only this application</span>;
  const said = [
    ...otherApplications(app, apps).map((o) => `${o.round}: ${STATUS_LABELS[o.status] ?? o.status}`),
    ...(app.archive_earlier ?? []).map(archiveSaid),
  ].join('; ');
  return (
    <span className={`inline-flex align-middle ${className}`} title={said ? `Applied in another round. ${said}` : 'Applied in another round'} aria-label="Applied in another round" data-repeat-mark>
      <History className="h-[1.05rem] w-[1.05rem] shrink-0 text-accent" aria-hidden="true" />
    </span>
  );
}

function shortDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}

/** The card in the candidate's window: every other application still kept, each one press away. */
export function OtherApplicationsCard({ app, apps, history, archive, onOpen, onOpenArchive }: {
  app: Linkable;
  apps: readonly Linkable[];
  history?: EarlierApplication[] | null;
  /** Step 125: the same applicant in the rounds before the website's form. */
  archive?: ArchiveMatch[] | null;
  onOpen: (id: string) => void;
  onOpenArchive?: (id: string) => void;
}) {
  const others = otherApplications(app, apps, history);
  const archived = archive ?? app.archive_earlier ?? [];
  if (!others.length && !archived.length) return null;
  const before = others.filter((o) => o.when === 'earlier').length + archived.length;
  return (
    <ControlCard label="Other applications">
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
        {archived.map((a) => (
          <li key={`archive:${a.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0" data-archive-application>
            <div className="min-w-0 text-sm">
              <div className="text-foreground">
                {a.round}
                <span className="text-muted-foreground"> · {a.source === 'referral' ? 'referral' : 'online form'}, before the website</span>
              </div>
              <div className="text-xs text-muted-foreground">
                {[divisionName(a.first_choice), outcomeLabel(a)].filter(Boolean).join(' · ')}
              </div>
            </div>
            {onOpenArchive && (
              <Button type="button" data-ro variant="outline" size="sm" className="h-11 shrink-0 lg:h-8" onClick={() => onOpenArchive(a.id)}>
                Open<span className="sr-only"> the {a.round} application</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
      {archived.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground" data-applied-before-note>
          Applying again is read as a positive sign of genuine commitment; an earlier outcome does not affect this one.
        </p>
      )}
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
