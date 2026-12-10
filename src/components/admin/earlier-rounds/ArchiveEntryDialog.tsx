import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronLeft, ChevronRight, Download, Eraser, ExternalLink, FileX, History, IdCard, Languages, Loader2, MessageSquare, Trash2, UserX } from 'lucide-react';
import { useLatestSession } from '@/hooks/use-latest-session';
import { useToast } from '@/hooks/use-toast';
import { friendlyError } from '@/lib/errors';
import { useConfirm } from '@/components/admin/kit/ConfirmDialog';
import { safeLinkedInUrl } from '@/lib/linkedin';
import linkedinIcon from '@/assets/linkedin-icon.png';
import { statusBadgeClass } from '@/lib/applications-api';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { ControlCard } from '@/components/admin/recruiting/CandidateStatusControl';
import { Info } from '@/components/admin/recruiting/CandidateProfile';
import { PersonRecordDialog, type PersonRecordTarget } from '@/components/admin/PersonRecord';
import { EraseOnRequestDialog, type EraseTarget } from '@/components/admin/earlier-rounds/EraseOnRequest';
import {
  ARCHIVE_FILE_KIND_LABELS, ARCHIVE_KINDS, STAGE_LABELS, archiveDay, archiveFileName, archiveFileUrl, archiveStatus, attachedLine, choiceName,
  documentPanes, getArchiveEntry, isDue, otherLine, registerLine, removeArchiveFile, roundOrdinal, studyYearLabel, unlinkArchiveEntry,
  type ArchiveCorrection, type ArchiveDetail, type ArchiveFile, type ArchiveFileKind, type ArchiveKind, type ArchiveNote,
} from '@/lib/application-archive';

// =====================================================================
// ONE APPLICATION OF A PAST ROUND, READ-ONLY (Steps 125 and 125b).
// ---------------------------------------------------------------------
// Opened from Recruiting > Past Rounds and from a candidate's window in
// Candidates Screening (Applied before). Drawn like the candidate's
// window: who they are at a glance (programme, year, LinkedIn, the
// divisions asked for), the rest under Show more details; the outcome and
// what the member register says, side by side; the values corrected from
// the evidence, each with its evidence; the same person's other
// applications; the reviewers' notes, an Italian note in English with its
// original one press away; and the documents in the two panes beside
// them, the CV and the written answer (or the cover letter), each saved
// under the name Candidates Screening gives a document. Since Step 126b
// the panes hold every document the application keeps: the CVs in the
// middle, the written answers, cover letters and the email a referral was
// sent as on the right, one press apart; and the facts the referral emails
// completed are listed with the corrections, each with its evidence.
//
// Having applied before is read as a positive sign of genuine commitment
// to the Society, and an earlier outcome does not decide a new one
// (Privacy Policy, section 7): the window says so where a reviewer reads.
//
// The President, the Vice President and the association account may also
// say a link to the register is wrong (Not the same person) and remove a
// document attached by mistake. Since Step 127 the window has no Delete:
// an application is erased only on its person's request, with the date the
// request was received (Erase on request), from the person file, or here
// for an applicant who never joined and so has no person file. Since Step 126 they open the
// person file of an application linked to its person (Open the person
// file, beside the code too): every application, the referral, the
// documents, the career, the reports and the company now, in one record.
// The person file opens above this window, which stays where it was.
// =====================================================================

const FIELD_LABELS: Record<ArchiveCorrection['field'], string> = {
  full_name: 'Name', outcome: 'Outcome', accepted_in: 'Division',
  // Step 126b: the facts the referral emails complete, and a document taken off.
  email: 'Email', bocconi_id: 'Bocconi ID', study_year: 'Academic year', programme: 'Programme', referred_by: 'Referred by',
  submitted_at: 'Applied on', linkedin_url: 'LinkedIn', also_referred_by: 'Also referred by', document: 'Document',
};
const DOWNLOAD_LABELS: Record<ArchiveFileKind, string> = { cv: 'Download CV', answer: 'Download written answer', cover_letter: 'Download cover letter', email: 'Download email' };
const PANE_TITLES: Record<ArchiveFileKind, string> = { cv: 'CV preview', answer: 'Submitted work preview', cover_letter: 'Cover letter preview', email: 'Email preview' };
const OUTCOME_WORDS: Record<string, string> = { accepted: 'Accepted', rejected: 'Rejected', on_hold: 'On hold' };

function correctionValue(c: ArchiveCorrection, v: string | null): string {
  if (!v) return 'not recorded';
  if (c.field === 'outcome') return OUTCOME_WORDS[v] ?? v;
  if (c.field === 'accepted_in') return choiceName(v);
  if (c.field === 'submitted_at') return archiveDay(v) || v;
  if (c.field === 'study_year') return studyYearLabel(v) || v;
  return v;
}

/** One correction in a sentence: a value that became another, a fact added, or a document taken off. */
function correctionSentence(c: ArchiveCorrection): string {
  const label = FIELD_LABELS[c.field] ?? c.field;
  if (c.field === 'document') return `Document \u201c${c.old_value ?? 'document'}\u201d taken off this application.`;
  if (!c.old_value) return `${label}: \u201c${correctionValue(c, c.new_value)}\u201d added.`;
  if (!c.new_value) return `${label}: \u201c${correctionValue(c, c.old_value)}\u201d removed.`;
  return `${label}: \u201c${correctionValue(c, c.old_value)}\u201d became \u201c${correctionValue(c, c.new_value)}\u201d.`;
}

const extOf = (name: string) => (name.split('.').pop() ?? 'pdf').toLowerCase();

/** One note of the round's sheet, as a card of the notes thread. */
function NoteItem({ note, round }: { note: ArchiveNote; round: string }) {
  const [original, setOriginal] = useState(false);
  return (
    <div className="border border-separator bg-background p-2.5" data-archive-note>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-foreground">{round} reviewers</span>
        {note.language === 'it' && (
          <span className="inline-flex items-center gap-1 text-[11px] text-accent" data-translated>
            <Languages className="h-3 w-3" aria-hidden="true" />Translated from Italian
          </span>
        )}
      </div>
      <div className="whitespace-pre-wrap break-words text-sm text-foreground">
        {note.link ? (
          <a href={note.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent underline underline-offset-2" data-ro>
            {note.text}<ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        ) : note.text}
      </div>
      {note.language === 'it' && note.original && (
        <div className="mt-1">
          <button type="button" data-ro className="inline-flex h-11 items-center text-xs text-accent lg:h-auto" aria-expanded={original} onClick={() => setOriginal((v) => !v)}>
            {original ? 'Hide the original' : 'Show the original'}
          </button>
          {original && <p className="mt-1 border-l-2 border-separator pl-3 text-sm italic text-muted-foreground" lang="it">{note.original}</p>}
        </div>
      )}
      {note.edited && <p className="mt-1 text-xs text-muted-foreground">{note.edited}</p>}
    </div>
  );
}

/** A document pane, as Candidates Screening's: the preview, then the download under it. */
function DocumentPane({ title, file, url, loading, empty, savesAs, busy, onDownload, onRemove, switcher }: {
  title: string;
  file: ArchiveFile | null;
  url: string | null;
  loading: boolean;
  empty: string;
  savesAs: string;
  busy: boolean;
  onDownload: () => void;
  onRemove?: () => void;
  switcher?: React.ReactNode;
}) {
  const pdf = file?.content_type === 'application/pdf';
  return (
    <div className="min-h-[400px]" data-archive-pane>
      <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">{title}</div>
        {switcher}
      </div>
      {file && pdf && url ? (
        <iframe title={title} src={url} className="h-[72vh] w-full border border-separator" />
      ) : (
        <div className="flex h-[72vh] items-center justify-center border border-separator px-6 text-center text-sm text-muted-foreground">
          {loading && file && pdf
            ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Preparing preview</span>
            : file && !pdf ? 'A Word document cannot be shown here: download it to read it.'
            : file ? 'The preview did not load: download the document to read it.'
            : empty}
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex shrink-0 items-center gap-1">
          <Button data-ro variant="outline" size="sm" onClick={onDownload} disabled={!file || busy}>
            {busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving</> : <><Download className="mr-2 h-4 w-4" />{file ? DOWNLOAD_LABELS[file.kind] : 'Download'}</>}
          </Button>
          {onRemove && file && (
            <Button type="button" variant="ghost" size="sm" className="h-11 w-11 p-0 text-muted-foreground hover:text-destructive lg:h-8 lg:w-8" disabled={busy} onClick={onRemove} aria-label={`Remove the ${ARCHIVE_FILE_KIND_LABELS[file.kind].toLowerCase()}`}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
        {file && <span className="truncate text-[11px] text-muted-foreground" title={savesAs}>{savesAs}</span>}
      </div>
    </div>
  );
}

/** The documents of one pane, one press apart (Step 126b): "Written answer", "Cover letter", "Email", "Email 2". */
function PaneSwitch({ docs, shown, onShow, label }: {
  docs: Array<{ file: ArchiveFile; label: string }>;
  shown: string | null;
  onShow: (id: string) => void;
  label: string;
}) {
  return (
    <div className="inline-flex max-w-full flex-wrap border border-separator text-xs" role="group" aria-label={label} data-archive-switch>
      {docs.map((d) => (
        <button key={d.file.id} type="button" data-ro aria-pressed={shown === d.file.id} onClick={() => onShow(d.file.id)} title={d.file.file_name}
          className={`h-11 px-2.5 lg:h-8 ${shown === d.file.id ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-accent'}`}>
          {d.label}
        </button>
      ))}
    </div>
  );
}

export function ArchiveEntryDialog({ id, onClose, onDeleted, onOpenOther, sequence, onChanged }: {
  id: string | null;
  onClose: () => void;
  /** After a deletion, so the list drops the row. */
  onDeleted?: (id: string) => void;
  /** Open another earlier application of the same person. */
  onOpenOther?: (id: string) => void;
  /** The applications shown on the page, for the arrows beside the name. */
  sequence?: Array<{ id: string; name: string }>;
  /** After "Not the same person", so the list reads the application again. */
  onChanged?: () => void;
}) {
  // Step 126: opened once per application, never again at a token renewal.
  const { sessionRef, userId } = useLatestSession();
  const { toast } = useToast();
  const { confirm, dialog } = useConfirm();
  const [data, setData] = useState<ArchiveDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [personOf, setPersonOf] = useState<PersonRecordTarget | null>(null);
  // Step 127: an applicant with no person file is erased on request from here.
  const [erasing, setErasing] = useState<EraseTarget | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [signing, setSigning] = useState(false);
  // Step 126b: the document shown in each pane, by its id (the first of each pane until one is chosen).
  const [midId, setMidId] = useState<string | null>(null);
  const [rightId, setRightId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!id) { setData(null); setUrls({}); return; }
    let live = true;
    setLoading(true);
    setData(null);
    setUrls({});
    setMoreOpen(false);
    setMidId(null);
    setRightId(null);
    getArchiveEntry(sessionRef.current, id)
      .then((r) => {
        if (!live) return;
        setData(r);
      })
      .catch((e) => { if (live) toast({ title: 'The earlier application did not open', description: friendlyError(e), variant: 'destructive' }); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [id, userId, sessionRef, toast, reload]);

  // Every document the application keeps (Step 126b): the CVs in the
  // middle pane, the others on the right, each with its label and number.
  const panes = useMemo(() => documentPanes(data?.files ?? []), [data?.files]);
  const midDoc = panes.middle.find((d) => d.file.id === midId) ?? panes.middle[0] ?? null;
  const rightDoc = panes.right.find((d) => d.file.id === rightId) ?? panes.right[0] ?? null;
  const cv = midDoc?.file ?? null;
  const rightFile = rightDoc?.file ?? null;
  const numberOf = (f: ArchiveFile) => [...panes.middle, ...panes.right].find((d) => d.file.id === f.id)?.n ?? 1;

  // The previews: a five-minute link for each PDF shown, asked for as the
  // pane needs it (the CV and the document on the right).
  useEffect(() => {
    const wanted = [cv, rightFile].filter((f): f is ArchiveFile => !!f && f.content_type === 'application/pdf' && !urls[f.id]);
    if (!wanted.length) return;
    let live = true;
    setSigning(true);
    Promise.all(wanted.map((f) => archiveFileUrl(sessionRef.current, f.id, 'view').then((r) => [f.id, r.url] as const).catch(() => null)))
      .then((pairs) => {
        if (!live) return;
        setUrls((u) => ({ ...u, ...Object.fromEntries(pairs.filter((p): p is readonly [string, string] => !!p)) }));
      })
      .finally(() => { if (live) setSigning(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cv?.id, rightFile?.id, userId]);

  const download = async (f: ArchiveFile) => {
    if (!data || busy) return;
    setBusy(f.id);
    let objectUrl: string | null = null;
    try {
      const { url } = await archiveFileUrl(sessionRef.current, f.id, 'download');
      const res = await fetch(url);
      if (!res.ok) throw new Error('The document could not be fetched.');
      objectUrl = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = archiveFileName(data.entry.full_name, f.kind, extOf(f.file_name), numberOf(f));
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      toast({ title: 'The document was not saved', description: friendlyError(e), variant: 'destructive' });
    } finally {
      if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl as string), 10_000);
      setBusy(null);
    }
  };

  const removeFile = async (f: ArchiveFile) => {
    if (!data) return;
    const ok = await confirm({
      title: 'Remove this document?',
      body: <p>{ARCHIVE_FILE_KIND_LABELS[f.kind]} &ldquo;{f.file_name}&rdquo; is deleted from the earlier application of {data.entry.full_name}. Use this for a document attached to the wrong person.</p>,
      action: 'Remove document',
    });
    if (!ok) return;
    setBusy(f.id);
    try {
      await removeArchiveFile(sessionRef.current, f.id);
      setData((d) => (d ? { ...d, files: d.files.filter((x) => x.id !== f.id) } : d));
      toast({ title: 'Document removed' });
    } catch (e) {
      toast({ title: 'The document was not removed', description: friendlyError(e), variant: 'destructive' });
    } finally { setBusy(null); }
  };

  const unlink = async () => {
    if (!data) return;
    const e = data.entry;
    const ok = await confirm({
      title: 'Not the same person?',
      body: <>
        <p>The {e.round_label} application of {e.full_name} was linked to a person of the member register by the check against the register.</p>
        <p>Every value the check changed on this application (name, outcome, division) is put back, the changes stay listed as put back, and the check will never link the two again.</p>
      </>,
      action: 'Not the same person',
    });
    if (!ok) return;
    setBusy('unlink');
    try {
      const r = await unlinkArchiveEntry(sessionRef.current, e.id);
      toast({ title: 'Kept apart from the register', description: r.restored ? `${r.restored} ${r.restored === 1 ? 'value was' : 'values were'} put back.` : undefined });
      setReload((n) => n + 1);
      onChanged?.();
    } catch (err) {
      toast({ title: 'Nothing was changed', description: friendlyError(err), variant: 'destructive' });
    } finally { setBusy(null); }
  };

  const index = useMemo(() => (sequence && id ? sequence.findIndex((s) => s.id === id) : -1), [sequence, id]);
  const prev = index > 0 ? sequence![index - 1] : null;
  const next = index >= 0 && sequence && index < sequence.length - 1 ? sequence[index + 1] : null;

  const e = data?.entry;
  const linkedIn = e?.linkedin_url ? safeLinkedInUrl(e.linkedin_url) : null;
  const status = e ? archiveStatus(e) : null;
  const own = e ? roundOrdinal(e.round_key) : 0;
  const others = data?.others ?? [];
  const before = others.filter((o) => o.kind === 'archive' && o.sort < own).length;
  const after = others.length - before;
  const notes = e?.notes ?? [];
  const register = e ? registerLine(e) : null;
  // Step 126: a document attached to the form but not in the archive, and why.
  const lost = e ? ARCHIVE_KINDS.flatMap((k) => {
    if (data?.files.some((f) => f.kind === k)) return [];
    const line = attachedLine(k, e.attached?.[k]);
    return line ? [{ kind: k, line }] : [];
  }) : [];
  const lostLine = (kinds: ArchiveKind[]) => lost.filter((l) => kinds.includes(l.kind)).map((l) => l.line).join(' ');

  return (
    <>
      <Dialog open={!!id} onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-h-[94vh] w-[96vw] max-w-[96vw] overflow-y-auto font-body" data-archive-entry>
          <DialogHeader>
            <div className="flex items-center gap-3 pr-10">
              <DialogTitle className="min-w-0 truncate font-serif text-2xl">{e?.full_name ?? 'Earlier application'}</DialogTitle>
              {sequence && sequence.length > 1 && index >= 0 && onOpenOther && (
                <div className="ml-auto flex shrink-0 items-center gap-1">
                  <Button type="button" data-ro variant="outline" size="icon" className="h-8 w-8" disabled={!prev} onClick={() => prev && onOpenOther(prev.id)} title={prev ? `Previous: ${prev.name}` : 'This is the first application'} aria-label="Previous application">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="whitespace-nowrap px-1 text-xs tabular-nums text-muted-foreground">{index + 1} of {sequence.length}</span>
                  <Button type="button" data-ro variant="outline" size="icon" className="h-8 w-8" disabled={!next} onClick={() => next && onOpenOther(next.id)} title={next ? `Next: ${next.name}` : 'This is the last application'} aria-label="Next application">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
            <DialogDescription className="text-sm text-muted-foreground">
              {e ? `${e.round_label} · ${e.source === 'referral' ? `Referral${e.referred_by ? `, by ${e.referred_by}` : ''}` : 'Online form'}` : 'Reading the round'}
            </DialogDescription>
          </DialogHeader>

          {loading || !data || !e || !status ? <WorkspaceLoader inline /> : (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              {/* Left: who they are, what became of the application, the notes. */}
              <div className="space-y-5">
                <div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                    <Info label="Programme" value={e.programme || '-'} />
                    <Info label="Academic year" value={studyYearLabel(e.study_year) || '-'} />
                    <div>
                      <div className="text-xs uppercase tracking-wider text-muted-foreground">LinkedIn</div>
                      {linkedIn ? (
                        <a href={linkedIn} target="_blank" rel="noopener noreferrer" title={`Open ${e.full_name}'s LinkedIn profile`} aria-label={`Open ${e.full_name}'s LinkedIn profile`} className="mt-0.5 inline-flex" data-ro>
                          <img src={linkedinIcon} alt="" width={20} height={20} className="h-5 w-5 object-contain opacity-80 hover:opacity-100" />
                        </a>
                      ) : <div className="text-muted-foreground">-</div>}
                    </div>
                    <Info label="First choice" value={choiceName(e.preferences[0]) || '-'} />
                    <Info label="Second choice" value={choiceName(e.preferences[1]) || '-'} />
                    <Info label="Round" value={e.round_label} />
                  </div>
                  {lost.length > 0 && (
                    <ul className="mt-3 space-y-1.5 border-t border-separator pt-3 text-sm text-muted-foreground" data-attached-flags>
                      {lost.map((l) => (
                        <li key={l.kind} className="flex items-start gap-2">
                          <FileX className="mt-0.5 h-4 w-4 shrink-0 text-destructive/70" aria-hidden="true" />
                          <span>{l.line}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button data-ro type="button" onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} className="mt-3 inline-flex items-center gap-1 text-xs text-accent hover:underline">
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                    {moreOpen ? 'Hide extra details' : 'Show more details'}
                  </button>
                  {moreOpen && (
                    <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-separator pt-3 text-sm" data-archive-more>
                      <Info label="Email" value={e.email || '-'} />
                      <Info label="Bocconi ID" value={e.bocconi_id || '-'} />
                      <Info label="Applied" value={e.source === 'referral' ? `Referral${e.referred_by ? `, by ${e.referred_by}` : ''}` : `Online form${e.submitted_at ? `, ${archiveDay(e.submitted_at)}` : ''}`} />
                      <Info label="LinkedIn address" value={e.linkedin_url || '-'} link={linkedIn || undefined} />
                      {e.preferences.length > 2 && <Info label="Further choices" value={e.preferences.slice(2).map(choiceName).join(', ')} />}
                      {e.operations_interest !== null && <Info label="Operations" value={e.operations_interest ? 'Also interested' : 'Not interested'} />}
                      {data.show_code && e.applicant_code && (data.can_keep && e.person_id ? (
                        <div>
                          <div className="text-xs uppercase tracking-wider text-muted-foreground">Code</div>
                          <button type="button" data-ro onClick={() => setPersonOf({ kind: 'person', id: e.person_id as string, name: e.full_name })} className="font-mono text-accent underline-offset-4 hover:underline" title="Open the person file" data-open-person-code>
                            {e.applicant_code}
                          </button>
                        </div>
                      ) : <Info label="Code" value={e.applicant_code} />)}
                      {!!e.details?.submissions && <Info label="Form sent" value={`${e.details.submissions} times`} />}
                      {!!e.details?.also_referred_by && <Info label="Also referred" value={typeof e.details.also_referred_by === 'string' ? `By ${e.details.also_referred_by}` : 'Yes'} />}
                    </div>
                  )}
                </div>

                {/* Side by side, like the status and the division in the candidate's window. */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <ControlCard label="Outcome" badge={<span className={`inline-block border px-2 py-0.5 text-xs ${statusBadgeClass(status.tone)}`} data-archive-status>{status.label}</span>}>
                    <div className="space-y-1 text-sm">
                      {e.stage && <p><span className="text-muted-foreground">Stage reached: </span>{STAGE_LABELS[e.stage] ?? e.stage}</p>}
                      {e.accepted_in && <p><span className="text-muted-foreground">Accepted in: </span>{choiceName(e.accepted_in)}</p>}
                      {e.communication && <p><span className="text-muted-foreground">Email sent: </span>{e.communication}</p>}
                      {e.outcome_source === 'register' && <p className="text-xs text-muted-foreground">From the member register.</p>}
                      {!e.stage && !e.accepted_in && !e.communication && e.outcome_source !== 'register' && <p className="text-muted-foreground">Nothing more was recorded in the round&rsquo;s sheet.</p>}
                    </div>
                  </ControlCard>
                  <ControlCard label="Member register">
                    <p className="text-sm text-foreground" data-register-line>{register ?? 'Not linked to a person of the member register.'}</p>
                    {data.can_keep && e.person_id && (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" data-ro variant="outline" size="sm" className="h-11 lg:h-8" onClick={() => setPersonOf({ kind: 'person', id: e.person_id as string, name: e.full_name })} data-open-person-file>
                          <IdCard className="mr-1.5 h-4 w-4" />Open the person file
                        </Button>
                        <Button type="button" variant="outline" size="sm" className="h-11 lg:h-8" disabled={busy === 'unlink'} onClick={() => void unlink()} data-not-same-person>
                          {busy === 'unlink' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <UserX className="mr-1.5 h-4 w-4" />}Not the same person
                        </Button>
                      </div>
                    )}
                  </ControlCard>
                </div>

                {data.corrections.length > 0 && (
                  <section aria-labelledby="archive-corrections" data-archive-corrections>
                    <h3 id="archive-corrections" className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Corrected and completed from the evidence</h3>
                    <ul className="space-y-2 text-sm">
                      {data.corrections.map((c) => (
                        <li key={c.id} className={c.undone_at ? 'text-muted-foreground' : 'text-foreground'}>
                          <span>{correctionSentence(c)}</span>
                          <span className="block text-xs text-muted-foreground">
                            {c.evidence}{c.source === 'package' ? ' (the package prepared from the round sheets)' : ''}, {archiveDay(c.corrected_at)}.
                            {c.undone_at ? ` Put back on ${archiveDay(c.undone_at)}.` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {others.length > 0 && (
                  <ControlCard label="Other applications">
                    <ul className="divide-y divide-separator" data-archive-others>
                      {others.map((o) => (
                        <li key={`${o.kind}:${o.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                          <span className="text-sm text-foreground">{otherLine(o)}</span>
                          {o.kind === 'archive' && onOpenOther && (
                            <Button type="button" data-ro variant="outline" size="sm" className="h-11 shrink-0 lg:h-8" onClick={() => onOpenOther(o.id)}>
                              Open<span className="sr-only"> the {o.round} application</span>
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </ControlCard>
                )}

                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />Notes
                    </div>
                    <span className="text-[11px] text-muted-foreground">{notes.length === 0 ? 'no notes' : notes.length === 1 ? '1 note' : `${notes.length} notes`}</span>
                  </div>
                  <div className="max-h-[40rem] space-y-2 overflow-y-auto pr-1">
                    {notes.length === 0
                      ? <p className="text-sm text-muted-foreground">No note was written in this round.</p>
                      : notes.map((n, i) => <NoteItem key={i} note={n} round={e.round_label} />)}
                  </div>
                </div>

                <p className="flex items-start gap-2 border border-accent/30 bg-accent/5 p-3 text-sm text-muted-foreground" role="note" data-archive-promise>
                  <History className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>Having applied before is read as a positive sign of genuine commitment to the Society. An earlier outcome does not affect the outcome of a new application.</span>
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator pt-3 text-xs text-muted-foreground">
                  <span data-keep-until>
                    {isDue(e.keep_until, data.today)
                      ? `Its four years ended on ${archiveDay(e.keep_until)}: due for deletion.`
                      : `Kept until ${archiveDay(e.keep_until)} (Privacy Policy, section 15).`}
                  </span>
                  {/* Step 127: no Delete here. An application of a past round
                      is erased only on its person's request, with the date it
                      was received: from the person file when there is one, and
                      here for an applicant who never joined (no person file). */}
                  {data.can_keep && !e.person_id && (
                    <button
                      type="button"
                      onClick={() => setErasing({ id: e.id, round: e.round_label })}
                      className="inline-flex min-h-11 items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-destructive hover:underline lg:min-h-0"
                      data-erase-on-request
                    >
                      <Eraser className="h-3.5 w-3.5" aria-hidden="true" />Erase on request
                    </button>
                  )}
                  {data.can_keep && e.person_id && (
                    <span className="text-xs text-muted-foreground" data-erase-in-person-file>Erase on request from the person file.</span>
                  )}
                </div>
              </div>

              {/* Centre and right: the documents, as in the candidate's window. Since
                  Step 126b every document kept: the CVs in the middle, the others on
                  the right, one press apart. */}
              <DocumentPane
                title={PANE_TITLES.cv}
                file={cv}
                url={cv ? urls[cv.id] ?? null : null}
                loading={signing}
                empty={lostLine(['cv']) || 'No CV was kept'}
                savesAs={cv ? archiveFileName(e.full_name, 'cv', extOf(cv.file_name), midDoc?.n ?? 1) : ''}
                busy={!!cv && busy === cv.id}
                onDownload={() => cv && void download(cv)}
                onRemove={data.can_keep && cv ? () => void removeFile(cv) : undefined}
                switcher={panes.middle.length > 1 ? (
                  <PaneSwitch docs={panes.middle} shown={cv?.id ?? null} onShow={setMidId} label="CV shown" />
                ) : undefined}
              />
              <DocumentPane
                title={rightFile ? PANE_TITLES[rightFile.kind] : PANE_TITLES.answer}
                file={rightFile}
                url={rightFile ? urls[rightFile.id] ?? null : null}
                loading={signing}
                empty={lostLine(['answer', 'cover_letter']) || 'No written answer, cover letter or email was kept'}
                savesAs={rightFile ? archiveFileName(e.full_name, rightFile.kind, extOf(rightFile.file_name), rightDoc?.n ?? 1) : ''}
                busy={!!rightFile && busy === rightFile.id}
                onDownload={() => rightFile && void download(rightFile)}
                onRemove={data.can_keep && rightFile ? () => void removeFile(rightFile) : undefined}
                switcher={panes.right.length > 1 ? (
                  <PaneSwitch docs={panes.right} shown={rightFile?.id ?? null} onShow={setRightId} label="Document shown" />
                ) : undefined}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
      {dialog}
      <PersonRecordDialog target={personOf} onClose={() => setPersonOf(null)} />
      <EraseOnRequestDialog
        target={erasing}
        onClose={() => setErasing(null)}
        onErased={(erased) => { setErasing(null); onDeleted?.(erased); onClose(); }}
      />
    </>
  );
}

export default ArchiveEntryDialog;
