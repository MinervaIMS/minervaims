import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useToast } from '@/hooks/use-toast';
import { useLatestSession } from '@/hooks/use-latest-session';
import { friendlyError } from '@/lib/errors';
import {
  cleanCode, disableTwoStep, enableTwoStep, sendStepUpCode, stepUpStatus, STEP_UP_HOURS, type StepUpStatus,
} from '@/lib/step-up';
import { ProfileCard } from './profile-ui';

// =====================================================================
// TWO-STEP CONFIRMATION, in My Profile > Personal Information (Step 128).
// ---------------------------------------------------------------------
// The President, the Vice President and the association account always
// confirm a sensitive change (roles, Role Permissions, invitations,
// deleting a user, erasing an application) with a six-digit code sent to
// their sign-in address; anyone else may turn the same confirmation on
// here, and off again, each time with a code, so a session left open
// cannot switch it off. A lost address is handled by Lovable (the
// account's address changed in Lovable Cloud).
// =====================================================================

export function TwoStepCard({ userId }: { userId: string | null }) {
  const { sessionRef } = useLatestSession();
  const { toast } = useToast();
  const [status, setStatus] = useState<StepUpStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<'enable' | 'disable' | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let active = true;
    if (!userId) return;
    stepUpStatus(sessionRef.current)
      .then((s) => { if (active) setStatus(s); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [userId, sessionRef]);

  const start = async (what: 'enable' | 'disable') => {
    setBusy(true);
    setProblem('');
    try {
      await sendStepUpCode(sessionRef.current);
      setAsking(what);
      setCode('');
    } catch (e) {
      toast({ title: 'The code could not be sent', description: friendlyError(e), variant: 'destructive' });
    } finally { setBusy(false); }
  };

  const confirm = async () => {
    if (!asking || code.length !== 6) return;
    setBusy(true);
    setProblem('');
    try {
      if (asking === 'enable') await enableTwoStep(sessionRef.current, code);
      else await disableTwoStep(sessionRef.current, code);
      toast({ title: asking === 'enable' ? 'Two-step confirmation is on' : 'Two-step confirmation is off' });
      setAsking(null);
      setStatus(await stepUpStatus(sessionRef.current));
    } catch (e) {
      setProblem(friendlyError(e, 'That code is not right.'));
      setCode('');
    } finally { setBusy(false); }
  };

  if (failed || !status) return null;
  const on = status.required;

  return (
    <ProfileCard title="Two-step confirmation" headingId="pi-two-step">
      <div className="space-y-3 text-sm" data-two-step>
        <p className="flex items-start gap-2">
          <ShieldCheck className={`mt-0.5 h-4 w-4 shrink-0 ${on ? 'text-primary' : 'text-muted-foreground'}`} aria-hidden />
          <span>
            {status.by_role
              ? 'Always on for your role.'
              : on ? 'On for your account.' : 'Off for your account.'}
            {' '}Before a change of roles or permissions, an invitation, the deletion of a user or the erasure of an
            application, the Workspace asks for a six-digit code sent to {status.sent_to || 'your sign-in address'}.
            Once confirmed, it does not ask again for {STEP_UP_HOURS} hours on the same sign-in.
          </span>
        </p>
        {status.approved_until && (
          <p className="text-xs text-muted-foreground">
            Confirmed on this sign-in until {new Date(status.approved_until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.
          </p>
        )}
        {!status.by_role && !asking && (
          <Button type="button" size="sm" variant="outline" className="h-11 lg:h-9" disabled={busy} onClick={() => void start(on ? 'disable' : 'enable')}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {on ? 'Turn off' : 'Turn on'}
          </Button>
        )}
        {asking && (
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void confirm(); }}>
            <p className="text-xs text-muted-foreground">Enter the code we have just emailed you. It works for 10 minutes.</p>
            <InputOTP maxLength={6} value={code} onChange={(v) => setCode(cleanCode(v))} inputMode="numeric" autoComplete="one-time-code" aria-label="Six-digit code" disabled={busy}>
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} />)}
              </InputOTPGroup>
            </InputOTP>
            {problem ? <p className="text-sm text-destructive" role="alert">{problem}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" className="h-11 lg:h-9" disabled={busy || code.length !== 6}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                {asking === 'enable' ? 'Turn on' : 'Turn off'}
              </Button>
              <Button type="button" size="sm" variant="ghost" className="h-11 lg:h-9" disabled={busy} onClick={() => { setAsking(null); setProblem(''); }}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
    </ProfileCard>
  );
}
