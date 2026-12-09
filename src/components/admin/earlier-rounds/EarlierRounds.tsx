import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Handshake, History, Languages, Loader2, MessageSquare, Search, ShieldCheck, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLatestSession } from '@/hooks/use-latest-session';
import { useToast } from '@/hooks/use-toast';
import { useIsMobile } from '@/hooks/use-mobile';
import { friendlyError } from '@/lib/errors';
import { statusBadgeClass } from '@/lib/applications-api';
import { safeLinkedInUrl } from '@/lib/linkedin';
import linkedinIcon from '@/assets/linkedin-icon.png';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { ColumnFilter } from '@/components/admin/ColumnFilter';
import { FilterSheet, FilterSummary, filterChips, type FilterGroup } from '@/components/admin/kit/Filters';
import { RecordCard, RecordList, Detail } from '@/components/admin/kit/RecordCard';
import { Pinned, REGISTER_FIRST_COLUMN, REGISTER_HEAD, RegisterFrame, RegisterPage } from '@/components/admin/kit/Register';
import { ArchiveEntryDialog } from '@/components/admin/earlier-rounds/ArchiveEntryDialog';
import { ArchiveImport } from '@/components/admin/earlier-rounds/ArchiveImport';
import {
  archiveDay, archiveStatus, choiceName, isDue, isDueSoon, listArchive, otherLine, reconcileArchive, roundOrdinal, studyYearLabel,
  type ArchiveListEntry,
} from '@/lib/application-archive';

// =====================================================================
// RECRUITING > PAST ROUNDS (Steps 125 and 125b).
// ---------------------------------------------------------------------
// The rounds before the website's application form, Fall 2023 to Spring
// 2026, one row per application, drawn like Candidates Screening: the
// name with the address (and the code, for the roles that read codes),
// LinkedIn as an icon, the first choice, the year and the programme, the
// status as the same badge in the same colour, the notes counted, and
// Open for the window with the documents side by side.
//
// The page is the President's, the Vice President's and the association
// account's (the access matrix and the function agree). Every reviewer
// of Candidates Screening still reads a candidate's earlier applications
// from the candidate's window (Applied before), with their documents and
// notes.
//
// Check against the register links each application to the person of the
// register (the email address; a name only on that semester's roster and
// only for someone who joined in it) and corrects the outcome, the
// division and the name from the register, keeping every value changed.
// Each application is kept four years after its round (Privacy Policy,
// section 15): the page says which are due, and nothing is deleted
// without a press.
// =====================================================================

const ALL = 'all';

/** The marks a row may carry, for the Marked filter. */
function marksOf(e: ArchiveListEntry, today: string): string[] {
  return [
    today && isDue(e.keep_until, today) ? 'due' : '',
    today && isDueSoon(e.keep_until, today) ? 'soon' : '',
    (e.corrections ?? 0) > 0 ? 'corrected' : '',
    e.register_check === 'not_found' ? 'not_found' : '',
  ].filter(Boolean);
}

export default function EarlierRounds() {
  // Step 126: loaded once per signed-in account, never again at a token renewal.
  const { sessionRef, userId } = useLatestSession();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const [entries, setEntries] = useState<ArchiveListEntry[]>([]);
  const [canKeep, setCanKeep] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [round, setRound] = useState<string>(ALL);
  const [open, setOpen] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [filters, setFilters] = useState<Record<'division' | 'year' | 'programme' | 'status' | 'kept' | 'repeat' | 'referral', string[]>>({ division: [], year: [], programme: [], status: [], kept: [], repeat: [], referral: [] });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await listArchive(sessionRef.current);
      setEntries(r.entries);
      setCanKeep(r.can_keep);
      setShowCode(r.show_code);
      setToday(r.today);
    } catch (e) {
      toast({ title: 'The past rounds did not load', description: friendlyError(e), variant: 'destructive' });
    } finally { setLoading(false); }
  }, [sessionRef, toast]);
  useEffect(() => { if (userId) void load(); }, [load, userId]);

  const set = (key: keyof typeof filters) => (next: string[]) => setFilters((f) => ({ ...f, [key]: next }));
  const clearFilters = () => { setFilters({ division: [], year: [], programme: [], status: [], kept: [], repeat: [], referral: [] }); setSearch(''); };

  /** The rounds kept, newest first, by date (never by the spelling of their key). */
  const rounds = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of entries) seen.set(e.round_key, e.round_label);
    return [...seen.entries()].sort((a, b) => roundOrdinal(b[0]) - roundOrdinal(a[0]));
  }, [entries]);
  const inRound = useMemo(() => (round === ALL ? entries : entries.filter((e) => e.round_key === round)), [entries, round]);
  const due = useMemo(() => entries.filter((e) => today && isDue(e.keep_until, today)), [entries, today]);
  const dueSoon = useMemo(() => entries.filter((e) => today && !isDue(e.keep_until, today) && isDueSoon(e.keep_until, today)), [entries, today]);

  const options = useMemo(() => {
    const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b)).map((v) => ({ value: v, label: v }));
    const statuses = new Map<string, string>();
    for (const e of inRound) { const s = archiveStatus(e); statuses.set(s.label, s.label); }
    return {
      division: ['equity', 'investment', 'macro', 'portfolio', 'quant'].map((d) => ({ value: d, label: choiceName(d) })),
      year: distinct(inRound.map((e) => studyYearLabel(e.study_year))),
      programme: distinct(inRound.map((e) => e.programme ?? '')),
      status: [...statuses.keys()].map((v) => ({ value: v, label: v })),
      // Step 126: Re-app. and Referral are columns of their own, laid out
      // like Priority in Candidates Screening.
      repeat: [
        { value: 'yes', label: 'Applied in another round' },
        { value: 'no', label: 'Only this application' },
      ],
      referral: [
        { value: 'yes', label: 'Referred by a member' },
        { value: 'no', label: 'Applied through the form' },
      ],
      kept: [
        { value: 'corrected', label: 'Corrected or completed from the evidence' },
        { value: 'not_found', label: 'Accepted but on no register' },
        { value: 'due', label: 'Due for deletion' },
        { value: 'soon', label: 'Due within 90 days' },
      ],
    };
  }, [inRound]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return inRound.filter((e) => {
      if (q) {
        const hit = e.full_name.toLowerCase().includes(q)
          || (e.email ?? '').toLowerCase().includes(q)
          || (digits.length >= 4 && (e.bocconi_id ?? '').includes(digits))
          || (!!e.applicant_code && e.applicant_code.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (filters.division.length && !filters.division.includes(e.preferences[0] ?? '')) return false;
      if (filters.year.length && !filters.year.includes(studyYearLabel(e.study_year))) return false;
      if (filters.programme.length && !filters.programme.includes(e.programme ?? '')) return false;
      if (filters.status.length && !filters.status.includes(archiveStatus(e).label)) return false;
      if (filters.repeat.length && !filters.repeat.includes(e.others.length > 0 ? 'yes' : 'no')) return false;
      if (filters.referral.length && !filters.referral.includes(e.source === 'referral' ? 'yes' : 'no')) return false;
      if (filters.kept.length && !filters.kept.some((k) => marksOf(e, today).includes(k))) return false;
      return true;
    });
  }, [inRound, filters, search, today]);

  const filterGroups: FilterGroup[] = [
    { key: 'division', label: 'First choice', options: options.division, selected: filters.division, onChange: set('division') },
    { key: 'year', label: 'Year', options: options.year, selected: filters.year, onChange: set('year') },
    { key: 'programme', label: 'Programme', options: options.programme, selected: filters.programme, onChange: set('programme') },
    { key: 'status', label: 'Status', options: options.status, selected: filters.status, onChange: set('status') },
    { key: 'repeat', label: 'Re-app.', options: options.repeat, selected: filters.repeat, onChange: set('repeat') },
    { key: 'referral', label: 'Referral', options: options.referral, selected: filters.referral, onChange: set('referral') },
    { key: 'kept', label: 'Marked', options: options.kept, selected: filters.kept, onChange: set('kept') },
  ];
  const noun = { one: 'application', many: 'applications' };
  const byRound = useMemo(() => {
    const groups: Array<{ key: string; label: string; rows: ArchiveListEntry[] }> = [];
    for (const e of shown) {
      const g = groups.find((x) => x.key === e.round_key) ?? (groups.push({ key: e.round_key, label: e.round_label, rows: [] }), groups[groups.length - 1]);
      g.rows.push(e);
    }
    return groups;
  }, [shown]);
  const sequence = useMemo(() => shown.map((e) => ({ id: e.id, name: e.full_name })), [shown]);

  const check = async () => {
    setChecking(true);
    try {
      const r = await reconcileArchive(sessionRef.current);
      const changed = (r.outcomes ?? 0) + (r.divisions ?? 0) + (r.names ?? 0);
      toast({
        title: 'Checked against the register',
        description: `${r.matched} ${r.matched === 1 ? 'application is' : 'applications are'} linked to a person of the register; ${changed === 0 ? 'nothing needed correcting' : `${changed} ${changed === 1 ? 'value was' : 'values were'} corrected, each kept beside its application`}.`,
      });
      await load();
    } catch (e) {
      toast({ title: 'The check did not run', description: friendlyError(e), variant: 'destructive' });
    } finally { setChecking(false); }
  };

  /**
   * The Re-app. and Referral marks (Step 126), laid out like Priority in
   * Candidates Screening: one icon each, in a narrow column of its own on a
   * computer and beside the name on a phone. Re-app. is one mark for another
   * application before or after this one, here or on the website; the
   * applications themselves are named in its tooltip and listed in the
   * window. Referral no longer exists on the website: only these rounds
   * carry it.
   */
  const RepeatMark = ({ e }: { e: ArchiveListEntry }) => (e.others.length > 0 ? (
    <span className="inline-flex align-middle" title={`Applied in another round. ${e.others.map(otherLine).join('; ')}`} aria-label="Applied in another round" data-repeat-mark>
      <History className="h-[1.05rem] w-[1.05rem] shrink-0 text-accent" aria-hidden="true" />
    </span>
  ) : <span className="sr-only">Only this application</span>);
  const ReferralMark = ({ e }: { e: ArchiveListEntry }) => (e.source === 'referral' ? (
    <span className="inline-flex align-middle" title={e.referred_by ? `Referred by ${e.referred_by}` : 'Referred by a member'} aria-label={e.referred_by ? `Referred by ${e.referred_by}` : 'Referred by a member'} data-referral-mark>
      <Handshake className="h-[1.05rem] w-[1.05rem] shrink-0 text-accent" aria-hidden="true" />
    </span>
  ) : <span className="sr-only">Applied through the form</span>);
  const Badge = ({ e }: { e: ArchiveListEntry }) => {
    const s = archiveStatus(e);
    return <span className={`inline-block px-2 py-0.5 text-xs border ${statusBadgeClass(s.tone)}`} data-archive-status>{s.label}</span>;
  };
  const LinkedIn = ({ e }: { e: ArchiveListEntry }) => {
    const profile = safeLinkedInUrl(e.linkedin_url);
    return profile ? (
      <a href={profile} target="_blank" rel="noopener noreferrer" title={`Open ${e.full_name}'s LinkedIn profile`} aria-label={`Open ${e.full_name}'s LinkedIn profile`} className="inline-flex align-middle hover:opacity-100" data-ro>
        <img src={linkedinIcon} alt="" width={18} height={18} className="h-[1.15rem] w-[1.15rem] shrink-0 object-contain opacity-80" />
      </a>
    ) : <span className="text-muted-foreground" aria-label="No LinkedIn profile">-</span>;
  };
  const NoteCount = ({ e }: { e: ArchiveListEntry }) => (e.note_count ? (
    <span className="inline-flex items-center justify-end gap-1 tabular-nums">
      {e.note_count}{e.translated && <Languages className="h-3.5 w-3.5 text-accent" aria-label="Translated from Italian" />}
    </span>
  ) : null);

  return (
    <RegisterPage>
      <Pinned>
        <WorkspacePageHeader
          title="Past Rounds"
          description="The applications of the rounds before the website's form, Fall 2023 to Spring 2026, with their documents and the reviewers' notes."
          actionColumns="row"
          actions={canKeep ? <>
            <Button type="button" variant="outline" className="font-body h-11 lg:h-10" disabled={checking || loading || entries.length === 0} onClick={() => void check()} data-check-register>
              {checking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" />}Check against the register
            </Button>
            {!isMobile && (
              <Button className="font-body h-11 lg:h-10" onClick={() => setImporting(true)} data-import-earlier>
                <Upload className="mr-2 h-4 w-4" aria-hidden="true" />Import past rounds
              </Button>
            )}
          </> : undefined}
        />

        <p className="mb-4 flex max-w-3xl items-start gap-2 font-body text-sm text-muted-foreground" data-archive-promise>
          <History className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <span>Having applied before is read as a positive sign of genuine commitment to the Society; an earlier outcome does not affect the outcome of a new application. Each application is kept four years after its round (Privacy Policy, section 15).</span>
        </p>

        {canKeep && (due.length > 0 || dueSoon.length > 0) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-destructive/30 bg-destructive/5 px-4 py-3 font-body text-sm" role="note" data-archive-due>
            <span className="text-foreground">
              {due.length > 0 ? `${due.length} earlier ${due.length === 1 ? 'application is' : 'applications are'} due for deletion: ${due.length === 1 ? 'its' : 'their'} four years are over.` : ''}
              {due.length > 0 && dueSoon.length > 0 ? ' ' : ''}
              {dueSoon.length > 0 ? `${dueSoon.length} more ${dueSoon.length === 1 ? 'becomes' : 'become'} due within 90 days.` : ''}
            </span>
            <Button type="button" variant="outline" size="sm" className="h-11 lg:h-8" onClick={() => { setRound(ALL); setFilters((f) => ({ ...f, kept: due.length ? ['due'] : ['soon'] })); }}>Show them</Button>
          </div>
        )}

        {/* The toolbar, as Candidates Screening's: the search, the Filters
            button (the column funnels are a computer's), the round. */}
        {!loading && entries.length > 0 && (
          <div className="mb-3 flex flex-col gap-3 sm:flex-row" data-archive-toolbar>
            <div className="relative max-w-md flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input className="h-11 pl-10 font-body lg:h-10" placeholder={showCode ? 'Search by name, email, Bocconi ID or code' : 'Search by name, email or Bocconi ID'} value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search the past rounds" />
            </div>
            <div className="flex items-center gap-2">
              <FilterSheet groups={filterGroups} shown={shown.length} noun={noun} onClearAll={clearFilters} />
              <Select value={round} onValueChange={setRound}>
                <SelectTrigger className="h-11 w-[220px] font-body max-lg:w-auto max-lg:flex-1 lg:h-10" aria-label="Round" data-round-select><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All rounds</SelectItem>
                  {rounds.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
              <HelpDot page="applications-archive" topic="register" />
            </div>
          </div>
        )}
        {!loading && entries.length > 0 && (
          <FilterSummary
            shown={shown.length}
            total={inRound.length}
            noun={noun}
            chips={filterChips(filterGroups, { value: search, clear: () => setSearch('') })}
            onClearAll={clearFilters}
          />
        )}
      </Pinned>

      {loading ? <WorkspaceLoader /> : entries.length === 0 ? (
        <Pinned>
          <Card><CardContent className="py-12 text-center font-body text-muted-foreground">
            <p>No past round has been imported yet.</p>
            {canKeep && <p className="mt-1 text-sm">On a computer, Import past rounds reads the private package prepared from the round sheets.</p>}
          </CardContent></Card>
        </Pinned>
      ) : shown.length === 0 ? (
        <Pinned>
          <Card><CardContent className="py-12 text-center"><p className="font-body text-muted-foreground">No application matches the search and the filters.</p></CardContent></Card>
        </Pinned>
      ) : (
        <>
          {/* On a phone, a card per application, as Candidates Screening's. */}
          <RecordList label="Applications of the past rounds">
            {shown.map((e) => (
              <RecordCard
                key={e.id}
                title={<span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">{e.full_name}{e.others.length > 0 && <RepeatMark e={e} />}{e.source === 'referral' && <ReferralMark e={e} />}</span>}
                aside={<Badge e={e} />}
                lines={<div><span className="text-muted-foreground">First choice </span>{choiceName(e.preferences[0]) || '-'}<span className="text-muted-foreground"> · {e.round_label}</span></div>}
                details={<>
                  <Detail label="Second choice">{choiceName(e.preferences[1]) || '-'}</Detail>
                  <Detail label="Year">{studyYearLabel(e.study_year) || '-'}</Detail>
                  <Detail label="Programme">{e.programme || '-'}</Detail>
                  <Detail label="LinkedIn">
                    {safeLinkedInUrl(e.linkedin_url)
                      ? <a href={safeLinkedInUrl(e.linkedin_url)!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-accent underline underline-offset-2" data-ro>Open the profile<span className="sr-only"> of {e.full_name} (opens in a new tab)</span></a>
                      : <span className="text-muted-foreground">No profile</span>}
                  </Detail>
                  <Detail label="Notes">{e.note_count || 'None'}</Detail>
                  <Detail label="Kept until">{archiveDay(e.keep_until)}</Detail>
                </>}
                actions={<Button type="button" data-ro variant="outline" className="h-11 flex-1" onClick={() => setOpen(e.id)}>Open</Button>}
              />
            ))}
          </RecordList>
          <RegisterFrame>
            <table className="w-full text-left font-body text-sm" data-archive-table>
              <thead className={REGISTER_HEAD}>
                <tr>
                  <th className={`px-3 py-2 font-normal ${REGISTER_FIRST_COLUMN}`}>Name</th>
                  <th className="w-px px-2 py-2 text-center font-normal">In</th>
                  <th className="w-px whitespace-nowrap px-2 py-2 text-center font-normal"><ColumnFilter label="Re-app." options={options.repeat} selected={filters.repeat} onChange={set('repeat')} /></th>
                  <th className="w-px px-2 py-2 text-center font-normal"><ColumnFilter label="Referral" options={options.referral} selected={filters.referral} onChange={set('referral')} /></th>
                  <th className="px-3 py-2 font-normal"><ColumnFilter label="First choice" options={options.division} selected={filters.division} onChange={set('division')} /></th>
                  <th className="px-3 py-2 font-normal"><ColumnFilter label="Year" options={options.year} selected={filters.year} onChange={set('year')} /></th>
                  <th className="px-3 py-2 font-normal"><ColumnFilter label="Programme" options={options.programme} selected={filters.programme} onChange={set('programme')} /></th>
                  <th className="px-3 py-2 font-normal"><ColumnFilter label="Status" options={options.status} selected={filters.status} onChange={set('status')} /></th>
                  <th className="px-3 py-2 text-right font-normal"><MessageSquare className="inline h-3.5 w-3.5" aria-label="Notes" /></th>
                  <th className="px-3 py-2 text-right font-normal">Actions</th>
                </tr>
              </thead>
              <tbody>
                {byRound.map((g) => (
                  <Fragment key={g.key}>
                    {round === ALL && (
                      <tr className="border-t border-separator bg-accent/5" data-round-row>
                        <td colSpan={10} className="px-3 py-1.5 font-serif text-xs uppercase tracking-wider text-accent">{g.label} · {g.rows.length}</td>
                      </tr>
                    )}
                    {g.rows.map((e) => (
                      <tr key={e.id} className="border-t border-separator" data-archive-row>
                        <td className={`whitespace-nowrap px-3 py-2 text-foreground ${REGISTER_FIRST_COLUMN}`}>
                          {e.full_name}
                          {/* Step 126: the email and the code are in the window, not the register. */}
                        </td>
                        <td className="w-px px-2 py-2 text-center"><LinkedIn e={e} /></td>
                        <td className="w-px px-2 py-2 text-center"><RepeatMark e={e} /></td>
                        <td className="w-px px-2 py-2 text-center"><ReferralMark e={e} /></td>
                        <td className="whitespace-nowrap px-3 py-2">{choiceName(e.preferences[0]) || <span className="text-muted-foreground">-</span>}</td>
                        <td className="whitespace-nowrap px-3 py-2">{studyYearLabel(e.study_year) || <span className="text-muted-foreground">-</span>}</td>
                        <td className="max-w-[14rem] truncate whitespace-nowrap px-3 py-2" title={e.programme ?? undefined}>{e.programme || <span className="text-muted-foreground">-</span>}</td>
                        <td className="whitespace-nowrap px-3 py-2"><Badge e={e} /></td>
                        <td className="px-3 py-2 text-right"><NoteCount e={e} /></td>
                        <td className="px-3 py-2 text-right"><Button type="button" data-ro variant="outline" size="sm" onClick={() => setOpen(e.id)}>Open</Button></td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </RegisterFrame>
        </>
      )}

      <ArchiveEntryDialog
        id={open}
        onClose={() => setOpen(null)}
        onOpenOther={(id) => setOpen(id)}
        sequence={sequence}
        onDeleted={(id) => setEntries((list) => list.filter((e) => e.id !== id))}
        onChanged={() => void load()}
      />
      {canKeep && <ArchiveImport open={importing} onOpenChange={setImporting} onImported={() => void load()} />}
    </RegisterPage>
  );
}
