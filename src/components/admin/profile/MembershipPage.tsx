import { useMemo } from 'react';
import logoWhite from '@/assets/logo-white.svg';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Award, ChevronRight, Download, ExternalLink, FileText, History, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { workspacePath } from '@/lib/workspace-nav';
import { rosterDivisionLabel, rosterTeamLabel } from '@/lib/rosters';
import { reportTypeLabel } from '@/lib/report-meta';
import { verifyPath, type CertificateStatus } from '@/lib/certificate-api';
import { journeyLine } from '@/lib/membership-welcome';
import {
  academicYearOf, semesterOrdinal, type CareerEntry, type CareerHistory, type MyProjects, type ProjectReport,
} from '@/lib/profile-api';
import {
  EmptyState, ProfileCard, ShowMore, StatusChip, longDate, monthYear,
} from '@/components/admin/profile/profile-ui';
import { MyFeeSection } from '@/components/admin/profile/FeeStatusCard';
import { MemberBenefits } from '@/components/admin/profile/MemberBenefits';
import { CertificatePreview } from '@/components/admin/profile/CertificatePreview';

// =====================================================================
// MY PROFILE, MEMBERSHIP (Step 97B).
// ---------------------------------------------------------------------
// Your path through the Society: the role you held in every semester,
// the reports you worked on, and the certificate of your membership; and,
// since Step 106, where your membership fee stands (FeeStatusCard); and,
// since Step 114, what the partner companies offer members (MemberBenefits,
// drawn only for a current member when there is something to show).
//
// THE CAREER IS A TIMELINE, NEWEST FIRST, GROUPED BY ACADEMIC YEAR. A
// semester is the Society's unit of time (offices, the fee and the
// commitment all run by semester), and the academic year is how members
// count them ("my second year"), so the years are the headings and the
// semesters the points on the line. The current semester leads, marked
// Now. A semester whose role differs from the one before carries New
// role, so a promotion or a move between divisions is seen at a glance
// without the page claiming to know which it was. Nothing is drawn for a
// semester the rosters do not have: an empty point would assert a
// semester of leave the record may simply be missing.
//
// It reads the rosters (People, Time Machine) for the signed-in member only,
// through my_roster_history; the reports through my_report_projects, by
// the rule the report pages use to link an author to a person.
//
// Step 115: the first page of My Profile, and it greets the member. It
// opens with a card in the Society's colour, as a membership card: the
// member's first name, where they are in their path ("Your fourth semester
// with Minerva, as ..."), and the three numbers that used to sit in their
// own row (member since, semesters, published reports). The fee follows,
// written as a statement to the member, then the partner companies'
// benefits as logo tiles, then the path, the certificate and the reports.
//
// Step 116: the certificate sits beside the fee on a wide screen (below it,
// above the benefits, on a phone), drawn as a small framed certificate with
// its one action. Step 120: the two share the row evenly, and the card
// shows the certificate itself, in small (CertificatePreview), beside the
// role, the semester and Download PDF. The reports are "Your publications", each with its date
// set in a block, its kind and the member's role, and a count of published
// and in progress. The career opens with the path of roles, first to
// latest, before the semesters. The welcome's logo is centred on the
// card's right edge and as tall as the card allows.
// =====================================================================

const STANDING_NOTE: Record<string, string> = {
  on_exchange: 'On exchange',
  one_semester_pause: 'Semester of leave',
};

interface SemesterGroup {
  semester: string;
  label: string;
  roles: CareerEntry[];
  current: boolean;
  status?: string;
}

/** Every semester with its roles, newest first, current one included. */
export function careerSemesters(history: CareerHistory | null): SemesterGroup[] {
  if (!history) return [];
  const map = new Map<string, SemesterGroup>();
  const add = (e: CareerEntry, current: boolean) => {
    const g = map.get(e.semester) ?? { semester: e.semester, label: e.label, roles: [], current, status: e.status };
    if (!g.roles.some((r) => r.role === e.role && r.division === e.division)) g.roles.push(e);
    map.set(e.semester, g);
  };
  if (history.current) add(history.current, true);
  for (const e of history.entries) add(e, false);
  return [...map.values()].sort((a, b) => semesterOrdinal(b.semester) - semesterOrdinal(a.semester));
}

function roleKey(g: SemesterGroup) {
  return g.roles.map((r) => `${r.role}|${r.division}`).sort().join(';');
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-accent-foreground/10 px-3 py-2.5 sm:px-4 sm:py-3">
      <div className="font-serif text-lg leading-tight tabular-nums sm:text-2xl">{value}</div>
      <div className="mt-0.5 text-[11px] uppercase leading-snug tracking-wider text-accent-foreground/75 sm:text-xs">{label}</div>
    </div>
  );
}

/** The welcome: a card in the Society's colour, as a membership card. */
function WelcomeCard({ firstName, groups, published, loading }: {
  firstName: string | null; groups: SemesterGroup[]; published: number; loading: boolean;
}) {
  const firstSemester = groups[groups.length - 1]?.label ?? null;
  const semestersServed = groups.length;
  return (
    <section aria-labelledby="ms-welcome" className="relative overflow-hidden rounded-2xl bg-accent text-accent-foreground" data-membership-welcome>
      {/* Step 116: centred on the right edge, as tall as the card (less its
          margins) at every height the card takes. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-4 left-[45%] right-4 flex items-center justify-end sm:inset-y-6 sm:right-7" data-welcome-logo>
        <img
          src={logoWhite}
          alt=""
          draggable={false}
          className="h-full max-h-full w-auto max-w-full select-none object-contain object-right opacity-[0.09]"
        />
      </div>
      <div className="relative p-5 sm:p-7">
        <p className="text-[11px] uppercase tracking-[0.18em] text-accent-foreground/70">Minerva Investment Management Society</p>
        <h2 id="ms-welcome" className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">
          {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
        </h2>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-accent-foreground/85" aria-live="polite">
          {loading ? 'Reading your path through the Society.' : journeyLine(groups)}
        </p>
        {/* One row at every width: three numbers read together, the label under each. */}
        <div className="mt-5 grid max-w-xl grid-cols-3 gap-2 sm:gap-3">
          <Stat value={loading ? '-' : firstSemester ?? 'Not yet'} label="Member since" />
          <Stat value={String(semestersServed)} label={semestersServed === 1 ? 'Semester' : 'Semesters'} />
          <Stat value={String(published)} label={published === 1 ? 'Published report' : 'Published reports'} />
        </div>
      </div>
    </section>
  );
}

/** The roles held, first to latest, each named once where it began. */
export function rolePath(groups: SemesterGroup[]): { label: string; since: string }[] {
  const steps: { label: string; since: string }[] = [];
  for (const g of [...groups].reverse()) {
    const label = g.roles.map((r) => r.role).join(' and ');
    if (!label) continue;
    if (steps[steps.length - 1]?.label !== label) steps.push({ label, since: g.label });
  }
  return steps;
}

function RolePath({ groups }: { groups: SemesterGroup[] }) {
  const steps = rolePath(groups);
  if (steps.length < 2) return null;
  return (
    <div className="mb-5 rounded-lg bg-muted/40 px-3 py-3" data-role-path>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Your path, first to latest</p>
      <ol className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-2">
        {steps.map((st, i) => {
          const latest = i === steps.length - 1;
          return (
            <li key={`${st.label}|${st.since}`} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
              <span
                className={`rounded-full border px-2.5 py-1 text-xs leading-tight ${latest ? 'border-accent bg-accent text-accent-foreground' : 'border-separator bg-background text-foreground/85'}`}
                title={`From ${st.since}`}
              >
                {st.label}<span className="sr-only">, from {st.since}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Timeline({ groups }: { groups: SemesterGroup[] }) {
  // Academic years, newest first, each with its semesters, newest first.
  const years = useMemo(() => {
    const out: { year: string; semesters: SemesterGroup[] }[] = [];
    for (const g of groups) {
      const year = academicYearOf(g.semester);
      const last = out[out.length - 1];
      if (last && last.year === year) last.semesters.push(g);
      else out.push({ year, semesters: [g] });
    }
    return out;
  }, [groups]);
  const oldest = groups[groups.length - 1]?.semester;

  return (
    <ol className="space-y-5" aria-label="Your semesters, newest first">
      {years.map(({ year, semesters }) => (
        <li key={year}>
          <h3 className="mb-2 font-body text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Academic year {year}
          </h3>
          <ol className="ml-1.5 border-l border-separator">
            {semesters.map((g) => {
              const index = groups.indexOf(g);
              const before = groups[index + 1];
              const changed = !!before && roleKey(before) !== roleKey(g);
              const joined = g.semester === oldest;
              return (
                <li key={g.semester} className="relative pb-4 pl-5 last:pb-0" aria-current={g.current ? 'step' : undefined} data-semester-current={g.current ? '' : undefined}>
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[5px] top-[7px] h-2.5 w-2.5 rounded-full border-2 ${g.current ? 'border-accent bg-accent ring-4 ring-accent/15' : 'border-accent bg-background'}`}
                  />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={`text-sm ${g.current ? 'font-semibold text-accent' : 'font-semibold text-foreground'}`}>{g.label}</span>
                    {g.current && <StatusChip tone="accent">Now</StatusChip>}
                    {g.current && g.status && STANDING_NOTE[g.status] && <StatusChip tone="neutral">{STANDING_NOTE[g.status]}</StatusChip>}
                    {joined && !g.current && <StatusChip tone="neutral">Joined</StatusChip>}
                    {changed && <StatusChip tone="neutral">New role</StatusChip>}
                  </div>
                  <ul className={`mt-1 space-y-1 ${g.current ? 'rounded-lg border border-accent/20 bg-accent/[0.04] px-3 py-2' : ''}`}>
                    {g.roles.map((r) => {
                      const team = rosterTeamLabel(r.team);
                      return (
                        <li key={`${r.role}|${r.division}`}>
                          <span className="font-serif text-lg italic leading-snug text-foreground">{r.role}</span>
                          <span className="block text-xs text-muted-foreground">
                            {rosterDivisionLabel(r.division)}{team ? ` · ${team}` : ''}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ol>
        </li>
      ))}
    </ol>
  );
}

/** The report's date as a block: the month over the year. */
function DateBlock({ iso }: { iso: string | null }) {
  const d = iso ? new Date(iso) : null;
  const ok = !!d && !Number.isNaN(d.getTime());
  return (
    <span className="flex w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-accent/[0.06] py-1.5 text-accent" aria-hidden="true">
      {ok ? (
        <>
          <span className="text-[10px] font-semibold uppercase tracking-wider">{d!.toLocaleDateString('en-GB', { month: 'short' })}</span>
          <span className="font-serif text-base leading-none tabular-nums">{d!.getFullYear()}</span>
        </>
      ) : <FileText className="my-1 h-4 w-4" />}
    </span>
  );
}

function ProjectRow({ r }: { r: ProjectReport }) {
  const kind = reportTypeLabel(r.report_type);
  const meta = [r.date ? monthYear(r.date) : null, r.role ? `as ${r.role}` : null].filter(Boolean).join(', ');
  return (
    <li className="relative flex items-start gap-3 py-3 first:pt-0 last:pb-0 max-lg:min-h-11">
      <DateBlock iso={r.date} />
      <div className="min-w-0 flex-1">
        {/* On a phone the whole row opens the report, so the title is not
            the only small place to tap. */}
        {r.slug ? (
          <a href={`/archive/${r.slug}`} target="_blank" rel="noopener noreferrer" className="font-serif text-[17px] leading-snug text-foreground underline-offset-2 hover:text-accent hover:underline max-lg:after:absolute max-lg:after:inset-0 max-lg:after:content-['']">
            {r.title}<span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <span className="font-serif text-[17px] leading-snug text-foreground">{r.title}</span>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {kind && <StatusChip tone="neutral">{kind}</StatusChip>}
          {r.status === 'draft' && <StatusChip tone="waiting">In progress</StatusChip>}
          {r.status === 'blocked' && <StatusChip tone="neutral">Not published</StatusChip>}
          {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
        </div>
      </div>
      {r.slug && <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </li>
  );
}

export function MembershipPage({
  history, historyError, projects, projectsError, certificate, onCertificate, issuing, canUpload, canSeeRosters, firstName = null,
}: {
  /** Step 115: the member's first name, for the welcome. */
  firstName?: string | null;
  history: CareerHistory | null;
  historyError: boolean;
  projects: MyProjects | null;
  projectsError: boolean;
  certificate: CertificateStatus | null;
  onCertificate: () => void;
  issuing: boolean;
  /** The reader can open Upload report (from the Report Archive). */
  canUpload: boolean;
  /** The reader can open People, Time Machine. */
  canSeeRosters: boolean;
}) {
  const groups = useMemo(() => careerSemesters(history), [history]);
  const reports = projects?.reports ?? [];
  const published = reports.filter((r) => r.status === 'published').length;
  const loadingHistory = !history && !historyError;
  const loadingProjects = !projects && !projectsError;

  // --- career --------------------------------------------------------------
  const career = (
    <ProfileCard title="Career inside Minerva" headingId="ms-career">
      {loadingHistory ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Reading your semesters</div>
      ) : historyError ? (
        <EmptyState icon={<History className="h-5 w-5" />} title="Your semesters could not be read just now">
          Try again in a moment. If it keeps happening, the Admin can check that the Time Machine is in place.
        </EmptyState>
      ) : groups.length === 0 ? (
        <EmptyState icon={<History className="h-5 w-5" />} title={history?.linked ? 'Your first semester is on its way' : 'Your semesters appear here'}>
          {history?.linked
            ? 'Each semester you serve is recorded in the Time Machine, and listed here with your role.'
            : 'Once your record is linked to the Time Machine, every semester you have served is listed here with your role, from the first.'}
        </EmptyState>
      ) : (
        <>
          <RolePath groups={groups} />
          <Timeline groups={groups} />
          <p className="mt-5 border-t border-separator pt-3 text-xs leading-relaxed text-muted-foreground">
            From the Time Machine: past semesters as recorded, this semester from the register. If a semester is missing or wrong, the
            President or the Vice President can correct it{canSeeRosters ? <> in <Link to={workspacePath('people', 'people-rosters')} className="text-accent underline underline-offset-2">People, Time Machine</Link></> : null}.
          </p>
        </>
      )}
    </ProfileCard>
  );

  // --- projects ------------------------------------------------------------
  const inProgress = reports.filter((r) => r.status !== 'published').length;
  const projectsCard = (
    <ProfileCard
      title="Your publications"
      headingId="ms-projects"
      action={reports.length > 0 ? (
        <span className="text-xs text-muted-foreground tabular-nums" data-publication-count>
          {published} published{inProgress ? `, ${inProgress} in progress` : ''}
        </span>
      ) : undefined}
    >
      {loadingProjects ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Reading your reports</div>
      ) : projectsError ? (
        <EmptyState icon={<FileText className="h-5 w-5" />} title="Your reports could not be read just now">
          Try again in a moment.
        </EmptyState>
      ) : reports.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="No publication names you yet"
          action={(
            <a href="/archive" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-accent underline underline-offset-2 max-lg:min-h-11">
              Browse the research archive<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        >
          A report you write is listed here once its authors include you, as on its cover.
          {canUpload ? <> Authors are set when a report is uploaded, with <Link to={workspacePath('reports', 'reports-upload')} className="text-accent underline underline-offset-2">Upload report</Link> on the Report Archive.</> : ' Your Head of Division sets them when the report is uploaded.'}
        </EmptyState>
      ) : (
        <>
          <ShowMore
            items={reports}
            initial={5}
            noun="reports"
            className="divide-y divide-separator"
            render={(r) => <ProjectRow key={r.id} r={r} />}
          />
          <p className="mt-4 border-t border-separator pt-3 text-xs leading-relaxed text-muted-foreground">
            Each published report opens on its own page in the research archive, with its PDF. A report shows here when its
            authors name you, as the report page links them.
          </p>
        </>
      )}
    </ProfileCard>
  );

  // --- certificate -----------------------------------------------------------
  // For a member who can have one, and for a former member among the
  // alumni (the last semester they served). The download is a read, so it
  // works on a phone as well (`data-ro`). Step 116: drawn as a small framed
  // certificate, with its one action under it.
  const certificateCard = certificate ? (() => {
    const ready = certificate.eligible && !certificate.withdrawn;
    const issued = ready ? certificate.certificate : null;
    return (
      <section aria-labelledby="ms-certificate" className="flex h-full w-full flex-col rounded-xl border border-separator bg-background p-5 sm:p-6" data-certificate-card={ready ? (issued ? 'issued' : 'ready') : 'unavailable'}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="ms-certificate" className="font-serif text-xl leading-tight text-accent">Membership certificate</h2>
          {ready && (issued ? <StatusChip tone="positive">Issued</StatusChip> : <StatusChip tone="accent">Ready</StatusChip>)}
        </div>
        {ready ? (
          // Step 120: the certificate itself, in small (its first page, from
          // the PDF the member downloads), beside the role, the semester and
          // the one action; pressed, it opens larger. No more description
          // of it: the picture says what it certifies.
          <div className="mt-4 flex flex-1 items-start gap-4 sm:gap-6">
            <div className="w-28 shrink-0 sm:w-36 xl:w-40">
              <CertificatePreview
                version={issued ? issued.code : `ready:${certificate.role_label}:${certificate.semester_label}`}
                label={`${certificate.role_label ?? ''}, ${certificate.semester_label}`}
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col self-stretch">
              <p className="font-serif text-2xl italic leading-tight text-accent">{certificate.role_label}</p>
              <p className="mt-1 text-sm text-foreground/80">
                {certificate.semester_label}{certificate.holder_status === 'alumni' ? ', the last semester you served' : ''}
              </p>
              <div className="mt-auto space-y-2 pt-4">
                <Button data-ro variant="solid" className="h-11 w-full lg:h-10" disabled={issuing} onClick={onCertificate}>
                  {issuing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                  Download PDF
                </Button>
                {issued ? (
                  <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                    <span>
                      Certificate {issued.code}, issued {longDate(issued.issued_at)}.{' '}
                      <Link data-ro to={verifyPath(issued.code)} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
                        Check it online<span className="sr-only"> (opens in a new tab)</span>
                      </Link>
                    </span>
                  </p>
                ) : (
                  <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                    <span>Your first download issues it, with a code anyone can check at minervaims.org/verify.</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-dashed border-separator px-4 py-4">
            <Award className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-muted-foreground">
              {certificate.reason || 'A certificate is available to members on the register for the current semester, and to former members among the alumni.'}
            </p>
          </div>
        )}
      </section>
    );
  })() : null;

  return (
    <div className="space-y-4">
      {/* Step 115: the welcome, with the three numbers. */}
      <WelcomeCard firstName={firstName} groups={groups} published={published} loading={loadingHistory} />
      <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch" data-fee-certificate-row>
        <div className="min-w-0 empty:hidden xl:flex-1 xl:basis-0"><MyFeeSection /></div>
        {/* Step 106: where your membership fee stands (the fee emails and the
            Dashboard open the page here, ?show=fee). Step 116: the
            certificate beside it, below it on a narrow screen; with no fee,
            the certificate takes the row. Step 120: the two share it evenly. */}
        {certificateCard && <div className="min-w-0 xl:flex-1 xl:basis-0">{certificateCard}</div>}
      </div>
      {/* Step 114: the partner companies' codes, for members only. */}
      <MemberBenefits />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 lg:col-span-7">{career}</div>
        <div className="min-w-0 lg:col-span-5">{projectsCard}</div>
      </div>
    </div>
  );
}
