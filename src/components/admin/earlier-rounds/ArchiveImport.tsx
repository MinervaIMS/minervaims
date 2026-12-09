import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { FolderOpen, FolderPlus, Loader2, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { friendlyError } from '@/lib/errors';
import {
  archiveDay, planHasWork, planImport, readPackage, runImport, NO_MANIFEST,
  type ArchivePlan, type ImportProgress, type ImportResult, type ReadPackage,
} from '@/lib/application-archive';

// =====================================================================
// IMPORT PAST ROUNDS (Steps 125 and 125b), for the President, the Vice
// President and the association account, on a computer.
// ---------------------------------------------------------------------
// Folders in, one plan out, then one press. The package prepared from the
// round sheets comes in parts (manifest.json is in the first); each part
// unzips into its own folder, so the folders can be chosen one after
// another (Add another folder) or all at once inside one parent folder.
// Before anything is written the server says what would be added; then
// every document is checked against its checksum, uploaded through a
// one-time link, the applications are saved with the documents found
// uploaded, and the past rounds are checked against the member register.
// Run again, it adds only what is missing.
// =====================================================================

type Step = 'choose' | 'reading' | 'plan' | 'running' | 'done';

export function ArchiveImport({ open, onOpenChange, onImported }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const { session } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('choose');
  const [read, setRead] = useState<ReadPackage | null>(null);
  const [plan, setPlan] = useState<ArchivePlan | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Every folder chosen so far, read together (the parts of the package).
  const [chosen, setChosen] = useState<File[]>([]);
  const [folders, setFolders] = useState(0);

  const reset = () => { setStep('choose'); setRead(null); setPlan(null); setProgress(null); setResult(null); setError(null); setChosen([]); setFolders(0); };

  const onChosen = async (files: FileList | null) => {
    if (!files?.length) return;
    const all = [...chosen, ...Array.from(files)];
    setChosen(all);
    setFolders((n) => n + 1);
    setError(null);
    setStep('reading');
    try {
      const r = await readPackage(all);
      setRead(r);
      setPlan(await planImport(session, r.pkg));
      setStep('plan');
    } catch (e) {
      const message = e instanceof Error && e.message === NO_MANIFEST ? NO_MANIFEST : friendlyError(e);
      setError(message);
      setStep(read ? 'plan' : 'choose');
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  const start = async () => {
    if (!read) return;
    setStep('running');
    setError(null);
    try {
      setResult(await runImport(session, read, setProgress));
      setStep('done');
      onImported();
    } catch (e) {
      setError(`${friendlyError(e)} Nothing is lost: press Import again to carry on from where it stopped.`);
      setStep('plan');
    }
  };

  const running = step === 'running' || step === 'reading';
  /** "1 application", "3 applications". */
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (running) return; if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto font-body" data-archive-import>
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-accent">Import past rounds</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            The private package of the rounds before the website&rsquo;s form: unzip its parts, then choose their folders.
          </DialogDescription>
        </DialogHeader>

        {/* A folder, with everything inside it. */}
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          onChange={(ev) => void onChosen(ev.target.files)}
          {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        />

        {error && <p className="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</p>}

        {(step === 'choose' || step === 'reading') && (
          <div className="space-y-3 text-sm">
            <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>Unzip every part of the package on this computer. Each part unzips into a folder of its own; the first part holds the manifest.</li>
              <li>Choose the folder of the first part, then each other part with Add another folder. Or put every part inside one folder and choose that folder.</li>
              <li>Nothing is written until you have read the plan and pressed Import. When the import says it is complete, delete the folders and the ZIP files from this computer.</li>
            </ol>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" className="h-10" disabled={step === 'reading'} onClick={() => input.current?.click()} data-choose-folder>
                {step === 'reading' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : folders ? <FolderPlus className="mr-2 h-4 w-4" /> : <FolderOpen className="mr-2 h-4 w-4" />}
                {step === 'reading' ? 'Reading the package' : folders ? 'Add another folder' : 'Choose a folder'}
              </Button>
              {folders > 0 && step !== 'reading' && (
                <span className="text-xs text-muted-foreground" data-folders-chosen>{n(folders, 'folder', 'folders')} chosen, {n(chosen.length, 'file', 'files')}</span>
              )}
            </div>
          </div>
        )}

        {(step === 'plan' || step === 'running') && plan && read && (
          <div className="space-y-4 text-sm" data-archive-plan>
            <table className="w-full text-left">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-3 font-normal">Round</th>
                  <th className="py-1.5 pr-3 text-right font-normal">Applications</th>
                  <th className="py-1.5 pr-3 text-right font-normal">To add</th>
                  <th className="py-1.5 pr-3 text-right font-normal">Documents to add</th>
                  <th className="py-1.5 font-normal">Kept until</th>
                </tr>
              </thead>
              <tbody>
                {plan.rounds.map((r) => (
                  <tr key={r.key} className="border-t border-separator">
                    <td className="py-1.5 pr-3 text-foreground">{r.label}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.total}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.add}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.files_new}</td>
                    <td className="py-1.5 whitespace-nowrap">{archiveDay(r.keep_until)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>{!planHasWork(plan) ? 'Everything in this package is already kept: the import adds nothing.' : `${n(plan.entries_new, 'application', 'applications')} and ${n(plan.files_new, 'document', 'documents')} will be added; what is already kept is left as it is.`}</li>
              {(plan.names_corrected ?? 0) > 0 && <li>{n(plan.names_corrected ?? 0, 'name', 'names')} of applications already kept will be corrected, each with its evidence (the order of the applicant&rsquo;s own email address), kept beside the application.</li>}
              <li>After the import, the past rounds are checked against the member register: who joined, in which division and under which name. Every value corrected is kept beside its application.</li>
              {plan.applied_again_on_the_website > 0 && <li>{plan.applied_again_on_the_website === 1 ? '1 of these applicants has applied again on the website: Candidates Screening marks them as having applied before.' : `${plan.applied_again_on_the_website} of these applicants have applied again on the website: Candidates Screening marks them as having applied before.`}</li>}
              {plan.joined_from_register > 0 && <li>{plan.joined_from_register === 1 ? '1 applicant of a round whose sheet records no outcome is on that semester’s member register, and is shown as joined.' : `${plan.joined_from_register} applicants of a round whose sheet records no outcome are on that semester’s member register, and are shown as joined.`}</li>}
              {read.missing.length > 0 && <li className="text-destructive" data-docs-missing>{n(read.missing.length, 'document', 'documents')} of the package {read.missing.length === 1 ? 'is' : 'are'} not in the {folders === 1 ? 'folder' : 'folders'} chosen. If the package has other parts, add their folders with Add another folder; otherwise {read.missing.length === 1 ? 'it is' : 'they are'} left out until you import again with {read.missing.length === 1 ? 'it' : 'them'}.</li>}
              {plan.refused > 0 && <li className="text-destructive">{n(plan.refused, 'entry', 'entries')} of the package could not be read and {plan.refused === 1 ? 'is' : 'are'} left out.</li>}
            </ul>
            {step === 'running' && progress && (
              <div className="space-y-1.5" role="status" aria-live="polite">
                <div className="text-muted-foreground">
                  {progress.phase === 'upload' ? `Uploading documents: ${progress.done} of ${progress.total}`
                    : progress.phase === 'save' ? `Saving applications: ${progress.done} of ${progress.total}`
                    : 'Checking against the member register'}
                </div>
                <div className="h-1.5 w-full overflow-hidden bg-muted" aria-hidden="true">
                  <div className="h-full origin-left bg-accent" style={{ transform: `scaleX(${pct / 100})` }} />
                </div>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" className="h-10" disabled={step === 'running'} onClick={() => input.current?.click()} data-add-folder>
                <FolderPlus className="mr-2 h-4 w-4" aria-hidden="true" />Add another folder
              </Button>
              <Button type="button" className="h-10" disabled={step === 'running' || !planHasWork(plan)} onClick={() => void start()} data-start-import>
                {step === 'running' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}Import
              </Button>
            </div>
          </div>
        )}

        {step === 'done' && result && (
          <div className="space-y-3 text-sm" data-archive-done role="status">
            <p className="text-foreground">
              Import complete: {n(result.added, 'application', 'applications')} and {n(result.files_added, 'document', 'documents')} added{result.already ? `, ${result.already} already kept` : ''}{result.renamed ? `, ${n(result.renamed, 'name', 'names')} corrected` : ''}.
            </p>
            {result.check ? (
              <p className="text-muted-foreground" data-import-check>
                Checked against the member register: {n(result.check.matched, 'application is', 'applications are')} linked to a person of the register; {n(result.check.outcomes, 'outcome', 'outcomes')}, {n(result.check.divisions, 'division', 'divisions')} and {n(result.check.names, 'name', 'names')} corrected, each kept beside its application.
              </p>
            ) : (
              <p className="text-muted-foreground">The check against the member register did not run: press Check against the register on Past Rounds.</p>
            )}
            {result.removed > 0 && <p className="text-muted-foreground">{n(result.removed, 'document', 'documents')} left in storage by an earlier import, recorded by no application, {result.removed === 1 ? 'was' : 'were'} deleted.</p>}
            {(result.files_missing > 0 || result.failed.length > 0) && (
              <div className="border border-destructive/40 bg-destructive/5 p-3 text-destructive">
                <p>{n(result.files_missing + result.failed.length, 'document was', 'documents were')} not added. Import again with the same folder to try once more.</p>
                <ul className="mt-1 list-disc pl-5">{[...result.failed, ...result.missing].slice(0, 12).map((m) => <li key={m}>{m}</li>)}</ul>
              </div>
            )}
            {result.refused.length > 0 && <p className="text-destructive">{n(result.refused.length, 'entry', 'entries')} could not be read and {result.refused.length === 1 ? 'was' : 'were'} left out.</p>}
            <p className="text-muted-foreground">Now delete the unzipped folders and the ZIP files from this computer: the documents are kept in the workspace.</p>
            <div className="flex justify-end">
              <Button type="button" className="h-10" onClick={() => { reset(); onOpenChange(false); }}>Close</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default ArchiveImport;
