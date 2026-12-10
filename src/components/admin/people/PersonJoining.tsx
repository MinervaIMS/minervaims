import { useEffect, useState } from 'react';
import { Eraser, FileText, FileX, Handshake, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useLatestSession } from '@/hooks/use-latest-session';
import { friendlyError } from '@/lib/errors';
import { STATUS_LABELS, signDocumentUrl, statusBadgeClass } from '@/lib/applications-api';
import {
  ARCHIVE_FILE_KIND_LABELS, ARCHIVE_KINDS, appliedLine, archiveFileUrl, archiveStatus, attachedLine, choiceName,
  personApplications, type ArchiveFileKind, type PersonApplication,
} from '@/lib/application-archive';
import { EraseOnRequestDialog } from '@/components/admin/earlier-rounds/EraseOnRequest';

// =====================================================================
// THE PERSON FILE: JOINING MINERVA (Step 126)
// ---------------------------------------------------------------------
// In one person's record (People > Members, Alumni and Time Machine, and
// from Recruiting > Past Rounds), the first chapter of their path: who
// referred them, how many times they applied and when, what became of
// each application, and the documents kept, oldest first. For the
// President, the Vice President and the association account only: the
// `application-archive` function (`person`) refuses anybody else, and the
// record shows this section only to the readers of Past Rounds.
//
// ERASE ON REQUEST (Step 127). Recruiting > Past Rounds deletes nothing:
// an application of a past round is erased only when its person asks
// (Privacy Policy, section 15: earlier deletion on request), here, with
// the day the request was received, which the Activity Log keeps. Its key
// is kept so that no import brings it back.
// =====================================================================

/** "Anna Rossi", "Anna Rossi and Marco Bianchi". */
function names(list: readonly string[]): string {
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** Each document with its label: "Email", or "Email 2" for the second of a kind (Step 126b). */
function numbered<T extends { kind: ArchiveFileKind }>(docs: readonly T[]): Array<T & { label: string }> {
  const total = new Map<ArchiveFileKind, number>();
  for (const d of docs) total.set(d.kind, (total.get(d.kind) ?? 0) + 1);
  const seen = new Map<ArchiveFileKind, number>();
  return docs.map((d) => {
    const n = (seen.get(d.kind) ?? 0) + 1;
    seen.set(d.kind, n);
    return { ...d, label: (total.get(d.kind) ?? 1) > 1 ? `${ARCHIVE_FILE_KIND_LABELS[d.kind]} ${n}` : ARCHIVE_FILE_KIND_LABELS[d.kind] };
  });
}

function routeOf(a: PersonApplication): string {
  if (a.kind === 'website') return 'Website';
  return a.source === 'referral' ? `Referral${a.referred_by ? `, by ${a.referred_by}` : ''}` : 'Online form';
}

function badgeOf(a: PersonApplication): { label: string; tone: Parameters<typeof statusBadgeClass>[0] } {
  if (a.kind === 'website') return { label: STATUS_LABELS[a.status] ?? a.status, tone: a.status };
  return archiveStatus(a);
}

export function PersonJoining({ personId }: { personId: string }) {
  const { sessionRef, userId } = useLatestSession();
  const { toast } = useToast();
  const [data, setData] = useState<{ applications: PersonApplication[]; referred_by: string[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setFailed(null);
    if (!userId) return;
    let live = true;
    personApplications(sessionRef.current, personId)
      .then((r) => { if (live) setData(r); })
      .catch((e) => { if (live) setFailed(friendlyError(e)); });
    return () => { live = false; };
  }, [personId, userId, sessionRef]);

  // The tab opens inside the click, so no browser blocks it; the link,
  // valid for a few minutes, is put in it as soon as it arrives.
  const open = async (key: string, sign: () => Promise<string>) => {
    if (busy) return;
    const tab = window.open('about:blank', '_blank');
    setBusy(key);
    try {
      const url = await sign();
      if (tab) { tab.opener = null; tab.location.href = url; } else window.open(url, '_blank', 'noopener');
    } catch (e) {
      tab?.close();
      toast({ title: 'The document did not open', description: friendlyError(e), variant: 'destructive' });
    } finally { setBusy(null); }
  };

  const apps = data?.applications ?? [];

  // Erase on request (Step 127): which application; the window asks the day the request arrived.
  const [erasing, setErasing] = useState<PersonApplication | null>(null);

  return (
    <section data-person-joining>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-serif text-subheading text-accent">Joining Minerva</h3>
        {data && <span className="text-small text-muted-foreground" data-applied-count>{appliedLine(apps.length)}</span>}
      </div>
      {failed ? (
        <p className="text-small text-muted-foreground">{failed}</p>
      ) : !data ? (
        <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Reading the applications" /></div>
      ) : (
        <>
          {data.referred_by.length > 0 && (
            <p className="mb-3 flex items-center gap-2 text-small text-foreground" data-referred-by>
              <Handshake className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              Referred by {names(data.referred_by)}
            </p>
          )}
          {apps.length === 0 ? (
            <p className="text-small text-muted-foreground">
              No application is linked to this person. The rounds kept begin in Fall 2023: whoever joined earlier has none here.
            </p>
          ) : (
            <ol className="divide-y divide-separator border border-separator text-small">
              {apps.map((a) => {
                const badge = badgeOf(a);
                const first = choiceName(a.first_choice);
                const lost = a.kind === 'archive'
                  ? ARCHIVE_KINDS.filter((k) => !a.documents.some((d) => d.kind === k)).map((k) => attachedLine(k, a.attached?.[k])).filter((l): l is string => !!l)
                  : [];
                // One way to open every document: the archive's own link, or the website's.
                const docs: Array<{ key: string; kind: ArchiveFileKind; label: string; sign: () => Promise<string> }> = numbered(a.kind === 'archive'
                  ? a.documents.map((d) => ({ key: d.file_id, kind: d.kind, sign: async () => (await archiveFileUrl(sessionRef.current, d.file_id, 'view')).url }))
                  : a.documents.map((d) => ({ key: `${a.id}:${d.kind}`, kind: d.kind, sign: () => signDocumentUrl(sessionRef.current, a.id, d.kind, 'preview') })));
                return (
                  <li key={`${a.kind}-${a.id}`} className="space-y-1.5 px-3 py-2.5" data-person-application={a.kind}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0">
                        <span className="text-foreground">{a.round}</span>
                        <span className="text-muted-foreground"> · {routeOf(a)}</span>
                      </span>
                      <span className={`inline-block border px-2 py-0.5 text-xs ${statusBadgeClass(badge.tone)}`}>{badge.label}</span>
                    </div>
                    {first && <p className="text-xs text-muted-foreground">First choice: {first}</p>}
                    {docs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {docs.map((d) => (
                          <button
                            key={d.key}
                            type="button"
                            data-ro
                            onClick={() => void open(d.key, d.sign)}
                            disabled={busy === d.key}
                            className="inline-flex min-h-[2.75rem] items-center gap-1.5 border border-separator px-2.5 text-xs text-foreground hover:border-accent hover:text-accent disabled:opacity-60 lg:min-h-0 lg:py-1"
                            aria-label={`Open the ${d.label.toLowerCase()} of ${a.round}`}
                          >
                            {busy === d.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <FileText className="h-3.5 w-3.5" aria-hidden="true" />}
                            {d.label}
                          </button>
                        ))}
                      </div>
                    )}
                    {lost.length > 0 && (
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        {lost.map((l) => (
                          <li key={l} className="flex items-start gap-1.5">
                            <FileX className="mt-px h-3.5 w-3.5 shrink-0 text-destructive/70" aria-hidden="true" />
                            <span>{l}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {docs.length === 0 && lost.length === 0 && (
                      <p className="text-xs text-muted-foreground">No document kept.</p>
                    )}
                    {a.kind === 'archive' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setErasing(a)}
                          className="inline-flex min-h-11 items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-destructive hover:underline lg:min-h-0"
                          data-erase-on-request
                        >
                          <Eraser className="h-3.5 w-3.5" aria-hidden="true" />Erase on request
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}

      <EraseOnRequestDialog
        target={erasing ? { id: erasing.id, round: erasing.round } : null}
        onClose={() => setErasing(null)}
        onErased={(id) => {
          setData((d) => (d ? { ...d, applications: d.applications.filter((x) => !(x.kind === 'archive' && x.id === id)) } : d));
          setErasing(null);
        }}
      />
    </section>
  );
}
