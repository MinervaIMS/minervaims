import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp, CircleHelp, LineChart, Loader2, Search, Undo2, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useLatestSession } from '@/hooks/use-latest-session';
import { friendlyError } from '@/lib/errors';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { ColumnFilter } from '@/components/admin/ColumnFilter';
import { FilterSheet, FilterSummary, filterChips, type FilterGroup } from '@/components/admin/kit/Filters';
import { SortHeader } from '@/components/admin/kit/SortHeader';
import { sortState, type SortState } from '@/components/admin/kit/sort';
import { Pinned, REGISTER_FIRST_COLUMN, REGISTER_HEAD, RegisterFrame, RegisterPage } from '@/components/admin/kit/Register';
import { Detail, RecordCard, RecordList } from '@/components/admin/kit/RecordCard';
import { bringBack, leaveOut, readNetwork, type NetworkPerson, type NetworkRead } from '@/lib/people-network-api';
import NetworkMap from './network/NetworkMap';
import NetworkTrend, { type TrendSeries } from './network/NetworkTrend';
import PersonPanel from './network/PersonPanel';
import PersonSearch from './network/PersonSearch';
import {
  DIVISIONS, FACTORS, TIE_TABLE, dateTime, divisionColour, divisionLabel, divisionsOf, factorOf, fold, groupsLine,
  movingUp, periodOf, plural, positionIn, semesterOrder, shortDate, tiesByPerson, timeOf, type Factor,
} from './network/network-view';

// =====================================================================
// PEOPLE > NETWORK ANALYSIS (Steps 111 and 112; renamed in Step 127).
// ---------------------------------------------------------------------
// Who is well connected in the Society, past and present, and so whom to
// ask: everyone who is or was a member, tied to the people they wrote a
// report with, served on a Board with, shared a division with, or
// interviewed as new joiners, and lightly to the President and the
// Vice-President of their semesters, each kind of tie with its own weight
// (after Soda, Iorio and Rizzo, Social Networks, 2025).
//
// SIMPLE ON PURPOSE (Step 112). One overall position per person, with the
// three things that make it up shown in the person's window and never as
// rankings of their own; semesters only, no weekly points; nobody picked
// in advance for the lines over time; people grouped by their division,
// not by communities named after single members. The members are peers:
// the page shows who is well connected, it does not rank merit.
//
// Open to the Board and the alumni, advisors merged into them since Step
// 128 (the role matrix, `people-network`); the President and the Vice-President also leave out a person
// who objected. The analysis runs on the server by itself, twice a month
// (once in January, July and August); the page only shows it.
////
// STEP 127, ONE PAGE TO READ AND ONE TO FOLLOW. Two tabs that look like
// tabs: Well connected (the map first, with a full-screen view, then the
// list, ordered and filtered from its header row) and Over time. How it
// works is no longer a page: a button beside the tabs opens it in a
// window, wherever the reader is. A successful referral is a tie of its
// own (0.75), read from the past rounds as they are imported.
// =====================================================================

type View = 'people' | 'time';
const VIEWS: { value: View; label: string; icon: typeof Users }[] = [
  { value: 'people', label: 'Well connected', icon: Users },
  { value: 'time', label: 'Over time', icon: LineChart },
];
/** What the list can be ordered by, from its header row. */
type SortKey = 'position' | 'name' | 'period' | 'division' | 'degree' | 'reports' | 'boards';
const SORTS: { value: SortKey; label: string }[] = [
  { value: 'position', label: 'Position' },
  { value: 'name', label: 'Name' },
  { value: 'period', label: 'In the Society' },
  { value: 'division', label: 'Division' },
  { value: 'degree', label: 'People tied' },
  { value: 'reports', label: 'Reports' },
  { value: 'boards', label: 'Boards' },
];
const PRESENCE = [
  { value: 'now', label: 'In the Society now' },
  { value: 'past', label: 'Former members' },
];
const NOUN = { one: 'person', many: 'people' };
const FIRST_ROWS = 25;
const MAX_SERIES = 8;
const SERIES_COLOURS = DIVISIONS.slice(1).map((d) => d.colour).filter((c) => c !== 'var(--net-other)');

/** A figure of the summary, as My Profile draws its own. */
function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-separator bg-background px-3 py-2.5 sm:px-4 sm:py-3">
      <div className="truncate font-serif text-lg leading-tight text-accent tabular-nums sm:text-2xl">{value}</div>
      <div className="mt-0.5 text-[12px] uppercase leading-snug tracking-wider text-muted-foreground sm:text-xs">{label}</div>
    </div>
  );
}

/**
 * THE MAP ON THE WHOLE SCREEN (Step 127). A layer of its own in <body>,
 * outside the workspace's scaled frame (and never a body-level dialog, which
 * the frame's rule would shrink), over the dock and the help button: the
 * search, the map filling what is left, and the person chosen with the
 * way to their window. Esc or Close full screen brings the page back, and
 * the page does not scroll behind it.
 */
function MapFullScreen({ onClose, person, onOpenPerson, search, render }: {
  onClose: () => void;
  person: NetworkPerson | null;
  onOpenPerson: () => void;
  search: ReactNode;
  render: (height: number) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    setHeight(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); root.style.overflow = was; };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-background pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" data-network-map-full>
      <div role="dialog" aria-modal="true" aria-label="The map of the network, full screen" className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-col gap-2 border-b border-separator px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-serif text-lg text-accent">Network Analysis: the map</h2>
          <div className="flex items-center gap-2">
            {search}
            <Button type="button" variant="outline" className="h-11 shrink-0 font-body lg:h-10" onClick={onClose}>
              <X className="mr-1.5 h-4 w-4" aria-hidden="true" />Close
            </Button>
          </div>
        </div>
        <div ref={box} className="relative min-h-0 flex-1">
          {height > 0 && render(height)}
        </div>
        {person && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-separator px-4 py-2 font-body text-sm" data-network-map-person>
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: divisionColour(person.division) }} aria-hidden="true" />
            <span className="text-foreground">{person.name}</span>
            <span className="text-muted-foreground">{divisionLabel(person.division)} · position {person.rank_overall}</span>
            <button type="button" className="ml-auto inline-flex min-h-11 items-center text-accent underline underline-offset-4 lg:min-h-0" onClick={onOpenPerson}>Open their window</button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** How well connected a person is, against the best connected: a thin bar. */
function Bar({ share }: { share: number }) {
  return (
    <span className="block h-1 w-full bg-muted" aria-hidden="true">
      <span className="block h-1 bg-accent" style={{ width: `${Math.max(2, Math.round(share * 100))}%` }} />
    </span>
  );
}

export default function PeopleNetwork() {
  // Loaded once per signed-in user (Step 126 rule): `sessionRef.current`
  // always holds the newest token, so a renewal does not reload the page.
  const { sessionRef, userId } = useLatestSession();
  const { toast } = useToast();
  const [data, setData] = useState<NetworkRead | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>('people');
  const [howOpen, setHowOpen] = useState(false);
  const [mapFull, setMapFull] = useState(false);
  const [sort, setSort] = useState<SortState<SortKey>>({ key: 'position', dir: 'asc' });
  const [presence, setPresence] = useState<string[]>([]);
  const [divFilter, setDivFilter] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<NetworkPerson | null>(null);
  const [note, setNote] = useState('');
  /** Raised by Show on the map: once the map is drawn, bring it into view. */
  const [reveal, setReveal] = useState(0);
  const mapBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!reveal) return;
    const t = window.setTimeout(() => mapBox.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120);
    return () => window.clearTimeout(t);
  }, [reveal]);

  const load = useCallback(async () => {
    try {
      setFailed(null);
      setData(await readNetwork(sessionRef.current));
    } catch (e) {
      setFailed(friendlyError(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  const people = useMemo(() => data?.latest?.scores ?? [], [data]);
  const ties = useMemo(() => data?.latest?.ties ?? [], [data]);
  const tiesOf = useMemo(() => tiesByPerson(ties, people.length), [ties, people.length]);
  const indexOf = useMemo(() => new Map(people.map((p, i) => [p.node, i])), [people]);
  const lastSemester = data?.semesters[data.semesters.length - 1];
  const nowCount = useMemo(() => people.filter((p) => p.is_current).length, [people]);
  const bestOverall = useMemo(() => Math.max(1e-9, ...people.map((p) => p.overall)), [people]);
  const bestFactor = useMemo(() => {
    const max = (f: Factor) => Math.max(1e-9, ...people.map((p) => factorOf(p, f)));
    return { status: max('status'), mediation: max('mediation'), coalition: max('coalition') } as Record<Factor, number>;
  }, [people]);
  const divisions = useMemo(() => {
    const present = divisionsOf(people);
    const central = new Map((data?.latest?.summary.divisions ?? []).map((d) => [d.key, d.centrality]));
    return present.map((d) => ({ ...d, centrality: central.get(d.key) ?? null }));
  }, [people, data]);

  /**
   * The people the list shows (Step 127): filtered from the header row
   * (in the Society now or not, the division) and the search, and ordered
   * by the column chosen; the position breaks every tie.
   */
  const ranked = useMemo(() => {
    const q = fold(query.trim());
    const dir = sort.dir === 'asc' ? 1 : -1;
    const by = (a: NetworkPerson, b: NetworkPerson): number => {
      switch (sort.key) {
        case 'name': return a.name.localeCompare(b.name, 'en-GB');
        case 'period': return semesterOrder(a.first_semester) - semesterOrder(b.first_semester)
          || (a.is_current === b.is_current ? semesterOrder(a.last_semester) - semesterOrder(b.last_semester) : a.is_current ? 1 : -1);
        case 'division': return divisionLabel(a.division).localeCompare(divisionLabel(b.division), 'en-GB');
        case 'degree': return a.degree - b.degree;
        case 'reports': return a.groups.report - b.groups.report;
        case 'boards': return a.groups.board - b.groups.board;
        default: return a.rank_overall - b.rank_overall;
      }
    };
    return people
      .filter((p) => !presence.length || presence.includes(p.is_current ? 'now' : 'past'))
      .filter((p) => !divFilter.length || divFilter.includes(p.division ?? 'other'))
      .filter((p) => !q || fold(p.name).includes(q))
      .sort((a, b) => by(a, b) * dir || a.rank_overall - b.rank_overall || a.name.localeCompare(b.name));
  }, [people, presence, divFilter, query, sort]);
  const filtered = !!query.trim() || presence.length > 0 || divFilter.length > 0;
  const shown = showAll || filtered ? ranked : ranked.slice(0, FIRST_ROWS);
  const filterGroups: FilterGroup[] = useMemo(() => [
    { key: 'presence', label: 'In the Society', options: PRESENCE, selected: presence, onChange: (v: string[]) => { setPresence(v); setShowAll(false); } },
    { key: 'division', label: 'Division', options: divisions.map((d) => ({ value: d.key, label: d.label })), selected: divFilter, onChange: (v: string[]) => { setDivFilter(v); setShowAll(false); } },
  ], [presence, divFilter, divisions]);
  const clearFilters = () => { setPresence([]); setDivFilter([]); setQuery(''); setShowAll(false); };
  const tabsRef = useRef<HTMLDivElement>(null);
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = VIEWS.findIndex((v) => v.value === view);
    const next = e.key === 'ArrowRight' ? (i + 1) % VIEWS.length : e.key === 'ArrowLeft' ? (i - 1 + VIEWS.length) % VIEWS.length : -1;
    if (next < 0) return;
    e.preventDefault();
    setView(VIEWS[next].value);
    requestAnimationFrame(() => tabsRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${VIEWS[next].value}"]`)?.focus());
  };

  const confirmLeave = async () => {
    if (!leaving) return;
    setBusy(true);
    try {
      await leaveOut(sessionRef.current, leaving.node, leaving.name, note);
      toast({ title: `${leaving.name} is left out`, description: 'Their results are deleted at once; the network is analysed again without them in a minute.' });
      setLeaving(null); setNote(''); setOpen(null); setSelected(null);
      await load();
    } catch (e) {
      toast({ title: 'Not left out', description: friendlyError(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const restore = async (node: string, name: string) => {
    setBusy(true);
    try {
      await bringBack(sessionRef.current, node);
      toast({ title: `${name} is back in the analysis`, description: 'The network is analysed again with them in a minute.' });
      await load();
    } catch (e) {
      toast({ title: 'Not brought back', description: friendlyError(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const openPerson = (i: number | null) => { setSelected(i); setOpen(i); };
  const openNode = (node: string) => openPerson(indexOf.get(node) ?? null);

  const header = (
    <WorkspacePageHeader
      title="Network Analysis"
      description="Who is well connected in the Society, past and present, and so whom to ask. Two people are tied by what they did together: reports, Boards, divisions, interviews and successful referrals, each with its own weight, recomputed as new records arrive."
    />
  );

  if (!data && !failed) return <div className="ws-network">{header}<WorkspaceLoader /></div>;
  if (failed && !data) {
    return (
      <div className="ws-network">
        {header}
        <div className="border border-dashed border-separator px-4 py-6 font-body text-sm">
          <p className="text-foreground">The network could not be read just now.</p>
          <p className="mt-1 text-muted-foreground">{failed}</p>
          <Button data-ro variant="outline" className="mt-3 h-11 lg:h-10" onClick={() => void load()}>Try again</Button>
        </div>
      </div>
    );
  }
  if (!data) return null;

  if (!data.latest) {
    return (
      <div className="ws-network">
        {header}
        <div className="border border-dashed border-separator px-4 py-6 font-body text-sm" data-network-empty>
          <p className="text-foreground">The network has not been analysed yet.</p>
          <p className="mt-1 text-muted-foreground">It is analysed by itself on the 1st and the 15th of each month (the 1st only in January, July and August). Come back after the next run.</p>
        </div>
      </div>
    );
  }

  const s = data.latest.summary;
  const openP = open !== null ? people[open] ?? null : null;

  // ── Over time: only the people added by hand, semester by semester ──
  const seriesNodes = picked.filter((n) => indexOf.has(n));
  const series: TrendSeries[] = seriesNodes.map((n, k) => ({ key: n, name: people[indexOf.get(n)!].name, colour: SERIES_COLOURS[k % SERIES_COLOURS.length] }));
  const nowRow = Object.fromEntries([['label', 'Now'], ...seriesNodes.map((n) => [n, people[indexOf.get(n)!].rank_overall])]);
  const points = [...data.semesters.map((p) => Object.fromEntries([['label', p.label], ...seriesNodes.map((n) => [n, positionIn(p.ranks, n)])])), nowRow];
  const risers = movingUp(people, lastSemester?.ranks);
  const analysed = new Map(data.semesters.map((p) => [p.semester, p]));
  const allSemesters = data.allSemesters ?? data.semesters.map((p) => ({ semester: p.semester, label: p.label }));
  const pending = allSemesters.filter((p) => !analysed.has(p.semester)).length;
  const centralOf = (summary: NetworkRead['semesters'][number]['summary'] | undefined) => {
    const top = summary?.divisions?.filter((d) => d.people >= 3 && d.key !== 'board')[0];
    return top ? divisionLabel(top.key) : '';
  };

  // ── The map: on the first page, and on the whole screen ──
  const mapProps = {
    people, ties, selected, onSelect: openPerson, colourOf: (p: NetworkPerson) => divisionColour(p.division), focus,
  };
  const divisionKey = (
    <div data-ro>
      <p className="mb-2 font-body text-xs text-muted-foreground">Each person in the division of most of their semesters. The bar is how central the division&apos;s people are, on average. Press a division to light it up.</p>
      <ul className="grid grid-cols-1 gap-1 font-body text-sm sm:grid-cols-2 xl:grid-cols-1" data-network-divisions>
        {divisions.map((d) => (
          <li key={d.key}>
            <button type="button" onClick={() => setFocus(focus === d.key ? null : d.key)} aria-pressed={focus === d.key}
              className={`flex min-h-11 w-full flex-col gap-1.5 border px-3 py-2 text-left lg:min-h-0 ${focus === d.key ? 'border-accent bg-accent/5' : 'border-separator hover:bg-muted/40'}`}>
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: d.colour }} aria-hidden="true" />
                <span className="text-foreground">{d.label}</span>
                <span className="ml-auto text-xs tabular-nums text-muted-foreground">{plural(d.size, 'person', 'people')}</span>
              </span>
              {d.centrality !== null && <Bar share={d.centrality} />}
            </button>
          </li>
        ))}
      </ul>
      {focus && (
        <button type="button" onClick={() => setFocus(null)} className="mt-2 inline-flex min-h-11 items-center gap-1 font-body text-sm text-accent hover:underline">
          <X className="h-3.5 w-3.5" aria-hidden="true" />Every division
        </button>
      )}
    </div>
  );

  return (
    <RegisterPage className="ws-network">
      <Pinned>
        {header}
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" data-network-summary>
          <Stat value={s.people.toLocaleString('en-GB')} label="People" />
          <Stat value={s.ties.toLocaleString('en-GB')} label="Ties" />
          <Stat value={String(divisions.length)} label="Divisions" />
          <Stat value={shortDate(data.latest.computed_at)} label={`Updated at ${timeOf(data.latest.computed_at)}`} />
        </div>
        <p className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 font-body text-xs text-muted-foreground" data-network-status>
          <span>Updated by itself twice a month, once in January, July and August.</span>
          {pending > 0 && <span>{plural(pending, 'past semester')} still being analysed.</span>}
          <HelpDot page="people-network" />
        </p>
        {/* Step 127: two tabs that read as tabs, and How it works beside them,
            a window rather than a page. */}
        <div className="mb-6 flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-separator">
          <div ref={tabsRef} role="tablist" aria-label="Network Analysis" onKeyDown={onTabKey} className="-mb-px flex gap-1" data-network-tabs>
            {VIEWS.map((v) => {
              const on = v.value === view;
              const Icon = v.icon;
              return (
                <button
                  key={v.value} type="button" role="tab" data-tab={v.value} data-ro
                  id={`network-tab-${v.value}`} aria-controls={`network-panel-${v.value}`}
                  aria-selected={on} tabIndex={on ? 0 : -1}
                  onClick={() => setView(v.value)}
                  className={`inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 font-body text-[15px] transition-colors sm:px-4 ${on ? 'border-accent text-accent' : 'border-transparent text-muted-foreground hover:text-accent'}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />{v.label}
                </button>
              );
            })}
          </div>
          <Button type="button" data-ro variant="outline" className="mb-1.5 ml-auto h-11 font-body lg:h-9" onClick={() => setHowOpen(true)} data-network-how>
            <CircleHelp className="mr-2 h-4 w-4" aria-hidden="true" />How it works
          </Button>
        </div>
      </Pinned>

      {view === 'people' && (
        <div role="tabpanel" id="network-panel-people" aria-labelledby="network-tab-people">
          <Pinned>
            <section className="mb-8" aria-labelledby="network-map-title" data-network-map-section>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h2 id="network-map-title" className="font-serif text-lg text-accent">The map</h2>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  {selected !== null && (
                    <button type="button" data-ro onClick={() => setSelected(null)} className="inline-flex min-h-11 items-center gap-1 self-start font-body text-sm text-accent hover:underline sm:self-auto">
                      <X className="h-3.5 w-3.5" aria-hidden="true" />Clear {people[selected]?.name ?? 'the choice'}
                    </button>
                  )}
                  <PersonSearch people={people} onPick={(n) => { openNode(n); setFocus(null); }} placeholder="Find a person on the map" className="w-full sm:w-72" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_17rem]">
                <div>
                  <div ref={mapBox} className="border border-separator">
                    {!mapFull && <NetworkMap {...mapProps} onFullScreen={() => setMapFull(true)} />}
                    {mapFull && <div className="flex h-[400px] items-center justify-center font-body text-sm text-muted-foreground lg:h-[560px]">The map is open on the whole screen.</div>}
                  </div>
                  <p className="mt-2 font-body text-xs text-muted-foreground">
                    Closer means more tied; the colour is the division, the size how well connected a person is. Zoom with the plus and minus buttons or a pinch, drag to move, and press a person for their ties.
                  </p>
                </div>
                {divisionKey}
              </div>
            </section>

            <h2 className="mb-2 font-serif text-lg text-accent">Who is well connected</h2>
            <p className="mb-4 max-w-3xl border-l-2 border-accent/40 pl-3 font-body text-sm text-muted-foreground" data-network-peers>
              Everyone here is a peer. The position shows how well connected a person is in the Society&apos;s history, and so whom to ask; it is not a measure of merit.
            </p>
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center" data-ro>
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input data-ro value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a person" aria-label="Find a person" className="h-11 pl-9 font-body lg:h-10" />
              </div>
              <div className="flex gap-2 lg:hidden">
                <FilterSheet groups={filterGroups} shown={ranked.length} noun={NOUN} onClearAll={clearFilters} className="flex-1" />
                <Select value={`${sort.key}:${sort.dir}`} onValueChange={(v) => { const [key, dir] = v.split(':'); setSort({ key: key as SortKey, dir: dir as 'asc' | 'desc' }); }}>
                  <SelectTrigger className="h-11 flex-1 font-body" aria-label="Order by"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SORTS.flatMap((o) => (['asc', 'desc'] as const).map((d) => (
                      <SelectItem key={`${o.value}:${d}`} value={`${o.value}:${d}`}>{o.label}, {d === 'asc' ? (o.value === 'name' || o.value === 'division' ? 'A to Z' : 'lowest first') : (o.value === 'name' || o.value === 'division' ? 'Z to A' : 'highest first')}</SelectItem>
                    )))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <FilterSummary
              shown={shown.length}
              total={people.length}
              noun={NOUN}
              chips={filterChips(filterGroups, { value: query, clear: () => setQuery('') })}
              onClearAll={clearFilters}
              note={`members of today and of the past in one network, ordered by ${SORTS.find((o) => o.value === sort.key)?.label.toLowerCase()}`}
            />
          </Pinned>

          <RegisterFrame>
            <table className="w-full font-body text-sm" data-network-list>
              <thead className={REGISTER_HEAD}>
                <tr className="text-left">
                  <th className="px-3 py-2 font-normal" aria-sort={sortState(sort, 'position')}><SortHeader label="Position" column="position" sort={sort} onSort={setSort} /></th>
                  <th className={`px-3 py-2 font-normal ${REGISTER_FIRST_COLUMN}`} aria-sort={sortState(sort, 'name')}><SortHeader label="Name" column="name" sort={sort} onSort={setSort} /></th>
                  <th className="px-3 py-2 font-normal" aria-sort={sortState(sort, 'period')}>
                    <ColumnFilter label="In the Society" options={PRESENCE} selected={presence} onChange={filterGroups[0].onChange}
                      heading={<SortHeader label="In the Society" column="period" sort={sort} onSort={setSort} />} />
                  </th>
                  <th className="px-3 py-2 font-normal" aria-sort={sortState(sort, 'division')}>
                    <ColumnFilter label="Division" options={filterGroups[1].options} selected={divFilter} onChange={filterGroups[1].onChange}
                      heading={<SortHeader label="Division" column="division" sort={sort} onSort={setSort} />} />
                  </th>
                  <th className="px-3 py-2 text-right font-normal" aria-sort={sortState(sort, 'degree')}><SortHeader label="People tied" column="degree" sort={sort} onSort={setSort} first="desc" align="right" /></th>
                  <th className="px-3 py-2 text-right font-normal" aria-sort={sortState(sort, 'reports')}><SortHeader label="Reports" column="reports" sort={sort} onSort={setSort} first="desc" align="right" /></th>
                  <th className="px-3 py-2 text-right font-normal" aria-sort={sortState(sort, 'boards')}><SortHeader label="Boards" column="boards" sort={sort} onSort={setSort} first="desc" align="right" /></th>
                  <th className="w-40 px-3 py-2 font-normal">Connected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator">
                {shown.map((p) => (
                  <tr key={p.node} className="hover:bg-muted/30">
                    <td className="px-3 py-2 tabular-nums text-muted-foreground">{p.rank_overall}</td>
                    <td className={`px-3 py-2 ${REGISTER_FIRST_COLUMN}`}>
                      <button type="button" data-ro onClick={() => openNode(p.node)} className="text-left text-accent hover:underline">{p.name}</button>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{periodOf(p, data.current)}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: divisionColour(p.division) }} aria-hidden="true" />
                        {divisionLabel(p.division)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.degree}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.groups.report}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.groups.board}</td>
                    <td className="px-3 py-2"><Bar share={p.overall / bestOverall} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </RegisterFrame>

          <RecordList label="People">
            {shown.map((p) => (
              <RecordCard
                key={p.node}
                title={<button type="button" data-ro onClick={() => openNode(p.node)} className="text-left text-accent">{p.name}</button>}
                meta={`${periodOf(p, data.current)} · ${divisionLabel(p.division)}`}
                aside={<span className="text-xs tabular-nums text-muted-foreground">#{p.rank_overall}</span>}
                lines={<span className="block w-full pt-1"><Bar share={p.overall / bestOverall} /></span>}
                details={(
                  <>
                    <Detail label="People tied">{p.degree}</Detail>
                    <Detail label="Took part in">{groupsLine(p.groups)}</Detail>
                  </>
                )}
              />
            ))}
          </RecordList>

          <Pinned>
            {!filtered && ranked.length > FIRST_ROWS && (
              <Button data-ro variant="outline" className="mt-3 h-11 lg:h-10" onClick={() => setShowAll((v) => !v)}>
                {showAll ? `Show the first ${FIRST_ROWS}` : `Show all ${ranked.length}`}
              </Button>
            )}
            {filtered && ranked.length === 0 && <p className="mt-3 font-body text-sm text-muted-foreground">Nobody matches. <button type="button" data-ro className="text-accent underline" onClick={clearFilters}>Clear filters</button></p>}
          </Pinned>
        </div>
      )}

      {view === 'time' && (
        <Pinned>
          <div role="tabpanel" id="network-panel-time" aria-labelledby="network-tab-time">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <PersonSearch
              people={people}
              exclude={new Set(seriesNodes)}
              onPick={(n) => setPicked((list) => [...new Set([...list, n])].slice(-MAX_SERIES))}
              placeholder="Add a person to follow"
              className="w-full sm:max-w-sm"
            />
            <span className="font-body text-xs text-muted-foreground">Up to {MAX_SERIES} people at a time.</span>
          </div>
          {series.length > 0 && (
            <ul className="mb-3 flex flex-wrap gap-2" data-ro>
              {series.map((sr) => (
                <li key={sr.key}>
                  <button type="button" onClick={() => setPicked(seriesNodes.filter((n) => n !== sr.key))}
                    className="inline-flex min-h-9 items-center gap-1.5 border border-separator px-2.5 font-body text-xs text-foreground hover:bg-muted/40"
                    aria-label={`Remove ${sr.name}`}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: sr.colour }} aria-hidden="true" />{sr.name}<X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => setPicked([])} className="inline-flex min-h-9 items-center px-2.5 font-body text-xs text-accent hover:underline">Clear all</button>
              </li>
            </ul>
          )}
          {series.length === 0 ? (
            <p className="border border-dashed border-separator px-4 py-6 font-body text-sm text-muted-foreground" data-network-trend-empty>
              Add the people you want to follow: their position at the end of each semester appears here. Nobody is shown until you choose.
            </p>
          ) : points.length < 2 ? (
            <p className="border border-dashed border-separator px-4 py-5 font-body text-sm text-muted-foreground">The past semesters are still being analysed: their points appear shortly.</p>
          ) : (
            <div className="border border-separator px-2 py-3"><NetworkTrend points={points} series={series} /></div>
          )}

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section>
              <h3 className="mb-2 font-serif text-lg text-accent">Moving up fastest among the members of today</h3>
              <p className="mb-2 font-body text-xs text-muted-foreground">{lastSemester ? `Since the end of ${lastSemester.label}, in the whole network.` : 'Once a past semester is analysed.'}</p>
              <ol className="divide-y divide-separator border border-separator font-body text-sm" data-network-moving-up>
                {risers.map(({ p, move }) => (
                  <li key={p.node}>
                    <button type="button" data-ro onClick={() => openNode(p.node)} className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/40">
                      <span className="text-foreground">{p.name} <span className="text-muted-foreground">{divisionLabel(p.division)}</span></span>
                      <span className="inline-flex items-center gap-0.5 text-xs text-green-700"><ArrowUp className="h-3 w-3" aria-hidden="true" />{move}<span className="sr-only"> places up</span></span>
                    </button>
                  </li>
                ))}
                {!risers.length && <li className="px-3 py-3 text-muted-foreground">Nobody to compare yet.</li>}
              </ol>
            </section>
            <section>
              <h3 className="mb-2 font-serif text-lg text-accent">The network, semester by semester</h3>
              <table className="w-full border border-separator font-body text-sm" data-network-growth>
                <thead className="bg-muted/40 text-left text-muted-foreground">
                  <tr><th className="px-3 py-1.5 font-normal">At the end of</th><th className="px-3 py-1.5 text-right font-normal">People</th><th className="px-3 py-1.5 text-right font-normal">Ties</th><th className="px-3 py-1.5 font-normal">Most central division</th></tr>
                </thead>
                <tbody className="divide-y divide-separator">
                  {allSemesters.map((p) => {
                    const run = analysed.get(p.semester);
                    return run ? (
                      <tr key={p.semester}><td className="px-3 py-1.5">{p.label}</td><td className="px-3 py-1.5 text-right tabular-nums">{run.summary?.people ?? 0}</td><td className="px-3 py-1.5 text-right tabular-nums">{run.summary?.ties ?? 0}</td><td className="px-3 py-1.5 text-muted-foreground">{centralOf(run.summary)}</td></tr>
                    ) : (
                      <tr key={p.semester}><td className="px-3 py-1.5">{p.label}</td><td colSpan={3} className="px-3 py-1.5 text-muted-foreground">Being analysed</td></tr>
                    );
                  })}
                  <tr className="text-foreground"><td className="px-3 py-1.5">Now ({data.currentLabel})</td><td className="px-3 py-1.5 text-right tabular-nums">{s.people}</td><td className="px-3 py-1.5 text-right tabular-nums">{s.ties}</td><td className="px-3 py-1.5">{centralOf(s)}</td></tr>
                </tbody>
              </table>
            </section>
          </div>
          </div>
        </Pinned>
      )}

      {/* HOW IT WORKS (Step 127): a window, open from any tab. */}
      <Dialog open={howOpen} onOpenChange={setHowOpen}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto font-body" data-network-how-window>
          <DialogHeader>
            <DialogTitle className="font-serif">How Network Analysis works</DialogTitle>
            <DialogDescription>What the page shows, how two people are tied, and who sees it.</DialogDescription>
          </DialogHeader>
          <div className="space-y-5 font-body text-[15px] leading-relaxed text-foreground" data-network-method>
            <section>
              <h3 className="mb-1 font-serif text-lg text-accent">What the page is for</h3>
              <p>
                To see who has been well connected in the Society&apos;s history, and so whom to ask: useful above all to new members and to a new
                Board. Everyone is a peer, and the position is not a measure of merit. The method is the one with which Giuseppe Soda,
                Alessandro Iorio and Leonardo Rizzo of Bocconi University read the network of the College of Cardinals before the 2025
                conclave (Social Networks 83, 2025, pages 215 to 232).
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-serif text-lg text-accent">Who is tied to whom, and how strongly</h3>
              <p>
                Two people are tied when they shared something. Each time adds to their tie by its kind, and the ties add up over the years,
                so people who worked together more, and for longer, are tied more strongly. Members of today and of the past are one network.
              </p>
              <table className="mt-3 w-full max-w-2xl border border-separator text-sm" data-network-weights>
                <thead className="bg-muted/40 text-left text-muted-foreground">
                  <tr><th className="px-3 py-1.5 font-normal">Shared, each time</th><th className="px-3 py-1.5 text-right font-normal">Weight</th></tr>
                </thead>
                <tbody className="divide-y divide-separator">
                  {TIE_TABLE.map((t) => (
                    <tr key={t.label}><td className="px-3 py-1.5">{t.label}</td><td className="px-3 py-1.5 text-right tabular-nums">{t.weight}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-sm text-muted-foreground">
                The heads are every other office of the Board. Media and Operations count as one division, Media &amp; Operations. The interviewer is
                each head of the division a member joined, in the semester they got in; the first semester on record has no interviewer ties,
                because the rosters begin after the Society did. A referral counts when the person referred joined the Society in that round,
                and only when exactly one person of the Society carries the referee&apos;s name. The association&apos;s own account is not a person and is
                not in the network.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-serif text-lg text-accent">The position, and what makes it up</h3>
              <p>Each person has one overall position. Three things make it up, read together:</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {FACTORS.map((f) => <li key={f.key}><strong className="font-semibold">{f.label}.</strong> {f.explain}</li>)}
              </ul>
              <p className="mt-2 text-muted-foreground">
                They are shown in each person&apos;s window, as parts of the one position, never as rankings of their own.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-serif text-lg text-accent">Divisions</h3>
              <p>
                People are grouped by the division they spent most semesters in, a Board office counting only for someone who held nothing
                else. On the Society&apos;s data the divisions describe the network almost as well as the best grouping an algorithm can find
                {typeof s.modularity === 'number' ? ` (modularity ${s.modularity.toFixed(2)})` : ''}, and they say something everyone understands. A division is
                more central when its people are, on average, better connected.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-serif text-lg text-accent">When it updates</h3>
              <p>
                By itself, on the 1st and the 15th of each month from February to June and from September to December, and on the 1st only in
                January, July and August. Each run reads the new reports, rosters, members and past applications, so the rounds and
                rosters still to be added count by themselves once they are in, and the network as it stood at the end of each past semester. As in the study, the positions are checked against a version that ignores how strong each tie is.
                {s.robustness ? ` Here the two agree at ${Math.round(s.robustness.status * 100)}% on ties to the well connected and ${Math.round(s.robustness.mediation * 100)}% on bridges between groups (rank correlation).` : ''}
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-serif text-lg text-accent">Who sees it</h3>
              <p>
                The Board and the alumni with a Workspace account. It is never published, and no decision about anyone is taken from it.
                A person who objects is left out of the analysis (Privacy Policy, section 8).
              </p>
            </section>
          </div>

          {data.canManage && (
            <section className="mt-8" data-network-excluded>
              <h3 className="mb-1 font-serif text-lg text-accent">Left out of the analysis</h3>
              <p className="mb-3 font-body text-sm text-muted-foreground">
                To leave a person out, open them from the list or the map. Only the President, the Vice-President and the association account see this list.
              </p>
              {data.excluded.length === 0 ? (
                <p className="border border-dashed border-separator px-4 py-4 font-body text-sm text-muted-foreground">Nobody is left out.</p>
              ) : (
                <ul className="divide-y divide-separator border border-separator font-body text-sm">
                  {data.excluded.map((x) => (
                    <li key={x.node} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <span>
                        <span className="block text-foreground">{x.name}</span>
                        <span className="block text-xs text-muted-foreground">Since {dateTime(x.created_at)}{x.note ? `. ${x.note}` : ''}</span>
                      </span>
                      <Button variant="outline" className="h-11 lg:h-9" disabled={busy} onClick={() => void restore(x.node, x.name)}>
                        <Undo2 className="mr-2 h-4 w-4" aria-hidden="true" />Bring back
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </DialogContent>
      </Dialog>

      {mapFull && (
        <MapFullScreen
          onClose={() => setMapFull(false)}
          person={selected !== null ? people[selected] ?? null : null}
          onOpenPerson={() => { setMapFull(false); setOpen(selected); }}
          search={<PersonSearch people={people} onPick={(n) => { setSelected(indexOf.get(n) ?? null); setFocus(null); }} placeholder="Find a person on the map" className="w-full sm:w-72" />}
          render={(height) => <NetworkMap {...mapProps} onSelect={(i) => setSelected(i)} fill={height} fullScreen onFullScreen={() => setMapFull(false)} />}
        />
      )}

      <PersonPanel
        person={openP}
        index={open}
        data={data}
        people={people}
        ties={open !== null ? tiesOf[open] ?? [] : []}
        best={bestFactor}
        onClose={() => setOpen(null)}
        onPick={(i) => openPerson(i)}
        onShowOnMap={(i) => { setOpen(null); setSelected(i); setFocus(null); setView('people'); setReveal((n) => n + 1); }}
        onLeaveOut={data.canManage ? (p) => { setLeaving(p); setNote(''); } : undefined}
      />

      <Dialog open={!!leaving} onOpenChange={(o) => { if (!o && !busy) setLeaving(null); }}>
        <DialogContent className="max-w-lg font-body ws-form-touch">
          <DialogHeader>
            <DialogTitle className="font-serif">Leave {leaving?.name} out of the analysis?</DialogTitle>
            <DialogDescription>
              For a person who objected. They are taken out of the network, every stored result about them is deleted at once, and the network is analysed again without them. They can be brought back from How it works.
            </DialogDescription>
          </DialogHeader>
          <label className="block text-sm text-muted-foreground" htmlFor="network-leave-note">Note (optional): when and how they asked</label>
          <Textarea id="network-leave-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={3} />
          <DialogFooter className="gap-2">
            <Button variant="outline" className="h-11 lg:h-10" disabled={busy} onClick={() => setLeaving(null)}>Keep them</Button>
            <Button className="h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90 lg:h-10" disabled={busy} onClick={() => void confirmLeave()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Leave out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </RegisterPage>
  );
}
