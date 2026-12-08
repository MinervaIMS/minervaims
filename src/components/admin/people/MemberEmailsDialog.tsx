import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { formatStamp } from '@/lib/event-time';
import { memberEmailRegister, type MemberEmail } from '@/lib/ops-api';
import { EMAIL_KINDS, emailKind, type EmailKind } from '@/lib/email-kinds';

// =====================================================================
// People > Members: the automatic emails behind one member's number
// (Step 110). Every automatic email sent to the member since the semester
// began, newest first, with its outcome as the Sent Emails register
// (Settings) records it. Opened by pressing the number in the Emails
// column, for the roles that read that register.
//
// Step 115: every address the member is known by counts (the register,
// their account, the address typed on an event registration, the fee
// registers), so event and fee emails are all here. The list can be
// narrowed to one kind (events, fees, membership, recruiting), says the
// address an email went to when it is not the register's, and can reach
// back before this semester.
// =====================================================================

export interface MemberEmailsTarget {
  /** Step 115: the member, to read earlier emails. */
  memberId?: string;
  name: string;
  semester: string;
  /** The address on the member register, to point out emails sent elsewhere. */
  registerEmail?: string | null;
  items: MemberEmail[];
}

const OUTCOME: Record<string, { label: string; tone: string }> = {
  sent: { label: 'Received', tone: 'text-green-700' },
  pending: { label: 'Waiting to go', tone: 'text-muted-foreground' },
  rate_limited: { label: 'Waiting to go', tone: 'text-muted-foreground' },
  suppressed: { label: 'Not sent (unsubscribed)', tone: 'text-muted-foreground' },
  failed: { label: 'Failed', tone: 'text-destructive' },
  bounced: { label: 'Bounced', tone: 'text-destructive' },
  complained: { label: 'Marked as spam', tone: 'text-destructive' },
  dlq: { label: 'Set aside', tone: 'text-destructive' },
};

type Kind = EmailKind;
const KINDS = EMAIL_KINDS;

const EARLIEST = '2000-01-01T00:00:00.000Z';

export function MemberEmailsDialog({ target, onClose }: { target: MemberEmailsTarget | null; onClose: () => void }) {
  const { session } = useAuth();
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [earlier, setEarlier] = useState<MemberEmail[] | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [earlierFailed, setEarlierFailed] = useState(false);

  // A new member opened: back to this semester, every kind.
  useEffect(() => { setKind('all'); setEarlier(null); setEarlierFailed(false); }, [target?.memberId, target?.name]);

  const items = earlier ?? target?.items ?? [];
  const counts = useMemo(() => {
    const c: Record<Kind, number> = { events: 0, fees: 0, membership: 0, recruiting: 0, reports: 0, other: 0 };
    for (const i of items) c[emailKind(i.template)] += 1;
    return c;
  }, [items]);
  const shown = kind === 'all' ? items : items.filter((i) => emailKind(i.template) === kind);
  const received = items.filter((i) => i.status === 'sent').length;
  const register = (target?.registerEmail ?? '').trim().toLowerCase();

  const loadEarlier = async () => {
    if (!target?.memberId) return;
    setLoadingEarlier(true);
    setEarlierFailed(false);
    try {
      const res = await memberEmailRegister(session, [target.memberId], EARLIEST);
      setEarlier(res[target.memberId]?.items ?? []);
    } catch {
      setEarlierFailed(true);
    } finally {
      setLoadingEarlier(false);
    }
  };

  const chip = (key: Kind | 'all', label: string, n: number) => (
    <button
      key={key}
      type="button"
      data-ro
      aria-pressed={kind === key}
      onClick={() => setKind(key)}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors max-lg:min-h-11 ${kind === key ? 'border-accent bg-accent text-accent-foreground' : 'border-separator text-foreground hover:border-accent/60'}`}
    >
      {label}<span className={`tabular-nums ${kind === key ? 'text-accent-foreground/80' : 'text-muted-foreground'}`}>{n}</span>
    </button>
  );

  return (
    <Dialog open={!!target} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal text-accent">{target?.name}</DialogTitle>
          <DialogDescription>
            {target
              ? `${received} automatic ${received === 1 ? 'email' : 'emails'} received ${earlier ? 'since the records began' : `since ${target.semester} began`}.`
              : ''}
          </DialogDescription>
        </DialogHeader>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2 font-body" role="group" aria-label="Show one kind of email" data-email-kinds>
            {chip('all', 'All', items.length)}
            {KINDS.filter((k) => counts[k.key] > 0).map((k) => chip(k.key, k.label, counts[k.key]))}
          </div>
        )}
        {shown.length === 0 ? (
          <p className="border border-dashed border-separator px-4 py-5 font-body text-sm text-muted-foreground">
            {earlier ? 'No automatic email has been sent to this member.' : 'No automatic email has been sent to this member this semester.'}
          </p>
        ) : (
          <ul className="divide-y divide-separator border border-separator font-body">
            {shown.map((m) => {
              const o = OUTCOME[m.status] ?? { label: m.status, tone: 'text-muted-foreground' };
              const elsewhere = m.to && register && m.to !== register ? m.to : null;
              return (
                <li key={m.key} className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0">
                    <span className="block text-[12px] uppercase tracking-wider text-muted-foreground">{formatStamp(m.at)}</span>
                    <span className="block text-[15px] leading-snug text-foreground">{m.label}</span>
                    {elsewhere && <span className="block break-all text-xs text-muted-foreground">To {elsewhere}</span>}
                  </span>
                  <span className={`shrink-0 text-sm ${o.tone}`}>{o.label}</span>
                </li>
              );
            })}
          </ul>
        )}
        {target?.memberId && !earlier && (
          <div className="font-body">
            <Button type="button" data-ro variant="outline" size="sm" className="h-11 lg:h-9" disabled={loadingEarlier} onClick={() => void loadEarlier()}>
              {loadingEarlier && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Show earlier emails too
            </Button>
            {earlierFailed && <p className="mt-2 text-sm text-destructive">The earlier emails could not be read just now. Please try again.</p>}
          </div>
        )}
        <p className="font-body text-xs text-muted-foreground">
          Counted at every address the member is known by: the register, their account and the address given for an event. Every email the workspace sends, and to whom, is in Settings, Emails, under Sent Emails.
        </p>
      </DialogContent>
    </Dialog>
  );
}
