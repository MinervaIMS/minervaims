// =====================================================================
// MY PROFILE, MEMBERSHIP: THE MEMBERSHIP FEE (Step 106).
// ---------------------------------------------------------------------
// Where the member's own fee stands, in one rounded card at the top of
// the Membership page: this semester's collection, whether it is paid
// (and when), what is owed and by when, and how to pay. Earlier
// collections follow in one line each.
//
// The fee emails and the Dashboard's fee card open the page here
// (`?show=fee`), so "See your fee status" lands on this card, scrolled
// into view, rather than on Operations, Membership Fees, which most
// members cannot open.
//
// IT ONLY READS. Payments are recorded by the roles that run the
// collection; this card never offers a button that would change anything.
// =====================================================================
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FeePaidMoment } from '@/components/admin/motion/FeePaidMoment';
import { CalendarClock, CheckCircle2, Loader2, Sparkles, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { CopyMark } from '@/components/admin/motion/CopyMark';
import { isFeeExempt } from '@/lib/membership-fee';
import { normalizeRole, type AppRole } from '@/lib/roles';
import { EmptyState, StatusChip, longDate } from '@/components/admin/profile/profile-ui';
import {
  FEE_QUERY, LEAVE_AND_EXCHANGE_NOTE, feeAmountLabel, feePaidMoment, feeState, fetchMyFees, ibanGroups, nextDeadline, type FeeState, type MyFee,
} from '@/lib/my-fee';

// Step 115: the card reads as a statement made to the member, not as a
// ledger. One large line says where the fee stands ("All set for Fall
// 2026", "EUR 30.00 to pay"), with its icon; the deadlines follow as two
// dates, the one passed set back; how to pay is a panel of bank details,
// each with its own Copy button; earlier collections are one row of chips.
// The states, the sentences' facts and what is read are as in Step 106.

const STATE: Record<FeeState, { label: string; tone: 'positive' | 'waiting' | 'negative' | 'neutral' | 'accent' }> = {
  paid: { label: 'Paid', tone: 'positive' },
  exempt: { label: 'Exempt', tone: 'neutral' },
  due: { label: 'To pay', tone: 'waiting' },
  overdue: { label: 'Past the deadline', tone: 'negative' },
  unpaid: { label: 'Not paid', tone: 'neutral' },
};

/** The large line: where the fee stands, in a few words. */
function headline(f: MyFee): string {
  const s = feeState(f);
  const amount = feeAmountLabel(f.amount);
  if (s === 'paid') return `All set for ${f.semester}`;
  if (s === 'exempt') return 'Nothing to pay this time';
  if (s === 'unpaid') return 'No payment recorded';
  if (s === 'overdue') return amount ? `${amount} still to pay` : 'Your fee is still to pay';
  return amount ? `${amount} to pay` : 'Your fee is to pay';
}

/** The sentence under it: what it means, in words. */
function sentence(f: MyFee): string {
  const s = feeState(f);
  const amount = feeAmountLabel(f.amount);
  // Step 127: a paid fee says that it went through and was recorded, not how much it was.
  if (s === 'paid') return f.paidAt ? `Your payment went through and was recorded on ${longDate(f.paidAt)}. Thank you for supporting the Society.` : 'Your payment went through and is recorded. Thank you for supporting the Society.';
  if (s === 'exempt') return 'You are exempt from the fee for this collection. Nothing is owed.';
  if (s === 'unpaid') return 'This collection is closed and no payment was recorded for you. If you did pay, please contact the Head of Operations or the Vice President.';
  const next = nextDeadline(f);
  if (s === 'overdue') return 'The last deadline has passed. Please pay as soon as you can: the details are below.';
  return next ? `Please pay by ${longDate(next)}. The details are below.` : 'The details are below.';
}

const ICON: Record<FeeState, { icon: ReactNode; ring: string }> = {
  paid: { icon: <CheckCircle2 className="h-6 w-6" aria-hidden="true" />, ring: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' },
  exempt: { icon: <Sparkles className="h-6 w-6" aria-hidden="true" />, ring: 'bg-muted text-muted-foreground' },
  due: { icon: <Wallet className="h-6 w-6" aria-hidden="true" />, ring: 'bg-accent/10 text-accent' },
  overdue: { icon: <CalendarClock className="h-6 w-6" aria-hidden="true" />, ring: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
  unpaid: { icon: <Wallet className="h-6 w-6" aria-hidden="true" />, ring: 'bg-muted text-muted-foreground' },
};

/** One bank detail, with a Copy button where copying helps. */
function Detail({ label, value, copy = false, mono = false }: { label: string; value: string | null; copy?: boolean; mono?: boolean }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(label === 'IBAN' ? value.replace(/\s+/g, '') : value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ title: 'It could not be copied', description: 'Select it and copy it by hand.', variant: 'destructive' });
    }
  };
  return (
    <div className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</dt>
        <dd className={`mt-0.5 break-words text-sm text-foreground ${mono ? 'tabular-nums tracking-wide' : ''}`}>{value}</dd>
      </div>
      {copy && (
        <Button data-ro type="button" size="sm" variant="ghost" className="h-11 shrink-0 text-accent lg:h-9" onClick={() => void doCopy()} aria-label={`Copy the ${label.toLowerCase()}`}>
          <CopyMark copied={copied} labelClassName="max-sm:sr-only" />
        </Button>
      )}
    </div>
  );
}

/** The two deadlines, the passed one set back. */
function Deadlines({ f }: { f: MyFee }) {
  const now = Date.now();
  const items = [
    { label: 'First deadline', date: f.firstDeadline },
    { label: f.firstDeadline ? 'Final deadline' : 'Deadline', date: f.secondDeadline },
  ].filter((d): d is { label: string; date: string } => !!d.date);
  if (!items.length) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-2" aria-label="Deadlines">
      {items.map((d) => {
        const passed = new Date(`${d.date.slice(0, 10)}T23:59:59`).getTime() < now;
        return (
          <li key={d.label} className={`rounded-full border px-3 py-1 text-xs ${passed ? 'border-separator text-muted-foreground line-through decoration-muted-foreground/60' : 'border-accent/30 bg-accent/5 text-foreground'}`}>
            <span className="font-semibold">{d.label}</span> {longDate(d.date)}
          </li>
        );
      })}
    </ul>
  );
}

export function FeeStatusCard({ fees, error, loading, focus }: {
  fees: MyFee[];
  error: boolean;
  loading: boolean;
  /** Opened from a fee email or the Dashboard: scroll the card into view. */
  focus: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const current = fees.find((f) => f.open) ?? fees[0] ?? null;
  const earlier = fees.filter((f) => f !== current);

  useEffect(() => {
    if (!focus || loading) return;
    ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [focus, loading]);

  const state = current ? feeState(current) : null;
  const showHowToPay = current && (state === 'due' || state === 'overdue');

  // Step 122: the first time this paid fee is seen (asked of the
  // server, so once per collection on any device), the card says thank you.
  const card = useRef<HTMLElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const [moment, setMoment] = useState(false);
  const paidId = !loading && current && state === 'paid' ? current.id : null;
  useEffect(() => {
    if (!paidId) return undefined;
    let live = true;
    void feePaidMoment(paidId).then((first) => { if (live && first) setMoment(true); });
    return () => { live = false; };
  }, [paidId]);

  return (
    <div ref={ref} id="fee" className="h-full scroll-mt-4">
      <section
        aria-labelledby="ms-fee"
        ref={card}
        data-fee-state={state ?? undefined}
        className={`relative h-full w-full overflow-hidden rounded-xl border border-separator bg-background p-5 sm:p-6 ${focus ? 'ring-2 ring-accent/40' : ''}`}
      >
        {moment && <FeePaidMoment card={card} mark={mark} />}
        <div className="flex items-center justify-between gap-3">
          <h2 id="ms-fee" className="font-serif text-xl leading-tight text-accent">Your membership fee</h2>
          {current && state && <StatusChip tone={STATE[state].tone}>{STATE[state].label}</StatusChip>}
        </div>
        {current && <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{current.semester}</p>}

        <div className="mt-4">
          {loading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Reading your fee</div>
          ) : error ? (
            <EmptyState icon={<Wallet className="h-5 w-5" />} title="Your fee could not be read just now">
              Try again in a moment.
            </EmptyState>
          ) : !current || !state ? (
            <EmptyState icon={<Wallet className="h-5 w-5" />} title="No fee collection for you yet">
              When a collection opens you receive an email, and your fee is shown here: what is owed, by when and how to pay.
            </EmptyState>
          ) : (
            <>
              {/* On a wide screen the bank details sit beside the status, so
                  the card reads as a statement with its panel, not a ledger. */}
              {/* Step 116: beside the certificate from xl, so the two columns
                  wait for the widest screens. */}
              <div className={showHowToPay ? 'grid grid-cols-1 gap-5 2xl:grid-cols-2 2xl:items-start' : ''}>
                <div className="min-w-0">
                  <div className="flex items-start gap-4">
                    <span ref={mark} className={`relative z-[2] flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${ICON[state].ring}`}>{ICON[state].icon}</span>
                    <div className="min-w-0">
                      <p className="font-serif text-2xl leading-tight text-foreground sm:text-[1.75rem]" data-fee-headline>{headline(current)}</p>
                      <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{sentence(current)}</p>
                    </div>
                  </div>
                  {showHowToPay && <Deadlines f={current} />}
                  {current.open && (
                    <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                      {LEAVE_AND_EXCHANGE_NOTE} Once your payment arrives it is recorded here as paid, and you receive a receipt by email. A question? Ask the Head of Operations or the Vice President.
                    </p>
                  )}
                </div>

                {showHowToPay && (
                  <div className="min-w-0 rounded-xl bg-muted/40 p-4" data-fee-how-to-pay>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                      How to pay{current.payment.method ? `: ${current.payment.method}` : ''}
                    </p>
                    <dl className="mt-3 divide-y divide-separator">
                      <Detail label="Amount" value={feeAmountLabel(current.amount)} mono />
                      <Detail label="Account holder" value={current.payment.holder} copy />
                      <Detail label="IBAN" value={ibanGroups(current.payment.iban)} copy mono />
                      <Detail label="Reference" value={current.payment.reference} copy />
                      <Detail label="Notes" value={current.payment.notes} />
                    </dl>
                  </div>
                )}
              </div>

              {earlier.length > 0 && (
                <div className="mt-5 border-t border-separator pt-4">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Earlier semesters</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {earlier.slice(0, 6).map((f) => {
                      const s = feeState(f);
                      return (
                        <li key={f.id} className="inline-flex items-center gap-2 rounded-full border border-separator py-1 pl-3 pr-1 text-xs text-foreground/85">
                          {f.semester}
                          <StatusChip tone={STATE[s].tone} className="rounded-full">{STATE[s].label}</StatusChip>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/**
 * The card as My Profile, Membership shows it: it reads the member's own
 * fee, and opens scrolled to itself when the address says `?show=fee`.
 * Nothing is shown to a role outside the fee, nor to an alumnus with no
 * fee on record (Step 128: the former advisors among them).
 */
export function MyFeeSection() {
  const { user, roles } = useAuth();
  const [params] = useSearchParams();
  const focus = params.get(FEE_QUERY.split('=')[0]) === FEE_QUERY.split('=')[1];
  const roleList = (roles || []).map((r) => r.role as string);
  const exempt = isFeeExempt(roleList);
  const [fees, setFees] = useState<MyFee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!user?.id || exempt) { setLoading(false); return undefined; }
    let live = true;
    setLoading(true);
    fetchMyFees(user.id)
      .then((rows) => { if (live) { setFees(rows); setError(false); } })
      .catch(() => { if (live) setError(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user?.id, exempt]);

  if (exempt) return null;
  const onlyAlumni = roleList.length > 0 && roleList.every((r) => normalizeRole(r as AppRole) === 'alumni');
  // Step 128: an alumnus owes nothing, so an open collection's unpaid row
  // left from their time as a member is not shown; what they paid stays.
  const shown = onlyAlumni ? fees.filter((f) => f.paid || !f.open) : fees;
  if (!loading && !error && shown.length === 0 && onlyAlumni) return null;
  return <FeeStatusCard fees={shown} error={error} loading={loading} focus={focus} />;
}

export default FeeStatusCard;
