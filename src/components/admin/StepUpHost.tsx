import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useLatestSession } from '@/hooks/use-latest-session';
import { friendlyError } from '@/lib/errors';
import { cleanCode, sendStepUpCode, setStepUpAsker, STEP_UP_HOURS, verifyStepUpCode } from '@/lib/step-up';

// =====================================================================
// THE CODE WINDOW (Step 128)
// ---------------------------------------------------------------------
// Opened by `requestStepUp()` (src/lib/step-up.ts) when the server asks
// for the six-digit code before a sensitive change. The code is emailed
// as the window opens; once it is confirmed the window closes and the
// change is sent again by itself. Closing the window leaves the change
// undone. Mounted once, in the workspace.
// =====================================================================

export default function StepUpHost() {
  const { sessionRef } = useLatestSession();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState('');
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const send = useCallback(async () => {
    setSending(true);
    setProblem('');
    try {
      const r = await sendStepUpCode(sessionRef.current);
      setSentTo(r.sent_to);
      setCode('');
    } catch (e) {
      setProblem(friendlyError(e, 'The code could not be sent. Please try again.'));
    } finally {
      setSending(false);
    }
  }, [sessionRef]);

  const finish = useCallback((ok: boolean) => {
    const resolve = resolver.current;
    resolver.current = null;
    setOpen(false);
    setCode('');
    setProblem('');
    resolve?.(ok);
  }, []);

  useEffect(() => {
    setStepUpAsker(() => new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setOpen(true);
      void send();
    }));
    return () => {
      setStepUpAsker(null);
      resolver.current?.(false);
      resolver.current = null;
    };
  }, [send]);

  const confirm = async () => {
    if (code.length !== 6 || checking) return;
    setChecking(true);
    setProblem('');
    try {
      await verifyStepUpCode(sessionRef.current, code);
      finish(true);
    } catch (e) {
      setProblem(friendlyError(e, 'That code is not right.'));
      setCode('');
    } finally {
      setChecking(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !checking) finish(false); }}>
      <DialogContent className="max-w-sm font-body ws-form-touch" data-step-up>
        <DialogHeader>
          <DialogTitle className="font-serif flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
            Confirm it is you
          </DialogTitle>
          <DialogDescription>
            This change needs the six-digit code we email to your sign-in address
            {sentTo ? <> (<span className="text-foreground">{sentTo}</span>)</> : null}.
            Once confirmed, the workspace does not ask again for {STEP_UP_HOURS} hours on this sign-in.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col items-center gap-3 py-2"
          onSubmit={(e) => { e.preventDefault(); void confirm(); }}
        >
          <InputOTP
            maxLength={6}
            value={code}
            onChange={(v) => setCode(cleanCode(v))}
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Six-digit code"
            disabled={checking}
            onComplete={() => { /* confirmed with the button or Enter */ }}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} />)}
            </InputOTPGroup>
          </InputOTP>
          {problem ? <p className="text-sm text-destructive text-center" role="alert">{problem}</p> : null}
          <button
            type="button"
            className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:opacity-50"
            onClick={() => void send()}
            disabled={sending}
          >
            {sending ? 'Sending a code…' : 'Send a new code'}
          </button>
        </form>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => finish(false)} disabled={checking}>Cancel</Button>
          <Button onClick={() => void confirm()} disabled={code.length !== 6 || checking}>
            {checking ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
