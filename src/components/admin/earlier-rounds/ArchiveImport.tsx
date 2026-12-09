import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CheckCircle2, FolderOpen, FolderPlus, Loader2, Upload } from 'lucide-react';
import { useLatestSession } from '@/hooks/use-latest-session';
import { friendlyError } from '@/lib/errors';
import {
  archiveDay, partRows, planHasWork, planImport, readPackage, replaceCount, runImport, ARCHIVE_OLD_EDITION, NO_MANIFEST,
  type ArchivePlan, type ImportProgress, type ImportResult, type ReadPackage,
} from '@/lib/application-archive';

// =====================================================================
// IMPORT PAST ROUNDS (Steps 125, 125b and 125c), for the President, the
// Vice President and the association account, on a computer.
// ---------------------------------------------------------------------
// The package prepared from the round sheets comes in parts, and since
// Step 125c every part carries the whole manifest: a part is imported on
// its own, in any order, as often as wanted, or several together (Add
// another folder). Before anything is written the server says what would
// happen, part by part; then every document of the folders chosen is
// checked against its checksum, uploaded through a one-time link, the
// applications are saved, and the past rounds are checked against the
// member register. A document of a part not chosen is never a failure:
// it waits for its part. Nothing is ever added twice, an earlier copy the
// package no longer lists is removed once the package's own copy of it is
// kept (never before), and nothing deleted on request or removed by hand
// comes back.
// =====================================================================

type Step = 'choose' | 'reading' | 'plan' | 'running' | 'done';

/** "1 application", "3 applications". */
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** "part 2", "parts 2 and 3", "parts 1, 2 and 3". */
function partsLine(parts: number[]): string {
  if (!parts.length) return 'no part';
  if (parts.length === 1) return `part ${parts[0]}`;
  return `parts ${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export function ArchiveImport({ open, onOpenChange, onImported }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  // Step 126: every call of a long import signed with the token of that moment.
  const { sessionRef } = useLatestSession();
  const session = () => sessionRef.current;
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('choose');
  const [read, setRead] = useState<ReadPackage | null>(null);
  const [plan, setPlan] = useState<ArchivePlan | null>(null);
  const [after, setAfter] = useState<ArchivePlan | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Every folder chosen so far, read together (one part, or several).
  const [chosen, setChosen] = useState<File[]>([]);
  const [folders, setFolders] = useState(0);

  const reset = () => {
    setStep('choose'); setRead(null); setPlan(null); setAfter(null); setProgress(null); setResult(null); setError(null); setChosen([]); setFolders(0);
  };

  const onChosen = async (files: FileList | null) => {
    if (!files?.length) return;
    const all = [...chosen, ...Array.from(files)];
    setChosen(all);
    setFolders((k) => k + 1);
    setError(null);
    setStep('reading');
    try {
      const r = await readPackage(all);
      setRead(r);
      setPlan(await planImport(session, r.pkg));
      setStep('plan');
    } catch (e) {
      const message = e instanceof Error && (e.message === NO_MANIFEST || e.message === ARCHIVE_OLD_EDITION) ? e.message : friendlyError(e);
      setError(message);
      // A folder that could not be read is not kept among those chosen.
      setChosen((list) => list.slice(0, list.length - files.length));
      setFolders((k) => Math.max(0, k - 1));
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
      const r = await runImport(session, read, setProgress);
      setResult(r);
      // Where the package stands now, part by part.
      try { setAfter(await planImport(session, read.pkg)); } catch { setAfter(null); }
      setStep('done');
      onImported();
    } catch (e) {
      setError(`${friendlyError(e)} Nothing is lost and nothing is added twice: press Import again to carry on from where it stopped.`);
      setStep('plan');
    }
  };

  /** Back to the start, for another part: the folder picker opens inside the press, as browsers require. */
  const another = () => { reset(); input.current?.click(); };

  const running = step === 'running' || step === 'reading';
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const rows = plan && read ? partRows(plan, read) : [];
  const rowsAfter = after && read ? partRows(after, read) : [];
  const notChosen = rows.filter((p) => !p.chosen && !p.complete).map((p) => p.part);
  const toAddChosen = rows.filter((p) => p.chosen).reduce((s, p) => s + p.to_add, 0);
  const stillToImport = rowsAfter.filter((p) => !p.complete);
  const replacing = plan && read ? replaceCount(plan, read) : 0;
  const unlisted = plan?.unlisted ?? 0;
  const kept = plan ? plan.entries - plan.entries_new - (plan.deleted ?? 0) : 0;

  const PartsTable = ({ list, label }: { list: typeof rows; label: string }) => (
    <table className="w-full text-left" aria-label={label} data-parts-table>
      <thead className="text-xs uppercase tracking-wider text-muted-foreground">
        <tr>
          <th className="py-1.5 pr-3 font-normal">Part</th>
          <th className="py-1.5 pr-3 text-right font-normal">Documents</th>
          <th className="py-1.5 pr-3 text-right font-normal">Kept</th>
          <th className="py-1.5 pr-3 text-right font-normal">To add</th>
          <th className="py-1.5 font-normal">Status</th>
        </tr>
      </thead>
      <tbody>
        {list.map((p) => (
          <tr key={p.part} className="border-t border-separator" data-part-row={p.part}>
            <td className="py-1.5 pr-3 text-foreground">Part {p.part}</td>
            <td className="py-1.5 pr-3 text-right tabular-nums">{p.total}</td>
            <td className="py-1.5 pr-3 text-right tabular-nums">{p.kept}</td>
            <td className="py-1.5 pr-3 text-right tabular-nums">{p.to_add}</td>
            <td className="py-1.5">
              {p.complete
                ? <span className="inline-flex items-center gap-1 text-foreground"><CheckCircle2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />Complete</span>
                : p.chosen ? <span className="text-foreground">Chosen</span>
                : <span className="text-muted-foreground">Not chosen yet</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (running) return; if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto font-body" data-archive-import>
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-accent">Import past rounds</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            The private package of the rounds before the website&rsquo;s form. Each of its parts can be imported on its own, in any order.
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
              <li>Unzip the parts of the package (the newest is edition 126b, part 5). Each part unzips into a folder of its own, and each carries everything needed to import it.</li>
              <li>Choose the folder of one part, or of several with Add another folder. Nothing is written until you have read the plan and pressed Import.</li>
              <li>Import the other parts the same way, now or later, in any order. Nothing is ever added twice.</li>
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
            <p className="text-foreground" data-parts-chosen>
              Edition {read.pkg.edition ?? '125'}, in {n(read.partCount, 'part', 'parts')}. Chosen: {read.partsChosen.length === read.partCount ? 'every part' : partsLine(read.partsChosen)}.
            </p>
            <PartsTable list={rows} label="The parts of the package" />
            <table className="w-full text-left" aria-label="The rounds of the package">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-3 font-normal">Round</th>
                  <th className="py-1.5 pr-3 text-right font-normal">Applications</th>
                  <th className="py-1.5 pr-3 text-right font-normal">To add</th>
                  <th className="py-1.5 font-normal">Kept until</th>
                </tr>
              </thead>
              <tbody>
                {plan.rounds.map((r) => (
                  <tr key={r.key} className="border-t border-separator">
                    <td className="py-1.5 pr-3 text-foreground">{r.label}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.total}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.add}</td>
                    <td className="whitespace-nowrap py-1.5">{archiveDay(r.keep_until)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>{plan.entries_new === 0 ? `Every application of the package is already kept (${kept}); none is added twice.` : `${n(plan.entries_new, 'application', 'applications')} will be added; the ${kept} already kept are left as they are.`}</li>
              <li>{toAddChosen === 0 ? 'Every document of the folders chosen is already kept.' : `${n(toAddChosen, 'document', 'documents')} of the folders chosen will be added, each checked against its checksum.`}</li>
              {notChosen.length > 0 && <li data-parts-waiting>The documents of {partsLine(notChosen)} wait for {notChosen.length === 1 ? 'that part' : 'those parts'}: add {notChosen.length === 1 ? 'its folder' : 'their folders'} now with Add another folder, or import {notChosen.length === 1 ? 'it' : 'them'} later, in any order. Nothing is added twice.</li>}
              {(plan.attached_new ?? 0) > 0 && <li data-attached-line>What each applicant attached to the form is recorded for {n(plan.attached_new ?? 0, 'application', 'applications')} already kept, so that a document attached but no longer available is flagged in its window.</li>}
              {plan.older_edition && <li data-older-edition>This is an earlier edition ({read.pkg.edition ?? '125'}): it adds only what is missing and changes nothing a newer edition wrote. The corrections of the newest edition come with its own part.</li>}
              {(plan.names_corrected ?? 0) > 0 && <li>{n(plan.names_corrected ?? 0, 'name', 'names')} of applications already kept will be corrected, each with its evidence (the applicant&rsquo;s own email address or referral email), kept beside the application.</li>}
              {(plan.completed_new ?? 0) > 0 && <li data-completed-line>{n(plan.completed_new ?? 0, 'detail', 'details')} of applications already kept will be completed from the referral emails (the address, the Bocconi ID, the year and programme, the referee&rsquo;s full name, the day it was sent), each with its evidence, kept beside the application.</li>}
              {(plan.complete_skipped ?? 0) > 0 && <li>{n(plan.complete_skipped ?? 0, 'detail', 'details')} changed since the package was prepared {plan.complete_skipped === 1 ? 'is' : 'are'} left as {plan.complete_skipped === 1 ? 'it is' : 'they are'}.</li>}
              {(plan.detach_new ?? 0) > 0 && <li data-detach-line>{n(plan.detach_new ?? 0, 'document', 'documents')} attached to the wrong application will be taken off it, {plan.detach_new === 1 ? 'its record' : 'their records'} saved in the backup first, and never attached there again; the right application keeps {plan.detach_new === 1 ? 'it' : 'them'}.</li>}
              {replacing > 0 && <li data-replace-line>{n(replacing, 'earlier copy', 'earlier copies')} of {replacing === 1 ? 'a document' : 'documents'} (a Word file the package now gives as PDF) will be removed as the PDF of {replacing === 1 ? 'it' : 'each'} is kept, so that each document is kept once and never missing in between; {replacing === 1 ? 'its record is' : 'their records are'} saved in the backup first.</li>}
              {unlisted > 0 && <li data-unlisted-line>{n(unlisted, 'document', 'documents')} kept from an earlier import {unlisted === 1 ? 'has' : 'have'} no copy in this package: {unlisted === 1 ? 'it is' : 'they are'} left as {unlisted === 1 ? 'it is' : 'they are'}.</li>}
              {(plan.deleted ?? 0) > 0 && <li>{n(plan.deleted ?? 0, 'application', 'applications')} deleted on request {plan.deleted === 1 ? 'stays' : 'stay'} deleted: the import leaves {plan.deleted === 1 ? 'it' : 'them'} out for good.</li>}
              {plan.applied_again_on_the_website > 0 && <li>{plan.applied_again_on_the_website === 1 ? '1 of these applicants has applied again on the website: Candidates Screening marks them as having applied before.' : `${plan.applied_again_on_the_website} of these applicants have applied again on the website: Candidates Screening marks them as having applied before.`}</li>}
              <li>After the import, the past rounds are checked against the member register: who joined, in which division and under which name. Every value corrected is kept beside its application.</li>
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
              <Button type="button" className="h-10" disabled={step === 'running' || !planHasWork(plan, read)} onClick={() => void start()} data-start-import>
                {step === 'running' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}Import
              </Button>
            </div>
          </div>
        )}

        {step === 'done' && result && (
          <div className="space-y-3 text-sm" data-archive-done role="status">
            <p className="text-foreground">
              Import complete: {n(result.added, 'application', 'applications')} and {n(result.files_added, 'document', 'documents')} added{result.already ? `, ${result.already} already kept` : ''}{result.renamed ? `, ${n(result.renamed, 'name', 'names')} corrected` : ''}{result.replaced ? `, ${n(result.replaced, 'earlier copy', 'earlier copies')} removed` : ''}{result.attached ? `, what was attached recorded for ${n(result.attached, 'application', 'applications')}` : ''}{result.completed ? `, ${n(result.completed, 'detail', 'details')} completed from the referral emails` : ''}{result.detached ? `, ${n(result.detached, 'document', 'documents')} taken off the wrong application` : ''}.
            </p>
            {rowsAfter.length > 0 && <PartsTable list={rowsAfter} label="Where the package stands" />}
            {rowsAfter.length > 0 && (stillToImport.length === 0 ? (
              <p className="flex items-start gap-2 text-foreground" data-package-complete>
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>Every application and every document of the package is now kept, each once. You can delete the unzipped folders and the ZIP files from this computer.</span>
              </p>
            ) : (
              <p className="text-foreground" data-still-to-import>
                Still to import: {stillToImport.map((p) => `part ${p.part} (${n(p.to_add, 'document', 'documents')})`).join(' and ')}. Choose {stillToImport.length === 1 ? 'its folder' : 'their folders'} with Import another part, now or later, in any order; nothing already kept is added again.
              </p>
            ))}
            {result.check ? (
              <p className="text-muted-foreground" data-import-check>
                Checked against the member register: {n(result.check.matched, 'application is', 'applications are')} linked to a person of the register; {n(result.check.outcomes, 'outcome', 'outcomes')}, {n(result.check.divisions, 'division', 'divisions')} and {n(result.check.names, 'name', 'names')} corrected, each kept beside its application.
              </p>
            ) : (
              <p className="text-muted-foreground">The check against the member register did not run: press Check against the register on Past Rounds.</p>
            )}
            {result.removed > 0 && <p className="text-muted-foreground">{n(result.removed, 'document', 'documents')} left in storage by an earlier import, recorded by no application, {result.removed === 1 ? 'was' : 'were'} deleted.</p>}
            {result.refused_deleted > 0 && <p className="text-muted-foreground">{n(result.refused_deleted, 'application', 'applications')} deleted on request {result.refused_deleted === 1 ? 'was' : 'were'} left out, as {result.refused_deleted === 1 ? 'it stays' : 'they stay'} deleted.</p>}
            {result.failed.length > 0 && (
              <div className="border border-destructive/40 bg-destructive/5 p-3 text-destructive" data-import-failed>
                <p>{n(result.failed.length, 'document of the folders chosen was', 'documents of the folders chosen were')} not added. Import the same {folders === 1 ? 'folder' : 'folders'} again to try once more: what is already kept is left as it is.</p>
                <ul className="mt-1 list-disc pl-5">{result.failed.slice(0, 12).map((m) => <li key={m}>{m}</li>)}</ul>
              </div>
            )}
            {result.refused.length > 0 && <p className="text-destructive">{n(result.refused.length, 'entry', 'entries')} could not be read and {result.refused.length === 1 ? 'was' : 'were'} left out.</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {stillToImport.length > 0 && (
                <Button type="button" variant="outline" className="h-10" onClick={another} data-import-another>
                  <FolderOpen className="mr-2 h-4 w-4" aria-hidden="true" />Import another part
                </Button>
              )}
              <Button type="button" className="h-10" onClick={() => { reset(); onOpenChange(false); }}>Close</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default ArchiveImport;
