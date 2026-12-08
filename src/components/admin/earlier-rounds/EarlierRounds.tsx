import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, History, Languages, Search, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useIsMobile } from '@/hooks/use-mobile';
import { friendlyError } from '@/lib/errors';
import { workspacePath } from '@/lib/workspace-nav';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { ColumnFilter } from '@/components/admin/ColumnFilter';
import { ClearFilters } from '@/components/shared/ClearFilters';
import { FilterSheet, FilterSummary, filterChips, type FilterGroup } from '@/components/admin/kit/Filters';
import { RecordCard, RecordList, Detail } from '@/components/admin/kit/RecordCard';
import { Pinned, REGISTER_FIRST_COLUMN, REGISTER_HEAD, RegisterFrame, RegisterPage } from '@/components/admin/kit/Register';
import { ArchiveEntryDialog } from '@/components/admin/earlier-rounds/ArchiveEntryDialog';
import { ArchiveImport } from '@/components/admin/earlier-rounds/ArchiveImport';
import {
  ARCHIVE_KIND_LABELS, ARCHIVE_KINDS, STAGE_LABELS, archiveDay, divisionName, isDue, isDueSoon, listArchive, otherLine, outcomeLabel,
  type ArchiveListEntry,
} from '@/lib/application-archive';

// =====================================================================
// RECRUITING > CANDIDATES SCREENING > EARLIER ROUNDS (Step 125).
// ---------------------------------------------------------------------
// The rounds before the website's application form, Fall 2023 to Spring
// 2026, one row per application: the divisions asked for, the outcome,
// the documents kept (CV, cover letter, written answer) and the
// reviewers' notes, each opened in its own window. Read by every role
// that reads Candidates Screening (it shares that page's permission);
// imported and deleted by the President, the Vice President and the
// association account.
//
// A candidate who applies again is marked in Candidates Screening
// (Applied before), and a row here says when the same person applied
// again. Each application is kept four years after its round (Privacy
// Policy, section 15): the page says which are due for deletion, and
// nothing is deleted without a press.
// =====================================================================

const OUTCOME_FILTER: Array<{ value: string; label: string }> = [
  { value: 'accepted', label: 'Accepted or joined' },
  { value: 'rejected', label: 'Not accepted' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'none', label: 'Not recorded' },
];

export default function EarlierRounds() {
  const { session } = useAuth();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const [entries, setEntries] = useState<ArchiveListEntry[]>([]);
  const [canKeep, setCanKeep] = useState(false);
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [filters, setFilters] = useState<Record<'round' | 'division' | 'outcome' | 'kept', string[]>>({ round: [], division: [], outcome: [], kept: [] });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await listArchive(session);
      setEntries(r.entries);
      setCanKeep(r.can_keep);
      setToday(r.today);
    } catch (e) {
      toast({ title: 'The earlier rounds did not load', description: friendlyError(e), variant: 'destructive' });
    } finally { setLoading(false); }
  }, [session, toast]);
  useEffect(() => { void load(); }, [load]);

  const set = (key: keyof typeof filters) => (next: string[]) => setFilters((f) => ({ ...f, [key]: next }));
  const clearFilters = () => { setFilters({ round: [], division: [], outcome: [], kept: [] }); setSearch(''); };

  const rounds = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of entries) seen.set(e.round_key, e.round_label);
    return [...seen.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [entries]);
  const due = useMemo(() => entries.filter((e) => today && isDue(e.keep_until, today)), [entries, today]);
  const dueSoon = useMemo(() => entries.filter((e) => today && !isDue(e.keep_until, today) && isDueSoon(e.keep_until, today)), [entries, today]);

  const options = useMemo(() => ({
    round: rounds.map(([value, label]) => ({ value, label })),
    division: ['equity', 'investment', 'macro', 'portfolio', 'quant'].map((d) => ({ value: d, label: divisionName(d) })),
    outcome: OUTCOME_FILTER,
    kept: [
      { value: 'due', label: 'Due for deletion' },
      { value: 'soon', label: 'Due within 90 days' },
      { value: 'again', label: 'Applied again' },
      { value: 'referral', label: 'Referral' },
    ],
  }), [rounds]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (q && !e.full_name.toLowerCase().includes(q)) return false;
      if (filters.round.length && !filters.round.includes(e.round_key)) return false;
      if (filters.division.length && !filters.division.includes(e.preferences[0] ?? '')) return false;
      if (filters.outcome.length && !filters.outcome.includes(e.outcome ?? 'none')) return false;
      if (filters.kept.length) {
        const tags = [
          today && isDue(e.keep_until, today) ? 'due' : '',
          today && isDueSoon(e.keep_until, today) ? 'soon' : '',
          e.others.length ? 'again' : '',
          e.source === 'referral' ? 'referral' : '',
        ];
        if (!filters.kept.some((k) => tags.includes(k))) return false;
      }
      return true;
    });
  }, [entries, filters, search, today]);

  const filterGroups: FilterGroup[] = [
    { key: 'round', label: 'Round', options: options.round, selected: filters.round, onChange: set('round') },
    { key: 'division', label: 'First choice', options: options.division, selected: filters.division, onChange: set('division') },
    { key: 'outcome', label: 'Outcome', options: options.outcome, selected: filters.outcome, onChange: set('outcome') },
    { key: 'kept', label: 'Marked', options: options.kept, selected: filters.kept, onChange: set('kept') },
  ];
  const activeFilters = Object.values(filters).reduce((n, v) => n + v.length, 0) + (search.trim() ? 1 : 0);
  const byRound = useMemo(() => {
    const groups: Array<{ key: string; label: string; rows: ArchiveListEntry[] }> = [];
    for (const e of shown) {
      const g = groups.find((x) => x.key === e.round_key) ?? (groups.push({ key: e.round_key, label: e.round_label, rows: [] }), groups[groups.length - 1]);
      g.rows.push(e);
    }
    return groups;
  }, [shown]);

  const Marks = ({ e }: { e: ArchiveListEntry }) => (
    <>
      {e.source === 'referral' && (
        <span className="ml-2 inline-flex items-center border border-separator px-1.5 py-0.5 align-middle text-[10px] uppercase tracking-wide text-muted-foreground" title={e.referred_by ? `Referred by ${e.referred_by}` : 'Referral'} data-referral>
          Referral
        </span>
      )}
      {e.others.length > 0 && (
        <span className="ml-2 inline-flex items-center gap-1 border border-accent/30 bg-accent/5 px-1.5 py-0.5 align-middle text-[10px] uppercase tracking-wide text-accent" title={e.others.map(otherLine).join('; ')} data-applied-again>
          <History className="h-3 w-3" aria-hidden="true" />Applied again<span className="sr-only">: {e.others.map(otherLine).join('; ')}</span>
        </span>
      )}
    </>
  );
  const Docs = ({ e }: { e: ArchiveListEntry }) => {
    const have = ARCHIVE_KINDS.filter((k) => e.files[k] > 0);
    if (!have.length) return <span className="text-muted-foreground">-</span>;
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <FileText className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        {have.map((k) => ARCHIVE_KIND_LABELS[k]).join(', ')}
      </span>
    );
  };
  const Notes = ({ e }: { e: ArchiveListEntry }) => (e.note_count ? (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      {e.note_count}{e.translated && <Languages className="h-3.5 w-3.5 text-accent" aria-label="Translated from Italian" />}
    </span>
  ) : <span className="text-muted-foreground">-</span>);

  return (
    <div>
      <WorkspacePageHeader
        title="Earlier Rounds"
        description="The applications of the rounds before the website’s form, Fall 2023 to Spring 2026, with their documents and the reviewers’ notes."
        actionColumns="row"
        actions={<>
          <Button asChild variant="outline" className="font-body h-11 lg:h-10" data-back-to-screening>
            <Link to={workspacePath('applications', 'applications-screening')}><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Back to Candidates Screening</Link>
          </Button>
          {canKeep && !isMobile && (
            <Button className="font-body h-11 lg:h-10" onClick={() => setImporting(true)} data-import-earlier>
              <Upload className="mr-2 h-4 w-4" aria-hidden="true" />Import earlier rounds
            </Button>
          )}
        </>}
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
          <Button type="button" variant="outline" size="sm" className="h-11 lg:h-8" onClick={() => setFilters((f) => ({ ...f, kept: due.length ? ['due'] : ['soon'] }))}>Show them</Button>
        </div>
      )}

      {loading ? <WorkspaceLoader /> : entries.length === 0 ? (
        <Card><CardContent className="py-12 text-center font-body text-muted-foreground">
          <p>No earlier round has been imported yet.</p>
          {canKeep && <p className="mt-1 text-sm">On a computer, Import earlier rounds reads the private package prepared from the round sheets.</p>}
        </CardContent></Card>
      ) : (
        <RegisterPage>
          <Pinned>
            <div className="mb-3 flex flex-col gap-3 font-body sm:flex-row sm:flex-wrap sm:items-center" data-archive-toolbar>
              <div className="relative min-w-[220px] max-w-md flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input className="h-11 pl-10 font-body lg:h-10" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search the earlier applications" />
              </div>
              <FilterSheet groups={filterGroups} shown={shown.length} noun={{ one: 'application', many: 'applications' }} onClearAll={clearFilters} />
              <ClearFilters count={activeFilters} onClear={clearFilters} size="sm" className="max-lg:h-11" />
              <HelpDot page="applications-archive" topic="register" />
            </div>
            <FilterSummary
              shown={shown.length}
              total={entries.length}
              noun={{ one: 'application', many: 'applications' }}
              chips={filterChips(filterGroups, { value: search, clear: () => setSearch('') })}
              onClearAll={clearFilters}
            />
          </Pinned>

          {shown.length === 0 ? (
            <Pinned><p className="py-8 text-center font-body text-sm text-muted-foreground">No earlier application matches the search and the filters.</p></Pinned>
          ) : (
            <>
              <Pinned>
                <div className="space-y-4 lg:hidden">
                  {byRound.map((g) => (
                    <section key={g.key} aria-label={g.label}>
                      <h3 className="mb-2 font-serif text-xs uppercase tracking-wider text-accent">{g.label} · {g.rows.length}</h3>
                      <RecordList label={`Applications, ${g.label}`}>
                        {g.rows.map((e) => (
                          <RecordCard
                            key={e.id}
                            title={<button type="button" data-ro className="text-left text-accent underline-offset-2 hover:underline" onClick={() => setOpen(e.id)}>{e.full_name}</button>}
                            meta={[e.source === 'referral' ? 'Referral' : 'Online form', divisionName(e.preferences[0])].filter(Boolean).join(' · ')}
                            aside={<span className="text-xs text-muted-foreground">{outcomeLabel(e)}</span>}
                            lines={<><Marks e={e} /><div className="mt-1"><Docs e={e} /></div></>}
                            details={<>
                              <Detail label="Year">{e.study_year || '-'}</Detail>
                              <Detail label="Programme">{e.programme || '-'}</Detail>
                              <Detail label="Stage reached">{e.stage ? STAGE_LABELS[e.stage] ?? e.stage : '-'}</Detail>
                              <Detail label="Notes"><Notes e={e} /></Detail>
                              <Detail label="Kept until">{archiveDay(e.keep_until)}</Detail>
                            </>}
                            actions={<Button type="button" data-ro variant="outline" size="sm" className="h-11" onClick={() => setOpen(e.id)}>Open</Button>}
                          />
                        ))}
                      </RecordList>
                    </section>
                  ))}
                </div>
              </Pinned>
              <RegisterFrame>
                <table className="w-full text-left font-body text-sm" data-archive-table>
                  <thead className={REGISTER_HEAD}>
                    <tr>
                      <th className={`px-3 py-2 font-normal ${REGISTER_FIRST_COLUMN}`}>Name</th>
                      <th className="px-3 py-2 font-normal"><ColumnFilter label="Round" options={options.round} selected={filters.round} onChange={set('round')} /></th>
                      <th className="px-3 py-2 font-normal"><ColumnFilter label="First choice" options={options.division} selected={filters.division} onChange={set('division')} /></th>
                      <th className="px-3 py-2 font-normal">Year and programme</th>
                      <th className="px-3 py-2 font-normal">Stage reached</th>
                      <th className="px-3 py-2 font-normal"><ColumnFilter label="Outcome" options={options.outcome} selected={filters.outcome} onChange={set('outcome')} /></th>
                      <th className="px-3 py-2 font-normal">Documents</th>
                      <th className="px-3 py-2 font-normal">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byRound.map((g) => (
                      <Fragment key={g.key}>
                        <tr className="border-t border-separator bg-accent/5">
                          <td colSpan={8} className="px-3 py-1.5 font-serif text-xs uppercase tracking-wider text-accent">{g.label} · {g.rows.length}</td>
                        </tr>
                        {g.rows.map((e) => (
                          <tr key={e.id} className="cursor-pointer border-t border-separator hover:bg-muted/40" onClick={() => setOpen(e.id)} data-archive-row>
                            <td className={`px-3 py-2 ${REGISTER_FIRST_COLUMN}`}>
                              <button type="button" data-ro className="text-left text-foreground hover:text-accent" onClick={(ev) => { ev.stopPropagation(); setOpen(e.id); }}>{e.full_name}</button>
                              <Marks e={e} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-2">{e.round_label}</td>
                            <td className="px-3 py-2">{divisionName(e.preferences[0]) || '-'}</td>
                            <td className="px-3 py-2 text-muted-foreground">{[e.study_year, e.programme].filter(Boolean).join(', ') || '-'}</td>
                            <td className="px-3 py-2 text-muted-foreground">{e.stage ? STAGE_LABELS[e.stage] ?? e.stage : '-'}</td>
                            <td className="px-3 py-2">{outcomeLabel(e)}</td>
                            <td className="px-3 py-2"><Docs e={e} /></td>
                            <td className="px-3 py-2"><Notes e={e} /></td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </RegisterFrame>
            </>
          )}
        </RegisterPage>
      )}

      <ArchiveEntryDialog
        id={open}
        onClose={() => setOpen(null)}
        onOpenOther={(id) => setOpen(id)}
        onDeleted={(id) => setEntries((list) => list.filter((e) => e.id !== id))}
      />
      {canKeep && <ArchiveImport open={importing} onOpenChange={setImporting} onImported={() => void load()} />}
    </div>
  );
}
