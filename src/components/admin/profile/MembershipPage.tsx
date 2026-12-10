import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import logoWhite from '@/assets/logo-white.svg';
import { Link } from 'react-router-dom';
import { Award, Download, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { verifyPath, type CertificateStatus } from '@/lib/certificate-api';
import { heroFacts, heroLine, heroTiles } from '@/lib/membership-hero';
import { useAuth } from '@/contexts/AuthContext';
import { myCircle } from '@/lib/profile-api';
import { currentSemester } from '@/lib/semester';
import { useTakingTurns } from '@/components/admin/motion/useTakingTurns';
import type { CareerHistory, MyProjects } from '@/lib/profile-api';
import { StatusChip, longDate } from '@/components/admin/profile/profile-ui';
import { MyFeeSection } from '@/components/admin/profile/FeeStatusCard';
import { MemberBenefits } from '@/components/admin/profile/MemberBenefits';
import { CertificatePreview } from '@/components/admin/profile/CertificatePreview';
import { careerSemesters, type SemesterGroup } from '@/components/admin/profile/career-semesters';
import { CareerJourney } from '@/components/admin/profile/CareerJourney';
import { SemesterStoryCard } from '@/components/admin/profile/SemesterStoryCard';

// =====================================================================
// MY PROFILE, MEMBERSHIP (Step 97B).
// ---------------------------------------------------------------------
// Your path through the Society: the role you held in every semester,
// the reports you worked on, and the certificate of your membership; and,
// since Step 106, where your membership fee stands (FeeStatusCard); and,
// since Step 114, what the partner companies offer members (MemberBenefits,
// drawn only for a current member when there is something to show).
//
// THE CAREER (Step 124, redrawn from scratch as the President asked): one
// card, CareerJourney, that holds the whole path and the reports together,
// as one line from the first semester to now. A run of semesters with the
// same role is one chapter, with a line of memory ("The day you managed
// your own team.") and the reports written in it; the first published
// report is remembered. Nothing is drawn for a semester the rosters do
// not have: an empty point would assert a semester of leave the record
// may simply be missing. The chapters come from src/lib/career-journey.ts.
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
// role, the semester and Download PDF. The welcome's logo is centred on
// the card's right edge and as tall as the card allows.
//
// Step 124: the semester's story (SemesterStoryCard) moved here from
// Commitment, under the welcome, and the career and the reports became
// the one card described above.
// =====================================================================

const STANDING_NOTE: Record<string, string> = {
  on_exchange: 'On exchange',
  one_semester_pause: 'Semester of leave',
};


/** The night sky behind the welcome, loaded on its own (Step 127). */
const HeroSky = lazy(() => import('@/components/admin/motion/HeroSky'));

function Stat({ value, label, turn, factKey }: { value: string; label: string; turn: number; factKey: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl bg-accent-foreground/10 px-3 py-2.5 backdrop-blur-[2px] sm:px-4 sm:py-3" data-motion>
      {/* Step 127: a new figure arrives with a short rise (`.mh-turn`, transform and opacity). */}
      <div key={factKey} className={turn > 0 ? 'mh-turn' : undefined} data-motion>
        <div className="truncate font-serif text-lg leading-tight tabular-nums sm:text-2xl">{value}</div>
        {/* On a phone the label may take two lines (three below 380 pixels,
            where People you worked with needs them), always reserved, so the
            card keeps its height as the figures take turns. */}
        <div className="mt-0.5 min-h-[2.5em] text-[11px] uppercase leading-tight tracking-normal text-accent-foreground/75 max-[379px]:min-h-[3.75em] sm:min-h-0 sm:truncate sm:text-xs sm:leading-snug sm:tracking-wider">{label}</div>
      </div>
    </div>
  );
}

/**
 * THE WELCOME (Step 115; warm since Step 127, as the President asked): the
 * member's first name, one line of the day that speaks to them as one of
 * the Society's own (src/lib/membership-hero.ts), and three of their
 * figures taking turns, on the real night sky over Milan (HeroSky), the
 * Society's purple rising from the foot of the card.
 */
function WelcomeCard({ firstName, groups, published, loading }: {
  firstName: string | null; groups: SemesterGroup[]; published: number; loading: boolean;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [people, setPeople] = useState<number | null>(null);
  useEffect(() => {
    if (!userId) return undefined;
    let alive = true;
    myCircle().then((c) => { if (alive) setPeople(c ? c.people : null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [userId]);
  const input = useMemo(() => ({ firstName, semesters: groups, reports: published, people, today: new Date() }), [firstName, groups, published, people]);
  const facts = useMemo(() => heroFacts(input), [input]);
  const turn = useTakingTurns(facts.length);
  const tiles = heroTiles(facts, turn);
  return (
    <section aria-labelledby="ms-welcome" className="relative overflow-hidden rounded-2xl bg-black text-accent-foreground" data-membership-welcome>
      <Suspense fallback={null}><HeroSky semesterKey={currentSemester().key} /></Suspense>
      {/* The Society's purple, rising from the foot of the card, under the words. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-accent/85 via-accent/35 to-transparent" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-4 left-[45%] right-4 flex items-center justify-end sm:inset-y-6 sm:right-7" data-welcome-logo>
        <img
          src={logoWhite}
          alt=""
          draggable={false}
          className="h-full max-h-full w-auto max-w-full select-none object-contain object-right opacity-[0.08]"
        />
      </div>
      <div className="relative p-5 sm:p-7">
        <p className="text-[11px] uppercase tracking-[0.18em] text-accent-foreground/70">Minerva Investment Management Society</p>
        <h2 id="ms-welcome" className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">
          {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
        </h2>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-accent-foreground/90" aria-live="polite" data-welcome-line>
          {loading ? 'Reading your path through the Society.' : heroLine(input)}
        </p>
        {/* Three figures at every width, taking turns with the others. */}
        <div className="mt-5 grid max-w-xl grid-cols-3 gap-2 sm:gap-3" data-welcome-figures>
          {loading
            ? ['Member since', 'Days with Minerva', 'Semesters'].map((l) => <Stat key={l} value="-" label={l} turn={0} factKey={l} />)
            : tiles.map((f, i) => <Stat key={i} value={f.value} label={f.label} turn={turn} factKey={f.key} />)}
        </div>
      </div>
    </section>
  );
}

export function MembershipPage({
  history, historyError, projects, projectsError, certificate, onCertificate, issuing, canSeeRosters, firstName = null, canPreview = false,
}: {
  /** Step 115: the member's first name, for the welcome. */
  firstName?: string | null;
  /** Step 124: the President and the Vice-President preview the semester's story before it opens. */
  canPreview?: boolean;
  history: CareerHistory | null;
  historyError: boolean;
  projects: MyProjects | null;
  projectsError: boolean;
  certificate: CertificateStatus | null;
  onCertificate: () => void;
  issuing: boolean;
  /** The reader can open Upload report (from the Report Archive). */
  canUpload?: boolean;
  /** The reader can open People, Time Machine. */
  canSeeRosters: boolean;
}) {
  const groups = useMemo(() => careerSemesters(history), [history]);
  const reports = projects?.reports ?? [];
  const published = reports.filter((r) => r.status === 'published').length;
  const loadingHistory = !history && !historyError;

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
      {/* Step 124: the semester's story, here since Step 124 (on Commitment before). */}
      <SemesterStoryCard history={history} projects={projects} firstName={firstName} canPreview={canPreview} />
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
      {/* Step 124: the career and the reports, one card, one line from the first semester to now. */}
      <CareerJourney
        history={history}
        historyError={historyError}
        projects={projects}
        projectsError={projectsError}
        canSeeRosters={canSeeRosters}
        groups={groups}
      />
    </div>
  );
}
