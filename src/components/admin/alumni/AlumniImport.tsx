import { useRef, useState } from 'react';
import { FileUp, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { callFunction, friendlyError } from '@/lib/errors';
import {
  FIELD_LABELS, planImport, readAlumniFile, rowsToImport, type DirectoryAlumnus, type ImportPlan,
} from '@/lib/alumni-import';

// =====================================================================
// People > Alumni > Import CSV (Step 113), for those who manage the
// directory: the President and the association account. The file is read in the
// browser and nothing is written until the reader has seen what would
// change and pressed Apply: which alumni change and how, who is new, what
// the file leaves alone, and the rows it cannot take, with the reason.
// The server applies the confirmed rows in one go, copying every row
// first (admin-alumni, alumni_import).
// =====================================================================

const SHOWN = 150;

export function AlumniImport({ directory, onDone }: { directory: DirectoryAlumnus[]; onDone: () => void }) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [fileName, setFileName] = useState('');
  const [withCareers, setWithCareers] = useState(false);
  const [applying, setApplying] = useState(false);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      const rows = readAlumniFile(await file.text());
      setFileName(file.name);
      setWithCareers(false);
      setPlan(planImport(rows, directory));
    } catch (e) {
      toast({ title: 'This file cannot be imported', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  const rows = plan ? rowsToImport(plan, withCareers) : [];
  const matchedCareers = plan ? plan.careers.filter((c) => c.id) : [];

  const apply = async () => {
    if (!plan || !rows.length) return;
    setApplying(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data, error } = await callFunction('admin-alumni', { body: { action: 'import', rows }, session });
      if (error || data?.error) throw new Error(friendlyError(error ?? data?.error, 'The file could not be imported. Nothing was changed.'));
      const r = (data?.result ?? {}) as { updated?: number; added?: number };
      toast({ title: 'File imported', description: `${r.updated ?? 0} alumni updated and ${r.added ?? 0} added. Each one shows their history in Minerva where the records hold it.` });
      setPlan(null);
      onDone();
    } catch (e) {
      toast({ title: 'The file could not be imported', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally {
      setApplying(false);
    }
  };

  return (
    <>
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void choose(e.target.files?.[0])} data-alumni-import-file />
      <Button variant="outline" className="h-11 lg:h-10" onClick={() => input.current?.click()} data-alumni-import>
        <FileUp className="mr-2 h-4 w-4" aria-hidden="true" />Import CSV
      </Button>

      <Dialog open={!!plan} onOpenChange={(o) => { if (!o && !applying) setPlan(null); }}>
        <DialogContent className="max-w-2xl font-body ws-form-touch">
          {plan && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-2xl font-normal text-accent">Import {fileName}</DialogTitle>
                <DialogDescription>
                  Nothing is written until you press Apply. Each row is matched to the directory by its LinkedIn profile or by its name. An empty cell leaves what the directory holds, and alumni the file does not mention stay as they are.
                </DialogDescription>
              </DialogHeader>

              <dl className="grid grid-cols-2 gap-px border border-separator bg-separator text-sm sm:grid-cols-5" data-import-summary>
                {[
                  ['To update', plan.updates.length], ['To add', plan.additions.length], ['Unchanged', plan.unchanged],
                  ['Not in the file', plan.untouched], ['Cannot be taken', plan.problems.length],
                ].map(([k, v]) => (
                  <div key={k as string} className="bg-background px-3 py-2">
                    <dt className="text-[12px] uppercase tracking-wider text-muted-foreground">{k}</dt>
                    <dd className="font-serif text-2xl tabular-nums text-foreground">{v}</dd>
                  </div>
                ))}
              </dl>

              <div className="max-h-[45vh] space-y-5 overflow-y-auto pr-1 text-sm">
                {plan.updates.length > 0 && (
                  <section data-import-updates>
                    <h3 className="mb-1.5 font-serif text-lg text-accent">To update</h3>
                    <ul className="divide-y divide-separator border-y border-separator">
                      {plan.updates.slice(0, SHOWN).map((u) => (
                        <li key={u.id} className="py-2">
                          <span className="text-foreground">{u.who}</span>
                          <span className="block text-xs text-muted-foreground">
                            {u.changes.map((c) => `${FIELD_LABELS[c.field]}: ${c.from || 'empty'} to ${c.to}`).join(' · ')}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {plan.updates.length > SHOWN && <p className="mt-1 text-xs text-muted-foreground">And {plan.updates.length - SHOWN} more.</p>}
                  </section>
                )}

                {plan.additions.length > 0 && (
                  <section data-import-additions>
                    <h3 className="mb-1.5 font-serif text-lg text-accent">To add</h3>
                    <p className="mb-1.5 text-xs text-muted-foreground">Each one is linked to their person in the Society&apos;s records, so their semesters and reports show at once where the records hold them.</p>
                    <p className="text-foreground">{plan.additions.slice(0, SHOWN).map((a) => `${a.who} (${a.row.graduation_year})`).join(', ')}{plan.additions.length > SHOWN ? `, and ${plan.additions.length - SHOWN} more` : ''}.</p>
                  </section>
                )}

                {plan.careers.length > 0 && (
                  <section data-import-careers>
                    <h3 className="mb-1.5 font-serif text-lg text-accent">Career areas</h3>
                    <p className="mb-2 text-xs text-muted-foreground">
                      The career area is worked out from the job area and the company, so it follows the changes above by itself. {matchedCareers.length ? `For ${matchedCareers.length} alumni the file names a different area from the directory's.` : ''} Take the file&apos;s areas only if they were chosen by hand: they are then kept as chosen.
                    </p>
                    <label className="flex items-center gap-2 text-sm text-foreground">
                      <Checkbox checked={withCareers} onCheckedChange={(v) => setWithCareers(v === true)} />
                      Take the career areas from the file ({plan.careers.length})
                    </label>
                  </section>
                )}

                {plan.problems.length > 0 && (
                  <section data-import-problems>
                    <h3 className="mb-1.5 font-serif text-lg text-destructive">Cannot be taken</h3>
                    <ul className="space-y-1">
                      {plan.problems.slice(0, SHOWN).map((p) => (
                        <li key={p.line} className="text-xs text-muted-foreground"><span className="text-foreground">Line {p.line}, {p.who}:</span> {p.reason}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {!rows.length && <p className="text-muted-foreground">The file holds nothing the directory does not already hold.</p>}
              </div>

              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setPlan(null)} disabled={applying}>Cancel</Button>
                <Button onClick={() => void apply()} disabled={applying || !rows.length} data-import-apply>
                  {applying && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  Apply {rows.length ? `(${rows.length})` : ''}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default AlumniImport;
