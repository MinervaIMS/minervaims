import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useLatestSession } from '@/hooks/use-latest-session';
import { friendlyError } from '@/lib/errors';
import { deleteArchiveEntry } from '@/lib/application-archive';

// =====================================================================
// ERASE ON REQUEST (Step 127)
// ---------------------------------------------------------------------
// An application of a past round is erased only when its person asks
// (Privacy Policy, section 15: earlier deletion on request), with the day
// the request was received, which the Activity Log keeps; its key is kept
// so that no import brings it back (`application-archive`, `delete`).
//
// The same window everywhere it is offered: in the person file (Joining
// Minerva), and in the window of a past application that has no person
// file, the applicant never having joined. Recruiting > Past Rounds has no
// plain Delete any more.
// =====================================================================

export interface EraseTarget {
  id: string;
  /** "Fall 2024", as the round is named. */
  round: string;
}

export function EraseOnRequestDialog({ target, onClose, onErased }: {
  target: EraseTarget | null;
  onClose: () => void;
  /** After the erasure, so the list or the window can drop the application. */
  onErased: (id: string) => void;
}) {
  const { sessionRef } = useLatestSession();
  const { toast } = useToast();
  const [requestedOn, setRequestedOn] = useState('');
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  const erase = async () => {
    if (!target || !requestedOn) return;
    setBusy(true);
    try {
      await deleteArchiveEntry(sessionRef.current, target.id, requestedOn);
      toast({ title: 'Application erased', description: `As requested on ${requestedOn.split('-').reverse().join('/')}.` });
      setRequestedOn('');
      onErased(target.id);
    } catch (e) {
      toast({ title: 'The application was not erased', description: friendlyError(e), variant: 'destructive' });
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => { if (!o && !busy) { setRequestedOn(''); onClose(); } }}>
      <DialogContent className="max-w-md font-body ws-form-touch" data-erase-dialog>
        <DialogHeader>
          <DialogTitle className="font-serif">Erase this application on request?</DialogTitle>
          <DialogDescription>
            {target && <>The {target.round} application is erased for good, with its documents and its notes. Applications of past rounds are erased only when their person asks (Privacy Policy, section 15).</>}
          </DialogDescription>
        </DialogHeader>
        <label className="block text-sm text-muted-foreground" htmlFor="erase-requested-on">The day the request for deletion was received</label>
        <Input id="erase-requested-on" type="date" max={today} value={requestedOn} onChange={(e) => setRequestedOn(e.target.value)} className="h-11 lg:h-10" />
        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11 lg:h-10" disabled={busy} onClick={() => { setRequestedOn(''); onClose(); }}>Keep it</Button>
          <Button
            className="h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90 lg:h-10"
            disabled={!requestedOn || requestedOn > today || busy}
            onClick={() => void erase()}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Erase
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
