import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useAccess } from '@/hooks/useAccess';
import { friendlyError } from '@/lib/errors';
import { rosterTeamShort } from '@/lib/rosters';
import { careerSummary, stretchLabel } from '@/lib/career';
import { fetchPersonRecord, setExpelled, setPublicHidden, type PersonRecord, type PersonRecordKind } from '@/lib/rosters-api';
import { expulsionSemesters, semesterLabelOf } from '@/lib/expulsion';
import { ExpelledTag } from '@/components/admin/people/ExpelledTag';
import { PersonJoining } from '@/components/admin/people/PersonJoining';
import { safeLinkedInUrl } from '@/lib/linkedin';
import linkedinIcon from '@/assets/linkedin-icon.png';

// =====================================================================
// One person's record (Step 94B): the same person whether they are a
// member today, an alumnus, or somebody the history remembers. Since
// Step 126 it reads as their path, in order:
// ---------------------------------------------------------------------
//   In Minerva since, semesters recorded, promotions, reports
//   Joining Minerva     (Step 126) who referred them, how many times they
//                       applied, each application's outcome and its
//                       documents: for the readers of Recruiting > Past
//                       Rounds only (the President, the Vice President and
//                       the association account; PersonJoining)
//   Career in Minerva   each step up, then every semester's role
//   Reports             every published report that carries their name
//   After Minerva       their alumni entry, with the company they are at now
//                       (since Step 127 the LinkedIn profile is the icon
//                       beside the name, as in every other table, and the
//                       old Profile section is gone)
//   Expulsion           (Step 119) the semester a person was expelled in,
//                       marked beside the name; the President and the
//                       Vice-President record or remove it at the foot
//
// Opened from a name in People > Time Machine, Members and Alumni, by the
// readers who see every division (the database refuses anybody else), and
// from an application linked to its person in Recruiting > Past Rounds.
// The internal person code is shown to the President, the Vice-President
// and the Head of Operations only.
// =====================================================================

export interface PersonRecordTarget {
  kind: PersonRecordKind;
  id: string;
  /** Shown while the record loads. */
  name: string;
}

const STATUS_LABEL: Record<string, string> = { on_exchange: 'on exchange', one_semester_pause: 'on a semester pause' };

const reportDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Rome' });
};

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0 bg-background px-3 py-2" data-person-figure>
      <p className="font-body text-[12px] uppercase tracking-wider text-muted-foreground truncate">{label}</p>
      <p className="font-serif text-lg text-accent leading-snug truncate">{value}</p>
    </div>
  );
}

export function PersonRecordDialog({ target, onClose }: { target: PersonRecordTarget | null; onClose: () => void }) {
  const { session } = useAuth();
  const { canView } = useAccess();
  const { toast } = useToast();
  // Step 126: the applications are the keepers' of the past rounds.
  const seesApplications = canView('applications-archive');
  const [record, setRecord] = useState<PersonRecord | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [expelKey, setExpelKey] = useState('');
  const [expelBusy, setExpelBusy] = useState(false);
  const [expelOpen, setExpelOpen] = useState(false);

  useEffect(() => {
    setRecord(null);
    setFailed(null);
    if (!target) return;
    let live = true;
    fetchPersonRecord(target.kind, target.id)
      .then((r) => { if (live) setRecord(r); })
      .catch((e) => { if (live) setFailed(friendlyError(e)); });
    return () => { live = false; };
  }, [target]);

  const summary = useMemo(() => (record ? careerSummary(record.career) : null), [record]);
  const expelChoices = useMemo(() => (record ? expulsionSemesters(record.career, record.current) : []), [record]);

  const saveExpulsion = async (key: string | null) => {
    if (!record) return;
    setExpelBusy(true);
    try {
      await setExpelled(session, record.person_id, key);
      setRecord({ ...record, expelled: key ? { semester: key, label: semesterLabelOf(key), at: new Date().toISOString() } : null });
      setExpelOpen(false);
      toast({ title: key ? `Recorded as expelled in ${semesterLabelOf(key)}` : 'Expulsion mark removed' });
    } catch (e) {
      toast({ title: 'Not changed', description: friendlyError(e), variant: 'destructive' });
    } finally { setExpelBusy(false); }
  };

  const togglePublic = async (hidden: boolean) => {
    if (!record) return;
    try {
      await setPublicHidden(session, record.person_id, hidden);
      setRecord({ ...record, public_hidden: hidden });
      toast({ title: hidden ? 'Left out of the public past Boards' : 'Shown in the public past Boards again' });
    } catch (e) {
      toast({ title: 'Not changed', description: friendlyError(e), variant: 'destructive' });
    }
  };

  const standing = (r: PersonRecord) => {
    const parts: string[] = [];
    if (r.member) {
      const status = STATUS_LABEL[r.member.membership_status];
      parts.push(`${r.member.role}${status ? `, ${status}` : ''}`);
    }
    for (const a of r.alumni) {
      parts.push(['Alumnus', `class of ${a.graduation_year}`, a.company].filter(Boolean).join(', '));
    }
    if (!parts.length) parts.push('Former member');
    return parts.join(' · ');
  };

  // Step 127: one LinkedIn icon beside the name, as in Members, Users and
  // the candidate's window; `safeLinkedInUrl` decides whether it opens.
  const linkedin = safeLinkedInUrl(record?.member?.linkedin_url || record?.alumni.find((a) => a.linkedin_url)?.linkedin_url || null);
  const fullName = record ? `${record.first_name} ${record.surname}` : target?.name ?? '';

  return (
    <Dialog open={!!target} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* THE HEADER (Step 127): the name with the LinkedIn icon beside
            it, the standing and the code beneath, then the four figures
            as one joined strip, so the record reads as a card head. */}
        <DialogHeader className="space-y-1.5 pr-8 text-left" data-person-head>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <DialogTitle className="font-serif text-2xl font-normal text-accent leading-tight">{fullName}</DialogTitle>
            {linkedin && (
              <a
                href={linkedin}
                target="_blank"
                rel="noopener noreferrer"
                title={`Open ${fullName}'s LinkedIn profile`}
                aria-label={`Open ${fullName}'s LinkedIn profile`}
                className="inline-flex shrink-0"
                data-person-linkedin
              >
                <img src={linkedinIcon} alt="" width={20} height={20} className="h-5 w-5 object-contain opacity-80 hover:opacity-100" />
              </a>
            )}
            {record?.expelled && <ExpelledTag semester={record.expelled.semester} />}
          </div>
          <DialogDescription className="font-body flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{record ? standing(record) : failed ? '' : 'Opening the record'}</span>
            {record?.code ? (
              <span className="inline-flex items-center border border-separator px-1.5 py-0.5 font-mono text-[12px] leading-none text-muted-foreground" title="Person code" data-person-code>
                {record.code}
              </span>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        {failed ? (
          <p className="font-body text-small text-muted-foreground py-6">{failed}</p>
        ) : !record || !summary ? (
          <div className="py-10 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="space-y-7 font-body">
            <div className="-mt-1 grid grid-cols-2 sm:grid-cols-4 gap-px border border-separator bg-separator" data-person-figures>
              <Figure label="In Minerva since" value={summary.since?.label ?? 'Not recorded'} />
              <Figure label="Semesters" value={summary.semesters} />
              <Figure label="Promotions" value={summary.promotions} />
              <Figure label="Reports" value={record.reports.length} />
            </div>

            {seesApplications && <PersonJoining personId={record.person_id} />}

            <section>
              <h3 className="font-serif text-subheading text-accent mb-2">Career in Minerva</h3>
              {summary.path.length === 0 ? (
                <p className="text-small text-muted-foreground">No semester is recorded for this person. The history begins in Fall 2019.</p>
              ) : (
                <>
                  {summary.growth.length > 1 && (
                    <p className="text-small text-foreground mb-3">
                      {summary.growth.map((g, i) => (
                        <span key={`${g.semester}-${g.role}`}>
                          {i > 0 && <span className="text-muted-foreground"> → </span>}
                          {g.role} <span className="text-muted-foreground">({g.label}{g.live ? ', current' : ''})</span>
                        </span>
                      ))}
                    </p>
                  )}
                  <ol className="border border-separator divide-y divide-separator text-small">
                    {summary.path.map((s, i) => s.kind === 'gap' ? (
                      <li key={`gap-${i}`} className="px-3 py-2 text-muted-foreground italic">
                        No record: {stretchLabel(s)}
                      </li>
                    ) : (
                      <li key={`${s.from}-${i}`} className="px-3 py-2 flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-4">
                        <span className="text-muted-foreground shrink-0">{stretchLabel(s)}{s.live ? ' (current)' : ''}</span>
                        <span className="sm:text-right">
                          {s.roles.map((r) => `${r.role}${r.team && rosterTeamShort(r.team) ? `, ${rosterTeamShort(r.team)}` : ''}`).join(' and ')}
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </section>

            <section>
              <h3 className="font-serif text-subheading text-accent mb-2">
                Reports <span className="font-body text-small text-muted-foreground">({record.reports.length})</span>
              </h3>
              {record.reports.length === 0 ? (
                <p className="text-small text-muted-foreground">No published report carries this name.</p>
              ) : (
                <ul className="border border-separator divide-y divide-separator text-small max-h-72 overflow-y-auto">
                  {record.reports.map((r) => (
                    <li key={r.id} className="px-3 py-2 flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-4">
                      <span className="text-muted-foreground tabular-nums shrink-0 sm:w-24">{reportDate(r.date)}</span>
                      <span className="min-w-0 flex-1">
                        {r.slug
                          ? <Link to={`/archive/${r.slug}`} target="_blank" rel="noopener" className="text-foreground hover:text-accent underline-offset-4 hover:underline">{r.title}</Link>
                          : r.title}
                        {r.role && <span className="block text-xs text-muted-foreground">{r.role}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {record.alumni.length > 0 && (
              <section>
                <h3 className="font-serif text-subheading text-accent mb-2">After Minerva</h3>
                <dl className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-4 gap-y-1 text-small">
                  {record.alumni.map((a) => (
                    <div key={a.id} className="contents">
                      <dt className="text-muted-foreground">Class of</dt><dd>{a.graduation_year}</dd>
                      {a.company && <><dt className="text-muted-foreground">Company now</dt><dd data-company-now>{a.company}</dd></>}
                      {a.job_area && <><dt className="text-muted-foreground">Job area</dt><dd>{a.job_area}</dd></>}
                      {a.city && <><dt className="text-muted-foreground">City</dt><dd>{a.city}</dd></>}
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {/* THE EXPULSION MARK (Step 119): recorded or removed by the
                President and the Vice-President; everybody who opens the
                record reads it beside the name. */}
            {record.can_edit && (
              <div className="border-t border-separator pt-4" data-expulsion-control>
                {record.expelled ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-small leading-snug">
                      Recorded as expelled in {record.expelled.label} (Statute, Art. 9).
                      <span className="block text-xs text-muted-foreground">Shown wherever this person's past semesters show, never on the website.</span>
                    </p>
                    <Button type="button" variant="outline" className="h-11 lg:h-9" disabled={expelBusy} onClick={() => void saveExpulsion(null)}>
                      {expelBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Remove the mark'}
                    </Button>
                  </div>
                ) : expelOpen ? (
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[12rem] flex-1 space-y-1">
                      <Label className="text-small">Semester of the expulsion</Label>
                      <Select value={expelKey || expelChoices[0] || ''} onValueChange={setExpelKey}>
                        <SelectTrigger className="h-11 lg:h-9" aria-label="Semester of the expulsion"><SelectValue placeholder="Choose a semester" /></SelectTrigger>
                        <SelectContent>{expelChoices.map((k) => <SelectItem key={k} value={k}>{semesterLabelOf(k)}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <Button type="button" variant="destructive" className="h-11 lg:h-9" disabled={expelBusy || !(expelKey || expelChoices[0])} onClick={() => void saveExpulsion(expelKey || expelChoices[0])}>
                      {expelBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Record the expulsion'}
                    </Button>
                    <Button type="button" variant="ghost" className="h-11 lg:h-9" onClick={() => setExpelOpen(false)}>Cancel</Button>
                    <p className="basis-full text-xs text-muted-foreground">Kept on the person after their member record is deleted, and shown to everybody who can see their past semesters.</p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-small text-muted-foreground leading-snug">Expelled under Article 9 of the Statute? Record it here so it stays with this person's history.</p>
                    <Button type="button" variant="outline" className="h-11 lg:h-9" onClick={() => { setExpelKey(''); setExpelOpen(true); }}>Record an expulsion</Button>
                  </div>
                )}
              </div>
            )}

            {record.can_edit && record.held_office && (
              <div className="flex items-start justify-between gap-4 border-t border-separator pt-4">
                <Label htmlFor="public-hidden" className="font-body text-small leading-snug">
                  Leave out of the public past Boards
                  <span className="block text-xs text-muted-foreground">For a former Board member who asked not to be listed (Privacy Policy, section 9).</span>
                </Label>
                <Switch id="public-hidden" checked={record.public_hidden} onCheckedChange={togglePublic} />
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
