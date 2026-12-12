import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Plus, Lock, Loader2, Download, Search, FileText, Paperclip, ArrowUp, ArrowDown, ChevronsUpDown } from 'lucide-react';
import { downloadCSV } from '@/lib/download-utils';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import {
  listTreasury, addTreasuryEntry, attachTreasuryReceipt, receiptProblem, treasuryReceiptUrl,
  type TreasuryEntry,
} from '@/lib/ops-api';
import { semesterOf, currentSemester } from '@/lib/semester';
import { useAccess } from '@/hooks/useAccess';
import { dayMonthYear } from '@/lib/workspace-dates';
import { friendlyError } from '@/lib/errors';
import { RecordCard, RecordList, Detail } from '@/components/admin/kit/RecordCard';
import { ColumnFilter } from '@/components/admin/ColumnFilter';
import { FilterSheet, FilterSummary, filterChips, type FilterGroup } from '@/components/admin/kit/Filters';
import { ClearFilters } from '@/components/shared/ClearFilters';
import { Pinned, REGISTER_FIRST_COLUMN, REGISTER_HEAD, RegisterFrame, RegisterPage } from '@/components/admin/kit/Register';
import {
  TREASURY_SORTS, treasuryFilterOptions, treasuryRows,
  type TreasuryFilters, type TreasurySort,
} from '@/lib/treasury-register';

// =====================================================================
// OPERATIONS > TREASURY: the association's cash-flow register.
// ---------------------------------------------------------------------
// Append-only: an entry is never edited or removed; a mistake is put
// right with a new entry. Read by semester, newest first.
//
// STEP 119. The register has the workspace's full toolkit: a search
// (description, source, semester, amount, receipt), a filter on every
// column that has something to choose (flow, source, semester, entry
// type, receipt) in the column's head on a computer and in the Filters
// sheet on a phone, the filters that are on named above the list, and
// a sort by date or amount. The rules live in lib/treasury-register.ts.
//
// RECEIPTS (Step 119). An entry can carry its receipt, a PDF of at most
// 10 MB: chosen in the New entry window, or attached afterwards with
// Attach receipt on the entry. It opens through a link that lasts five
// minutes. The amounts never change; a receipt attached by mistake is
// replaced the same way (the earlier file is kept, the Activity Log says
// who attached what).
// =====================================================================

const eur = (n: number) => `€${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const NO_FILTERS: TreasuryFilters = { flow: [], source: [], semester: [], kind: [], receipt: [] };

export default function Treasury() {
  const { session } = useAuth();
  const { canManage } = useAccess();
  // Reading the register is not permission to add to it. The Heads of Asset
  // Management and of Division hold `ops-treasury` at 'view': they read every
  // figure and every semester, and the server refuses an entry from them, so
  // the button that would be refused is not drawn in the first place.
  const canRecord = canManage('ops-treasury');
  // Exporting the register goes with recording in it (Step 124): the same
  // four accounts by default (the association account, the President, the
  // Vice President and the Head of Operations), and whoever the President
  // gives Treasury in full in Role Permissions.
  const canExport = canRecord;
  const { toast } = useToast();
  const [entries, setEntries] = useState<TreasuryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ amount: '', flow: 'in' as 'in' | 'out', description: '', source: '', execution_date: new Date().toISOString().slice(0, 10) });
  const [receipt, setReceipt] = useState<File | null>(null);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<TreasuryFilters>(NO_FILTERS);
  const [sort, setSort] = useState<TreasurySort>('date-desc');
  // Attaching to an entry already recorded: which one the file picker is for.
  const attachFor = useRef<TreasuryEntry | null>(null);
  const attachInput = useRef<HTMLInputElement>(null);
  const [attaching, setAttaching] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try { setEntries(await listTreasury(session)); }
    catch (e) { toast({ title: 'Failed to load', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const balance = useMemo(() => entries.reduce((s, e) => s + Number(e.amount), 0), [entries]);
  const options = useMemo(() => treasuryFilterOptions(entries), [entries]);
  const shown = useMemo(() => treasuryRows(entries, search, filters, sort), [entries, search, filters, sort]);
  const set = (key: keyof TreasuryFilters) => (next: string[]) => setFilters((f) => ({ ...f, [key]: next }));
  const filterGroups: FilterGroup[] = [
    { key: 'flow', label: 'Flow', options: options.flow, selected: filters.flow, onChange: set('flow') },
    { key: 'source', label: 'Source', options: options.source, selected: filters.source, onChange: set('source') },
    { key: 'semester', label: 'Semester', options: options.semester, selected: filters.semester, onChange: set('semester') },
    { key: 'kind', label: 'Entry', options: options.kind, selected: filters.kind, onChange: set('kind') },
    { key: 'receipt', label: 'Receipt', options: options.receipt, selected: filters.receipt, onChange: set('receipt') },
  ];
  const activeFilters = filterGroups.filter((g) => g.selected.length > 0).length + (search.trim() ? 1 : 0);
  const clearFilters = () => { setSearch(''); setFilters(NO_FILTERS); };
  const filtering = activeFilters > 0;

  const exportCsv = () => {
    if (!entries.length) { toast({ title: 'Nothing to export' }); return; }
    const rows = entries.map((e) => ({
      execution_date: e.execution_date,
      registration_date: e.registration_date ? new Date(e.registration_date).toISOString().slice(0, 10) : '',
      description: e.description,
      source: e.source || 'manual',
      academic_semester: e.academic_semester || '',
      flow: e.flow === 'out' ? 'Outflow' : 'Inflow',
      amount: Number(e.amount).toFixed(2),
      entry_type: e.is_auto ? 'automatic' : 'manual',
      receipt: e.receipt_path ? 'yes' : 'no',
    }));
    downloadCSV(rows, [
      { key: 'execution_date', header: 'Execution date' },
      { key: 'registration_date', header: 'Registration date' },
      { key: 'description', header: 'Description' },
      { key: 'source', header: 'Source' },
      { key: 'academic_semester', header: 'Semester' },
      { key: 'flow', header: 'Flow' },
      { key: 'amount', header: 'Amount (EUR)' },
      { key: 'entry_type', header: 'Entry type' },
      { key: 'receipt', header: 'Receipt' },
    ], `minerva-treasury-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  // Group entries by semester (each semester may have a different leadership
  // team, so the register reads semester by semester), newest first. The
  // groups follow the rows the search and the filters leave.
  const semesterGroups = useMemo(() => {
    const map = new Map<string, { label: string; sort: number; rows: TreasuryEntry[]; net: number }>();
    for (const e of shown) {
      const s = semesterOf(e.execution_date);
      const g = map.get(s.key) ?? { label: s.label, sort: s.sort, rows: [], net: 0 };
      g.rows.push(e); g.net += Number(e.amount);
      map.set(s.key, g);
    }
    const groups = [...map.values()];
    // Newest semester first, except when sorted by date from the oldest.
    return groups.sort((a, b) => (sort === 'date-asc' ? a.sort - b.sort : b.sort - a.sort));
  }, [shown, sort]);

  const replaceEntry = (fresh: TreasuryEntry) => setEntries((prev) => prev.map((e) => (e.id === fresh.id ? { ...e, ...fresh } : e)));

  const submit = async () => {
    const amt = Number(form.amount);
    if (!amt || amt <= 0) { toast({ title: 'Enter a positive amount', variant: 'destructive' }); return; }
    if (!form.description.trim()) { toast({ title: 'A description is required', variant: 'destructive' }); return; }
    const problem = receipt ? receiptProblem(receipt) : null;
    if (problem) { toast({ title: 'Check the receipt', description: problem, variant: 'destructive' }); return; }
    setBusy(true);
    try {
      const added = await addTreasuryEntry(session, { amount: amt, flow: form.flow, description: form.description.trim(), source: form.source || null, execution_date: form.execution_date });
      let receiptNote = '';
      if (receipt && added?.entry?.id) {
        try { await attachTreasuryReceipt(session, added.entry.id, receipt); receiptNote = ' with its receipt'; }
        catch (e) {
          toast({ title: 'Entry recorded, receipt not attached', description: `${friendlyError(e)} Attach it from the entry with Attach receipt.`, variant: 'destructive' });
          receiptNote = '';
        }
      }
      toast({ title: `Entry recorded${receiptNote}` });
      setConfirmOpen(false); setDialogOpen(false);
      setForm({ amount: '', flow: 'in', description: '', source: '', execution_date: new Date().toISOString().slice(0, 10) });
      setReceipt(null);
      await load();
    } catch (e) { toast({ title: 'Could not record', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setBusy(false); }
  };

  const pickReceiptFor = (e: TreasuryEntry) => {
    attachFor.current = e;
    if (attachInput.current) { attachInput.current.value = ''; attachInput.current.click(); }
  };
  const onAttachChosen = async (file: File | null) => {
    const e = attachFor.current;
    attachFor.current = null;
    if (!e || !file) return;
    const problem = receiptProblem(file);
    if (problem) { toast({ title: 'Check the receipt', description: problem, variant: 'destructive' }); return; }
    setAttaching(e.id);
    try {
      const fresh = await attachTreasuryReceipt(session, e.id, file);
      replaceEntry(fresh);
      toast({ title: e.receipt_path ? 'Receipt replaced' : 'Receipt attached' });
    } catch (err) { toast({ title: 'The receipt was not attached', description: friendlyError(err), variant: 'destructive' }); }
    finally { setAttaching(null); }
  };
  const openReceipt = async (e: TreasuryEntry) => {
    // The tab opens inside the click, so no browser blocks it; the link
    // that lasts five minutes is put in it as soon as it arrives.
    const tab = window.open('about:blank', '_blank');
    setOpening(e.id);
    try {
      const url = await treasuryReceiptUrl(session, e.id);
      if (tab) { tab.opener = null; tab.location.href = url; } else window.location.assign(url);
    } catch (err) {
      tab?.close();
      toast({ title: 'The receipt did not open', description: friendlyError(err), variant: 'destructive' });
    } finally { setOpening(null); }
  };

  /** The receipt's control: open it, or attach one where the role records entries. */
  const ReceiptControl = ({ e, compact = false }: { e: TreasuryEntry; compact?: boolean }) => {
    if (e.receipt_path) {
      return (
        <span className="inline-flex items-center gap-1">
          <Button type="button" data-ro variant="ghost" size="sm" className={`font-body text-accent ${compact ? 'h-8 px-2' : 'h-11 px-3 lg:h-8'}`} onClick={() => void openReceipt(e)} disabled={opening === e.id} title={e.receipt_name || 'Open the receipt'} aria-label={`Open the receipt of ${e.description}`}>
            {opening === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}<span className="ml-1.5">PDF</span>
          </Button>
          {canRecord && (
            <Button type="button" variant="ghost" size="sm" className={`font-body text-muted-foreground ${compact ? 'h-8 px-2' : 'h-11 px-3 lg:h-8'}`} onClick={() => pickReceiptFor(e)} disabled={attaching === e.id} title="Replace the receipt" aria-label={`Replace the receipt of ${e.description}`}>
              {attaching === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
            </Button>
          )}
        </span>
      );
    }
    if (!canRecord) return <span className="text-muted-foreground">-</span>;
    return (
      <Button type="button" variant="outline" size="sm" className={`font-body ${compact ? 'h-8 px-2' : 'h-11 px-3 lg:h-8'}`} onClick={() => pickReceiptFor(e)} disabled={attaching === e.id} aria-label={`Attach a receipt to ${e.description}`}>
        {attaching === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}<span className="ml-1.5">Attach receipt</span>
      </Button>
    );
  };

  const SortButton = ({ by, label }: { by: 'date' | 'amount'; label: string }) => {
    const on = sort.startsWith(by);
    const next: TreasurySort = sort === `${by}-desc` ? `${by}-asc` as TreasurySort : `${by}-desc` as TreasurySort;
    return (
      <button type="button" data-ro className="inline-flex h-5 w-5 items-center justify-center hover:text-accent" onClick={() => setSort(next)} title={`Sort by ${label.toLowerCase()}`} aria-label={`Sort by ${label.toLowerCase()}`}>
        {on ? (sort.endsWith('asc') ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ChevronsUpDown className="h-3 w-3 opacity-50" />}
      </button>
    );
  };

  return (
    <div>
      <WorkspacePageHeader
        title="Treasury"
        description="The association's cash-flow register, by semester."
        // The buttons go to the header as they are, as on every other page:
        // it stacks them in its column on a computer and keeps them in a row
        // on a phone. Wrapped in a row of their own they were wider than the
        // column and pushed the page sideways (Step 104).
        actions={(canExport || canRecord) ? <>
          {canExport && <Button variant="outline" className="font-body h-11 lg:h-10" onClick={exportCsv}><Download className="h-4 w-4 mr-2" />Download CSV</Button>}
          {canRecord && <Button className="font-body h-11 lg:h-10" onClick={() => setDialogOpen(true)}><Plus className="h-4 w-4 mr-2" />New entry</Button>}
        </> : undefined} />

      <Card className="mb-6 max-w-xs"><CardContent className="py-4">
        <div className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">Current balance <HelpDot page="ops-treasury" topic="immutability" /></div>
        <div className={`font-serif text-2xl ${balance < 0 ? 'text-destructive' : 'text-accent'}`}>{eur(balance)}</div>
      </CardContent></Card>

      {/* One file picker for Attach receipt on any entry. */}
      <input ref={attachInput} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(ev) => void onAttachChosen(ev.target.files?.[0] ?? null)} />

      {loading ? <WorkspaceLoader /> : entries.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><p className="font-body text-muted-foreground">No entries yet.</p></CardContent></Card>
      ) : (
        <RegisterPage>
          <Pinned>
            {/* The toolbar: search, the phone's filters, and one press back. */}
            <div className="mb-3 flex flex-col sm:flex-row gap-3 sm:items-center flex-wrap font-body" data-treasury-toolbar>
              <div className="relative max-w-md flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <Input className="pl-10 font-body h-11 lg:h-10" placeholder="Search the entries" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search the treasury register" />
              </div>
              <FilterSheet groups={filterGroups} shown={shown.length} noun={{ one: 'entry', many: 'entries' }} onClearAll={clearFilters} />
              <div className="lg:hidden">
                <Select value={sort} onValueChange={(v) => setSort(v as TreasurySort)}>
                  <SelectTrigger className="h-11 font-body" aria-label="Order of the entries"><SelectValue /></SelectTrigger>
                  <SelectContent>{TREASURY_SORTS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <ClearFilters count={activeFilters} onClear={clearFilters} size="sm" className="max-lg:h-11" />
              <HelpDot page="ops-treasury" topic="register" />
            </div>
            <FilterSummary
              shown={shown.length}
              total={entries.length}
              noun={{ one: 'entry', many: 'entries' }}
              chips={filterChips(filterGroups, { value: search, clear: () => setSearch('') })}
              onClearAll={clearFilters}
              note={filtering ? 'each semester’s net counting only these' : undefined}
            />
          </Pinned>

          {shown.length === 0 ? (
            <Pinned><p className="py-8 text-center font-body text-sm text-muted-foreground">No entry matches the search and the filters.</p></Pinned>
          ) : (
            <>
              {/* On a phone a card per entry under its semester, the amount on
                  the right; on a computer the table (Step 98). Entries are
                  never edited, so a card's only action is its receipt. */}
              <Pinned>
                <div className="space-y-4 lg:hidden">
                  {semesterGroups.map((g) => (
                    <section key={g.label} aria-label={g.label}>
                      <h3 className="mb-2 flex items-baseline justify-between gap-3 font-body">
                        <span className="font-serif text-xs uppercase tracking-wider text-accent">{g.label}{g.label === currentSemester().label ? ' · current semester' : ''}</span>
                        <span className={`whitespace-nowrap text-xs tabular-nums ${g.net < 0 ? 'text-destructive' : 'text-green-700'}`}>net {eur(g.net)}</span>
                      </h3>
                      <RecordList label={`Entries, ${g.label}`}>
                        {g.rows.map((e) => (
                          <RecordCard
                            key={e.id}
                            title={e.description}
                            meta={[dayMonthYear(e.execution_date), e.source].filter(Boolean).join(' · ')}
                            aside={<span className={`whitespace-nowrap tabular-nums ${Number(e.amount) < 0 ? 'text-destructive' : 'text-green-700'}`}>{eur(Number(e.amount))}</span>}
                            lines={e.is_auto ? <span className="inline-flex items-center text-xs text-muted-foreground"><Lock className="h-3 w-3 mr-1" />auto</span> : undefined}
                            details={<>
                              {e.academic_semester && <Detail label="Semester">{e.academic_semester}</Detail>}
                              <Detail label="Receipt"><ReceiptControl e={e} /></Detail>
                            </>}
                          />
                        ))}
                      </RecordList>
                    </section>
                  ))}
                </div>
              </Pinned>
              <RegisterFrame>
                <table className="w-full text-left font-body text-sm">
                  <thead className={REGISTER_HEAD}>
                    <tr>
                      <th className={`px-3 py-2 font-normal ${REGISTER_FIRST_COLUMN}`}><span className="inline-flex items-center gap-1">Execution <SortButton by="date" label="Date" /></span></th>
                      <th className="px-3 py-2 font-normal"><ColumnFilter label="Description" options={options.kind} selected={filters.kind} onChange={set('kind')} /></th>
                      <th className="px-3 py-2 font-normal"><ColumnFilter label="Source" options={options.source} selected={filters.source} onChange={set('source')} /></th>
                      <th className="px-3 py-2 font-normal"><ColumnFilter label="Semester" options={options.semester} selected={filters.semester} onChange={set('semester')} /></th>
                      <th className="px-3 py-2 font-normal"><ColumnFilter label="Receipt" options={options.receipt} selected={filters.receipt} onChange={set('receipt')} /></th>
                      <th className="px-3 py-2 font-normal text-right"><span className="inline-flex items-center justify-end gap-1"><ColumnFilter label="Amount" options={options.flow} selected={filters.flow} onChange={set('flow')} /><SortButton by="amount" label="Amount" /></span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {semesterGroups.map((g) => (
                      <Fragment key={g.label}>
                        {/* Semester divider: one leadership team per semester. */}
                        <tr className="border-t border-separator bg-accent/5">
                          <td colSpan={5} className="px-3 py-1.5 font-serif text-accent uppercase tracking-wider text-xs">
                            {g.label}{g.label === currentSemester().label ? ' · current semester' : ''}
                          </td>
                          <td className={`px-3 py-1.5 text-right text-xs whitespace-nowrap ${g.net < 0 ? 'text-destructive' : 'text-green-700'}`}>net {eur(g.net)}</td>
                        </tr>
                        {g.rows.map((e) => (
                          <tr key={e.id} className="border-t border-separator">
                            <td className={`px-3 py-2 whitespace-nowrap ${REGISTER_FIRST_COLUMN}`}>{dayMonthYear(e.execution_date)}</td>
                            <td className="px-3 py-2 text-foreground">{e.description}{e.is_auto && <span className="ml-2 text-xs text-muted-foreground inline-flex items-center"><Lock className="h-3 w-3 mr-1" />auto</span>}</td>
                            <td className="px-3 py-2">{e.source || '-'}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{e.academic_semester || '-'}</td>
                            <td className="px-3 py-1 whitespace-nowrap"><ReceiptControl e={e} compact /></td>
                            <td className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${Number(e.amount) < 0 ? 'text-destructive' : 'text-green-700'}`}>{eur(Number(e.amount))}</td>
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

      {/* New entry */}
      <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) setReceipt(null); }}>
        <DialogContent aria-describedby={undefined} className="max-w-md ws-form-touch">
          <DialogHeader><DialogTitle className="font-serif">New cash-flow entry</DialogTitle></DialogHeader>
          <div className="space-y-3 font-body">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Flow</Label>
                <Select value={form.flow} onValueChange={(v) => setForm({ ...form, flow: v as 'in' | 'out' })}>
                  <SelectTrigger aria-label="Flow"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="in">Inflow (+)</SelectItem><SelectItem value="out">Outflow (−)</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Amount (€)</Label><Input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" /></div>
            </div>
            <div className="space-y-1"><Label>Execution date</Label><Input type="date" value={form.execution_date} onChange={(e) => setForm({ ...form, execution_date: e.target.value })} /></div>
            <div className="space-y-1"><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What is this for?" /></div>
            <div className="space-y-1"><Label>Source / reason</Label><Input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="e.g. CASA funding, sponsorship" /></div>
            <div className="space-y-1" data-treasury-receipt-field>
              <Label htmlFor="treasury-receipt">Receipt (PDF, optional)</Label>
              <Input id="treasury-receipt" type="file" accept="application/pdf,.pdf" className="h-11 lg:h-10 pt-2" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
              <p className="text-xs text-muted-foreground">{receipt ? `${receipt.name}, attached when the entry is recorded.` : 'Up to 10 MB. It can also be attached later from the entry.'}</p>
            </div>
            <Button className="w-full" onClick={() => setConfirmOpen(true)}>Review & record</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm this entry</AlertDialogTitle>
            <AlertDialogDescription>
              You are recording {form.flow === 'out' ? 'an outflow of −' : 'an inflow of +'}€{form.amount || '0'}, “{form.description}”{receipt ? ', with its receipt' : ''}. Treasury entries <strong>cannot be removed or edited later</strong>. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 lg:h-10">Cancel</AlertDialogCancel>
            <AlertDialogAction className="h-11 lg:h-10" onClick={submit} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Record entry'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
