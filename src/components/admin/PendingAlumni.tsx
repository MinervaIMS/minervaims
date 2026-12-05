import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { friendlyError } from '@/lib/errors';
import { dismissPendingAlumnus, fetchPendingAlumni, setExpelled, type PendingAlumnus } from '@/lib/rosters-api';

// =====================================================================
// People > Alumni: former members to complete (Step 94).
// ---------------------------------------------------------------------
// Former members who held a role and left, and are not in the directory
// yet. The directory needs a graduation year, which only a person can
// supply, so each one is added here through the ordinary form; the new
// entry is linked to the person's roster history by the database. Listed
// for the President and the Vice-President only (the database returns an
// empty list to everybody else).
// =====================================================================

interface Props {
  /** Opens the directory's own form, filled in with this name and the class suggested from the last semester seen. */
  onAdd?: (first: string, surname: string, lastSemester?: string) => void;
  /** Changes when the directory changes, so an added person leaves the list. */
  refreshKey: number;
}

export function PendingAlumni({ onAdd, refreshKey }: Props) {
  const { session } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<PendingAlumnus[]>([]);
  const [open, setOpen] = useState(false);
  const [dismissing, setDismissing] = useState<PendingAlumnus | null>(null);
  // Step 119: somebody who left because they were expelled is marked so,
  // in the semester they were last seen, and leaves the list.
  const [expelling, setExpelling] = useState<PendingAlumnus | null>(null);

  const load = useCallback(() => {
    fetchPendingAlumni().then(setItems).catch(() => setItems([]));
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  if (items.length === 0) return null;

  const dismiss = async () => {
    if (!dismissing) return;
    try {
      await dismissPendingAlumnus(session, dismissing.id);
      toast({ title: `${dismissing.first_name} ${dismissing.surname} will not join the directory` });
      load();
    } catch (e) {
      toast({ title: 'Not changed', description: friendlyError(e), variant: 'destructive' });
    } finally {
      setDismissing(null);
    }
  };

  const expel = async () => {
    const p = expelling;
    if (!p?.person_id || !p.last_semester_key) return;
    try {
      await setExpelled(session, p.person_id, p.last_semester_key);
      toast({ title: `${p.first_name} ${p.surname} recorded as expelled in ${p.last_semester}` });
      load();
    } catch (e) {
      toast({ title: 'Not changed', description: friendlyError(e), variant: 'destructive' });
    } finally {
      setExpelling(null);
    }
  };

  return (
    <section className="mb-6 border border-separator bg-muted/30">
      <button type="button" className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="font-body text-body">
          <span className="font-medium">To complete:</span> {items.length} former {items.length === 1 ? 'member' : 'members'} not yet in the directory
        </span>
        <span className="font-body text-small text-accent">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="divide-y divide-separator border-t border-separator">
          {items.map((p) => (
            <div key={p.id} className="px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
              <div className="min-w-0">
                <div className="font-body text-body">{p.first_name} {p.surname}</div>
                <div className="font-body text-small text-muted-foreground">
                  Last seen {p.last_semester}, {p.last_role}
                  {/(\d{4})/.test(p.last_semester) && <> · likely class of {/(\d{4})/.exec(p.last_semester)![1]}</>}
                </div>
                <div className="font-body text-xs text-muted-foreground/80 mt-0.5">{p.career}</div>
              </div>
              <div className="flex gap-2 shrink-0">
                {onAdd && <Button size="sm" onClick={() => onAdd(p.first_name, p.surname, p.last_semester)}>Add</Button>}
                <Button size="sm" variant="outline" onClick={() => setDismissing(p)}>Not an alumnus</Button>
                {p.person_id && p.last_semester_key && (
                  <Button size="sm" variant="outline" className="text-destructive" onClick={() => setExpelling(p)}>Expelled</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <AlertDialog open={!!dismissing} onOpenChange={(o) => { if (!o) setDismissing(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Not an alumnus?</AlertDialogTitle>
            <AlertDialogDescription>
              {dismissing ? `${dismissing.first_name} ${dismissing.surname} leaves this list and does not join the alumni directory. Their semesters stay in the rosters.` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={dismiss}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!expelling} onOpenChange={(o) => { if (!o) setExpelling(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Record the expulsion?</AlertDialogTitle>
            <AlertDialogDescription>
              {expelling ? `${expelling.first_name} ${expelling.surname} is recorded as expelled in ${expelling.last_semester} (Statute, Art. 9), leaves this list and does not join the alumni directory. The mark stays with their history and can be removed from their record.` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={expel}>Record</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
