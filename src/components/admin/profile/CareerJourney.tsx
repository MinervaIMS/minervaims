import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, FileText, History, Loader2 } from 'lucide-react';
import { workspacePath } from '@/lib/workspace-nav';
import { prefersLessMotion } from '@/lib/motion';
import type { CareerHistory, MyProjects, ProjectReport } from '@/lib/profile-api';
import { monthYear, EmptyState } from '@/components/admin/profile/profile-ui';
import { chapterSpan, journeyChapters, journeyHeadline, type JourneyChapter, type JourneySemester } from '@/lib/career-journey';

// =====================================================================
// CAREER INSIDE MINERVA (Step 124: redesigned from scratch, as the
// President asked). One card, the whole path: the semesters and the roles
// on one line from the first semester to now, the reports written in each
// chapter beside it, and a line of memory for each ("The day you managed
// your own team."). Few words; the line does the telling, from the first
// dot to the one of now, deepening as it goes. As the card comes into
// view, once a session, each chapter arrives in turn, the line drawing
// itself on to the next, each memory a beat later, and the current dot
// lights up last with one ring: transform and opacity only (the Step 124
// block of src/index.css, `.cj-*`), every moving box marked data-motion,
// and nothing moves under reduced motion. The chapters come from
// src/lib/career-journey.ts.
// =====================================================================

/** Played once a session, in memory only. */
let PLAYED = false;
const STEP_MS = 320;

function ReportLine({ r, first }: { r: ProjectReport; first: boolean }) {
  return (
    <li className="relative min-w-0 max-lg:min-h-11">
      {first && <p className="cj-first mb-1 font-serif text-[13px] italic text-accent" data-journey-first-report>Remember your first report.</p>}
      <div className="flex items-start gap-2">
        <FileText className="mt-1 h-3.5 w-3.5 shrink-0 text-accent/70" aria-hidden="true" />
        <div className="min-w-0">
          {/* On a phone the whole row opens the report, so the title is not
              the only small place to tap. */}
          {r.slug ? (
            <a href={`/archive/${r.slug}`} target="_blank" rel="noopener noreferrer" className="font-serif text-[15px] leading-snug text-foreground underline-offset-2 hover:text-accent hover:underline max-lg:after:absolute max-lg:after:inset-0 max-lg:after:content-['']">
              {r.title}<ArrowUpRight className="ml-0.5 inline h-3 w-3 align-baseline text-muted-foreground" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            <span className="font-serif text-[15px] leading-snug text-foreground">{r.title}</span>
          )}
          <p className="text-[11px] text-muted-foreground">
            {[r.date ? monthYear(r.date) : null, r.status === 'draft' ? 'In progress' : r.status === 'blocked' ? 'Not published' : null].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
    </li>
  );
}

function ChapterReports({ c }: { c: JourneyChapter }) {
  const [all, setAll] = useState(false);
  if (!c.reports.length) return null;
  const shown = all ? c.reports : c.reports.slice(0, 3);
  return (
    <div className="lg:pt-6">
      <ul className="space-y-2.5" aria-label={`Reports, ${chapterSpan(c)}`}>
        {shown.map((r) => <ReportLine key={r.id} r={r} first={r.id === c.firstReportId} />)}
      </ul>
      {c.reports.length > 3 && (
        <button type="button" data-ro onClick={() => setAll((v) => !v)} className="mt-2 min-h-11 text-xs text-accent underline-offset-2 hover:underline lg:min-h-0">
          {all ? 'Show fewer' : `Show all ${c.reports.length}`}
        </button>
      )}
    </div>
  );
}

/** A figure of the path: the number large, its word small. */
function Figure({ n, one, many }: { n: number; one: string; many: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="font-serif text-2xl leading-none text-accent tabular-nums">{n}</span>{' '}
      <span className="text-sm text-muted-foreground">{n === 1 ? one : many}</span>
    </span>
  );
}

export function CareerJourney({ history, historyError, projects, projectsError, canSeeRosters, groups }: {
  history: CareerHistory | null;
  historyError: boolean;
  projects: MyProjects | null;
  projectsError: boolean;
  canSeeRosters: boolean;
  /** careerSemesters(history): newest first. */
  groups: JourneySemester[];
}) {
  const reports = useMemo(() => projects?.reports ?? [], [projects]);
  const chapters = useMemo(() => journeyChapters(groups, reports), [groups, reports]);
  const box = useRef<HTMLElement>(null);
  // Armed before the first paint (so nothing flashes), played in view.
  const [armed] = useState(() => !PLAYED && !prefersLessMotion());
  const [play, setPlay] = useState(false);

  useEffect(() => {
    if (!armed || !chapters.length || PLAYED) return undefined;
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { PLAYED = true; setPlay(true); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { PLAYED = true; setPlay(true); io.disconnect(); }
    }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [armed, chapters.length]);

  const semesters = groups.length;
  const roles = new Set(chapters.map((c) => c.title)).size;
  const published = reports.filter((r) => r.status === 'published').length;
  const lastMs = 120 + Math.max(0, chapters.length - 1) * STEP_MS;
  /** How deep the line is at chapter i: pale at the start, the accent now. */
  const depth = (i: number) => (chapters.length > 1 ? 0.22 + (0.78 * i) / (chapters.length - 1) : 1).toFixed(3);
  // Armed only while it has not played: once played, it stays as it is.
  const arm = armed && chapters.length > 0;

  return (
    <section
      ref={box}
      aria-labelledby="ms-career"
      className="career-journey overflow-hidden rounded-2xl border border-separator bg-background p-5 sm:p-7"
      data-journey
      data-arm={arm ? '' : undefined}
      data-play={play ? '' : undefined}
      style={{ '--cj-step': `${STEP_MS}ms`, '--cj-last': `${lastMs}ms` } as CSSProperties}
    >
      <p className="text-[11px] uppercase tracking-[0.18em] text-accent" id="ms-career">Career inside Minerva</p>
      {history === null && !historyError ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Reading your semesters</div>
      ) : historyError ? (
        <div className="mt-4">
          <EmptyState icon={<History className="h-5 w-5" />} title="Your semesters could not be read just now">
            Try again in a moment. If it keeps happening, the Admin can check that the Time Machine is in place.
          </EmptyState>
        </div>
      ) : chapters.length === 0 ? (
        <div className="mt-4 space-y-4">
          <EmptyState icon={<History className="h-5 w-5" />} title={history?.linked ? 'Your first semester is on its way' : 'Your semesters appear here'}>
            {history?.linked
              ? 'Each semester you serve is recorded in the Time Machine, and drawn here with your role.'
              : 'Once your record is linked to the Time Machine, your path is drawn here from your first semester.'}
          </EmptyState>
          {reports.length > 0 && <ul className="space-y-2.5">{reports.map((r) => <ReportLine key={r.id} r={r} first={false} />)}</ul>}
        </div>
      ) : (
        <>
          <h2 className="mt-2 font-serif text-2xl leading-tight text-accent sm:text-3xl" data-journey-headline>{journeyHeadline(chapters)}</h2>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1" data-journey-facts>
            {[
              <Figure key="s" n={semesters} one="semester" many="semesters" />,
              roles > 1 ? <Figure key="r" n={roles} one="role" many="roles" /> : null,
              published > 0 ? <Figure key="p" n={published} one="report" many="reports" /> : null,
            ].filter(Boolean).map((f, i) => (
              <Fragment key={i}>{i > 0 && <span className="sr-only">, </span>}{f}</Fragment>
            ))}
          </p>

          <ol className="relative mt-7" aria-label="Your path, first to now">
            {chapters.map((c, i) => (
              <li
                key={c.key}
                className="cj-step relative grid grid-cols-1 gap-x-8 gap-y-3 pb-8 pl-9 last:pb-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
                style={{ '--i': i } as CSSProperties}
                aria-current={c.current ? 'step' : undefined}
                data-journey-chapter={c.current ? 'now' : ''}
                data-motion
              >
                {i < chapters.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="cj-seg absolute -bottom-1 left-[9px] top-6 w-[2px] rounded-full"
                    style={{ '--a0': depth(i), '--a1': depth(i + 1) } as CSSProperties}
                    data-motion
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`cj-dot absolute left-0 top-1 h-5 w-5 rounded-full border-2 border-accent ${c.current ? 'cj-now bg-accent' : 'bg-background'}`}
                  data-motion
                />
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                    {chapterSpan(c)}{c.current ? <span className="text-accent"> · Now</span> : null}
                  </p>
                  <p className={`mt-1 font-serif leading-tight ${c.current ? 'text-2xl text-accent' : 'text-xl text-foreground'}`}>{c.title}</p>
                  <p className="cj-memory mt-1.5 font-serif text-[15px] italic leading-snug text-foreground/65" data-journey-memory>{c.memory}</p>
                </div>
                <ChapterReports c={c} />
              </li>
            ))}
          </ol>

          {projectsError && <p className="mt-2 text-xs text-muted-foreground">Your reports could not be read just now.</p>}
          {!projects && !projectsError && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />Reading your reports</p>}
          {projects && !projectsError && reports.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground" data-journey-no-reports>A report you write appears here, in its semester, once its authors name you.</p>
          )}
          <p className="mt-6 border-t border-separator pt-3 text-xs leading-relaxed text-muted-foreground">
            From the Time Machine. If a semester is missing or wrong, the President or the Vice President can correct it
            {canSeeRosters ? <> in <Link to={workspacePath('people', 'people-rosters')} className="text-accent underline underline-offset-2">People, Time Machine</Link></> : null}.
          </p>
        </>
      )}
    </section>
  );
}

export default CareerJourney;
