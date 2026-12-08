import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, ExternalLink, FileText, History, Languages, Loader2, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { friendlyError } from '@/lib/errors';
import { useConfirm } from '@/components/admin/kit/ConfirmDialog';
import { safeLinkedInUrl } from '@/lib/linkedin';
import {
  ARCHIVE_KIND_LABELS, STAGE_LABELS, archiveDay, archiveFileUrl, deleteArchiveEntry, getArchiveEntry, isDue,
  otherLine, outcomeLabel, preferencesLine, removeArchiveFile,
  type ArchiveEntry, type ArchiveFile, type ArchiveNote, type ArchiveOther,
} from '@/lib/application-archive';

// =====================================================================
// ONE EARLIER APPLICATION, READ-ONLY (Step 125).
// ---------------------------------------------------------------------
// Opened from Recruiting > Candidates Screening > Earlier rounds and from
// a candidate's window (Applied before). What the round recorded: the
// applicant's details, the divisions in their order, the outcome, the
// documents (CV, cover letter where one was given, written answer), and
// the reviewers' notes, each with the round it was written in, an
// Italian note shown in English with its original one press away.
//
// Having applied before is read as a positive sign of genuine commitment
// to the Society, and an earlier outcome does not decide a new one
// (Privacy Policy, section 7): the window says so where a reviewer reads.
//
// The President, the Vice President and the association account may also
// remove a document attached by mistake and delete the application (a
// request for deletion, or the end of its four years).
// =====================================================================

function bytes(n: number): string {
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function NoteItem({ note, round }: { note: ArchiveNote; round: string }) {
  const [original, setOriginal] = useState(false);
  return (
    <li className="py-2.5 first:pt-0 last:pb-0" data-archive-note>
      <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide text-muted-foreground">
        <span>{round}</span>
        {note.language === 'it' && (
          <span className="inline-flex items-center gap-1 border border-accent/30 bg-accent/5 px-1.5 py-0.5 text-accent" data-translated>
            <Languages className="h-3 w-3" aria-hidden="true" />Translated from Italian
          </span>
        )}
      </div>
      <p className="text-sm text-foreground">
        {note.link ? (
          <a href={note.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent underline underline-offset-2">
            {note.text}<ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        ) : note.text}
      </p>
      {note.language === 'it' && note.original && (
        <div className="mt-1">
          <button type="button" data-ro className="inline-flex h-11 items-center text-xs text-accent lg:h-auto" aria-expanded={original} onClick={() => setOriginal((v) => !v)}>
            {original ? 'Hide the original' : 'Show the original'}
          </button>
          {original && <p className="mt-1 border-l-2 border-separator pl-3 text-sm italic text-muted-foreground" lang="it">{note.original}</p>}
        </div>
      )}
      {note.edited && <p className="mt-1 text-xs text-muted-foreground">{note.edited}</p>}
    </li>
  );
}

export function ArchiveEntryDialog({ id, onClose, onDeleted, onOpenOther }: {
  id: string | null;
  onClose: () => void;
  /** After a deletion, so the list drops the row. */
  onDeleted?: (id: string) => void;
  /** Open another earlier application of the same person. */
  onOpenOther?: (id: string) => void;
}) {
  const { session } = useAuth();
  const { toast } = useToast();
  const { confirm, dialog } = useConfirm();
  const [data, setData] = useState<{ entry: ArchiveEntry; files: ArchiveFile[]; others: ArchiveOther[]; can_keep: boolean; today: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!id) { setData(null); return; }
    let live = true;
    setLoading(true);
    setData(null);
    getArchiveEntry(session, id)
      .then((r) => { if (live) setData(r); })
      .catch((e) => { if (live) toast({ title: 'The earlier application did not open', description: friendlyError(e), variant: 'destructive' }); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [id, session, toast]);

  const openFile = async (f: ArchiveFile, mode: 'view' | 'download') => {
    // The tab opens inside the press, so no browser blocks it; the
    // five-minute link is put in it as soon as it arrives.
    const tab = mode === 'view' ? window.open('about:blank', '_blank') : null;
    setBusy(f.id);
    try {
      const { url } = await archiveFileUrl(session, f.id, mode);
      if (tab) { tab.opener = null; tab.location.href = url; } else window.location.assign(url);
    } catch (e) {
      tab?.close();
      toast({ title: 'The document did not open', description: friendlyError(e), variant: 'destructive' });
    } finally { setBusy(null); }
  };

  const removeFile = async (f: ArchiveFile) => {
    if (!data) return;
    const ok = await confirm({
      title: 'Remove this document?',
      body: <p>{ARCHIVE_KIND_LABELS[f.kind]} &ldquo;{f.file_name}&rdquo; is deleted from the earlier application of {data.entry.full_name}. Use this for a document attached to the wrong person.</p>,
      action: 'Remove document',
    });
    if (!ok) return;
    setBusy(f.id);
    try {
      await removeArchiveFile(session, f.id);
      setData((d) => (d ? { ...d, files: d.files.filter((x) => x.id !== f.id) } : d));
      toast({ title: 'Document removed' });
    } catch (e) {
      toast({ title: 'The document was not removed', description: friendlyError(e), variant: 'destructive' });
    } finally { setBusy(null); }
  };

  const remove = async () => {
    if (!data) return;
    const ok = await confirm({
      title: 'Delete this earlier application?',
      body: <>
        <p>The {data.entry.round_label} application of {data.entry.full_name} is deleted for good, with its {data.files.length === 1 ? 'document' : `${data.files.length} documents`} and its notes.</p>
        <p>Use this for a request for deletion, or once its four years are over.</p>
      </>,
      action: 'Delete application',
    });
    if (!ok) return;
    setBusy('entry');
    try {
      await deleteArchiveEntry(session, data.entry.id);
      toast({ title: 'Earlier application deleted' });
      onDeleted?.(data.entry.id);
      onClose();
    } catch (e) {
      toast({ title: 'The application was not deleted', description: friendlyError(e), variant: 'destructive' });
    } finally { setBusy(null); }
  };

  const e = data?.entry;
  const linkedin = e?.linkedin_url ? safeLinkedInUrl(e.linkedin_url) : null;
  const facts: Array<[string, string]> = e ? [
    ['Round', e.round_label],
    ['Applied', e.source === 'referral' ? `Referral${e.referred_by ? `, by ${e.referred_by}` : ''}` : `By the online form${e.submitted_at ? `, ${archiveDay(e.submitted_at)}` : ''}`],
    ['Divisions', preferencesLine(e.preferences) || '-'],
    ['Operations', e.operations_interest === true ? 'Also interested' : e.operations_interest === false ? 'Not interested' : '-'],
    ['Year', e.study_year || '-'],
    ['Programme', e.programme || '-'],
    ['Stage reached', e.stage ? STAGE_LABELS[e.stage] ?? e.stage : '-'],
    ['Outcome', outcomeLabel(e)],
    ...(e.communication ? [['Email sent', e.communication] as [string, string]] : []),
    ...(e.details?.also_referred_by ? [['Also referred', typeof e.details.also_referred_by === 'string' ? `By ${e.details.also_referred_by}` : 'Yes'] as [string, string]] : []),
    ...(e.details?.submissions ? [['Form sent', `${e.details.submissions} times`] as [string, string]] : []),
  ] : [];

  return (
    <>
      <Dialog open={!!id} onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto font-body" data-archive-entry>
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-accent">{e?.full_name ?? 'Earlier application'}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {e ? `${e.round_label} · ${e.source === 'referral' ? 'Referral' : 'Online form'}` : 'Reading the round'}
            </DialogDescription>
          </DialogHeader>

          {loading || !data || !e ? (
            <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" /></div>
          ) : (
            <div className="space-y-5 text-sm">
              <p className="flex items-start gap-2 border border-accent/30 bg-accent/5 p-3 text-muted-foreground" role="note" data-archive-promise>
                <History className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>Having applied before is read as a positive sign of genuine commitment to the Society. An earlier outcome does not affect the outcome of a new application.</span>
              </p>

              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                {facts.map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="text-xs uppercase tracking-wider text-muted-foreground">{k}</dt>
                    <dd className="text-foreground">{v}</dd>
                  </div>
                ))}
                {(e.email || linkedin || e.bocconi_id) && (
                  <div className="min-w-0 sm:col-span-2">
                    <dt className="text-xs uppercase tracking-wider text-muted-foreground">Contact</dt>
                    <dd className="flex flex-wrap gap-x-4 gap-y-1 text-foreground">
                      {e.email && <span className="break-all">{e.email}</span>}
                      {e.bocconi_id && <span>Bocconi ID {e.bocconi_id}</span>}
                      {linkedin && <a href={linkedin} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">LinkedIn</a>}
                    </dd>
                  </div>
                )}
              </dl>

              <section aria-labelledby="archive-docs">
                <h3 id="archive-docs" className="mb-2 font-serif text-xs uppercase tracking-wider text-accent">Documents</h3>
                {data.files.length === 0 ? (
                  <p className="text-muted-foreground">No document was kept for this application.</p>
                ) : (
                  <ul className="divide-y divide-separator border border-separator" data-archive-files>
                    {data.files.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <div className="text-foreground">{ARCHIVE_KIND_LABELS[f.kind]}</div>
                          <div className="truncate text-xs text-muted-foreground" title={f.file_name}>{f.file_name} · {bytes(f.size_bytes)}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button type="button" data-ro variant="outline" size="sm" className="h-11 lg:h-8" disabled={busy === f.id} onClick={() => void openFile(f, 'view')}>
                            {busy === f.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}<span className="ml-1.5">Open</span>
                          </Button>
                          <Button type="button" data-ro variant="ghost" size="sm" className="h-11 w-11 p-0 lg:h-8 lg:w-8" disabled={busy === f.id} onClick={() => void openFile(f, 'download')} aria-label={`Download the ${ARCHIVE_KIND_LABELS[f.kind].toLowerCase()}`}>
                            <Download className="h-4 w-4" />
                          </Button>
                          {data.can_keep && (
                            <Button type="button" variant="ghost" size="sm" className="h-11 w-11 p-0 text-muted-foreground hover:text-destructive lg:h-8 lg:w-8" disabled={busy === f.id} onClick={() => void removeFile(f)} aria-label={`Remove the ${ARCHIVE_KIND_LABELS[f.kind].toLowerCase()}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-labelledby="archive-notes">
                <h3 id="archive-notes" className="mb-2 font-serif text-xs uppercase tracking-wider text-accent">Reviewers&rsquo; notes</h3>
                {e.notes.length === 0 ? (
                  <p className="text-muted-foreground">No note was written in this round.</p>
                ) : (
                  <ul className="divide-y divide-separator">{e.notes.map((n, i) => <NoteItem key={i} note={n} round={e.round_label} />)}</ul>
                )}
              </section>

              {data.others.length > 0 && (
                <section aria-labelledby="archive-others">
                  <h3 id="archive-others" className="mb-2 font-serif text-xs uppercase tracking-wider text-accent">The same person&rsquo;s other applications</h3>
                  <ul className="space-y-1" data-archive-others>
                    {data.others.map((o) => (
                      <li key={`${o.kind}:${o.id}`} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-foreground">{otherLine(o)}</span>
                        {o.kind === 'archive' && onOpenOther && (
                          <Button type="button" data-ro variant="outline" size="sm" className="h-11 lg:h-8" onClick={() => onOpenOther(o.id)}>
                            Open<span className="sr-only"> the {o.round} application</span>
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator pt-3 text-xs text-muted-foreground">
                <span data-keep-until>
                  {isDue(e.keep_until, data.today)
                    ? `Its four years ended on ${archiveDay(e.keep_until)}: due for deletion.`
                    : `Kept until ${archiveDay(e.keep_until)} (Privacy Policy, section 15).`}
                </span>
                {data.can_keep && (
                  <Button type="button" variant="outline" size="sm" className="h-11 border-destructive/40 text-destructive hover:bg-destructive hover:text-destructive-foreground lg:h-8" disabled={busy === 'entry'} onClick={() => void remove()}>
                    {busy === 'entry' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}<span className="ml-1.5">Delete application</span>
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {dialog}
    </>
  );
}

export default ArchiveEntryDialog;
