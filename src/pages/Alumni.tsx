import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Seo } from '@/components/shared/Seo';
import { PageIntroduction, PageLoader } from '@/components/shared';
import alumniBgAsset from '@/assets/MIMS_Alumni_Background-v2.webp.asset.json';
import { heroImage } from '@/lib/asset-image';
const alumniBg = heroImage(alumniBgAsset.url);
import AlumniGlobe from '@/components/AlumniGlobe';
import { supabase } from '@/integrations/supabase/client';
import { useImagePreload } from '@/hooks/useImagePreload';
import { HERO_OVERLAY_URL } from '@/lib/hero-overlay';
import linkedinIcon from '@/assets/linkedin-icon.png';
import { normaliseCity } from '@/lib/city-format';
import { ClearFilters } from '@/components/shared/ClearFilters';
import { AlumniCallsCarousel } from '@/components/alumni/AlumniCallsCarousel';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { NumbersSection } from '@/components/numbers/NumbersSection';
import { alumniCareerLabel, isAlumniCareerKey } from '@/lib/alumni-careers';
import { Link } from 'react-router-dom';
import footerLogo from '@/assets/footer-logo.svg';
import { useAuth } from '@/contexts/AuthContext';
import { useAccess } from '@/hooks/useAccess';
import { workspacePath } from '@/lib/workspace-nav';
import { AlumniNetworkFigures, type AlumniCareers } from '@/components/alumni/AlumniNetworkFigures';
import { useKeyNumbers } from '@/hooks/useKeyNumbers';
import { pageDataKey, readPageData } from '@/lib/page-data';
import { ALUMNI } from '@/lib/pages-content/alumni';
import { networkFigures } from '@/lib/society-description';
import { isTrackRecordData } from '@/lib/track-record';

// =====================================================================
// Public alumni page. The full directory is a privilege of the workspace
// (active members and alumni with an account): this page receives ONLY
// the 50 most recent alumni from the public_alumni_directory RPC (100
// until Step 120), while the three filters draw their options from the
// ENTIRE base and report how many people match overall, even when the
// matches are not shown here.
//
// STEP 120: THE WAY TO THE WHOLE DIRECTORY CANNOT BE MISSED. Members said
// they had not realised that signing in to the Workspace opens the whole
// alumni network, so the page says so in the Society's colour where the
// list begins, again where it ends, and beside any count of people the
// page cannot show: sign in (and come back to the Workspace's Alumni), or,
// as an alumnus without an account, ask for one.
// =====================================================================

interface AlumniRecord {
  id: string;
  name: string;
  surname: string;
  graduation_year: number;
  company: string | null;
  city: string | null;
  linkedin_url: string | null;
  job_area: string | null;
  /** Step 107: the alumnus's career area, one of twelve (src/lib/alumni-careers.ts). */
  career_area?: string | null;
}

interface DirectoryPayload {
  total: number;
  rows: AlumniRecord[];
  job_areas: string[];
  /** The career areas in use, in the list's order (Step 107). */
  career_areas?: string[];
  companies: string[];
  cities: string[];
}

const ALUMNI_PER_PAGE = 25;
const CONTACT = 'as.minerva@unibocconi.it';

/** Step 120: how many alumni the public page shows (public_alumni_directory returns this many). */
const PUBLIC_ALUMNI_SHOWN = 50;

/**
 * What the build wrote into this page's HTML (Step 133, vite.static-pages.ts):
 * the career areas the copy for readers without JavaScript shows, so the
 * page and that copy give the same figures to the digit.
 */
interface AlumniPageData { careers: AlumniCareers | null }

/** How long the page waits for the career areas before it is drawn without them. */
const CAREERS_WAIT_MS = 2500;

/** The workspace's alumni directory, where signing in leads. */
const WORKSPACE_ALUMNI = workspacePath('people', 'people-alumni');

/**
 * STEP 120: THE WHOLE NETWORK IS ONE SIGN-IN AWAY, said where nobody can
 * miss it. In the Society's colour, with the action itself: sign in (and
 * land on the Workspace's Alumni page), or open it when already signed in.
 *
 * Step 121: once on the page, between the alumni calls and the Alumni List,
 * under the Society's full logo (the footer's white seal, already loaded on
 * this page), with the one line that says how to ask for access.
 */
function AlumniAccessCallout() {
  const { user } = useAuth();
  // Signed in: the directory if the reader's role opens it (members, and
  // since Step 120 alumni accounts); otherwise how to ask for access, never
  // a link to a page their role does not open.
  const { canView } = useAccess();
  const opens = !!user && canView('people-alumni');
  const subject = encodeURIComponent('Access to the alumni network in the Minerva Workspace');
  const askFor = `mailto:${CONTACT}?subject=${subject}`;
  return (
    <aside
      aria-labelledby="alumni-access"
      className="bg-accent text-accent-foreground px-6 py-7 md:px-10 md:py-9"
      data-alumni-access="list"
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between md:gap-10">
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-7">
          <img
            src={footerLogo}
            alt="Minerva Investment Management Society"
            className="h-20 w-20 shrink-0 md:h-24 md:w-24"
            width={96}
            height={96}
            loading="lazy"
            decoding="async"
            data-alumni-access-logo
          />
          <div>
            <h3 id="alumni-access" className="font-serif text-2xl md:text-[1.75rem] leading-tight">
              {ALUMNI.access.heading}
            </h3>
            <p className="mt-2 max-w-2xl font-body text-[15px] leading-relaxed text-accent-foreground/85">
              {ALUMNI.access.before}{' '}
              <a href={askFor} className="underline underline-offset-4 hover:text-accent-foreground">{CONTACT}</a>
              {' '}{ALUMNI.access.after}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center md:flex-col md:items-stretch lg:flex-row lg:items-center">
          {opens ? (
            <Link to={WORKSPACE_ALUMNI} className="alumni-access__cta" data-alumni-access-cta>{ALUMNI.access.open}</Link>
          ) : user ? (
            <a href={askFor} className="alumni-access__cta" data-alumni-access-cta>{ALUMNI.access.ask}</a>
          ) : (
            <Link to="/auth" state={{ from: WORKSPACE_ALUMNI }} className="alumni-access__cta" data-alumni-access-cta>{ALUMNI.access.signIn}</Link>
          )}
        </div>
      </div>
    </aside>
  );
}

const Alumni = () => {
  const { user } = useAuth();
  const [directory, setDirectory] = useState<DirectoryPayload | null>(null);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [careerFilter, setCareerFilter] = useState<string>('all');
  // Matches over the ENTIRE alumni base for the active filters (null while
  // loading). Step 128: the server gives no figure below 3 for a filtered
  // count, so one person cannot be singled out by narrowing the filters;
  // the page then says "fewer than 3" ('few').
  const [totalMatches, setTotalMatches] = useState<number | 'few' | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  // A report's author links here with ?person=<id> (Step 93).
  const [searchParams] = useSearchParams();
  const personParam = searchParams.get('person');
  const personFocused = useRef(false);
    // The dark wash over the hero is a SECOND downloaded image, not a gradient
  // (see lib/hero-overlay.ts). Preloading it with the photograph is what stops
  // the page opening on the bright, unshaded picture and darkening a moment
  // later. Both `.hero-overlay` and `.page-intro-overlay` use this same asset.
  const imagesLoaded = useImagePreload([alumniBg, HERO_OVERLAY_URL]);

  // THE NETWORK IN FIGURES (Step 133). The three totals are the registry's
  // (the number rule); the career areas come with the page when the build
  // wrote them into its HTML, and are read from the same public function as
  // the Track Record otherwise, before the page is shown, so nothing on it
  // moves or changes once it is on screen.
  const network = networkFigures(useKeyNumbers());
  const [embedded] = useState(() => readPageData<AlumniPageData>(pageDataKey.alumni()));
  const [careers, setCareers] = useState<AlumniCareers | null>(embedded?.careers ?? null);
  const [careersSettled, setCareersSettled] = useState(!!embedded?.careers);
  useEffect(() => {
    if (careersSettled) return;
    let alive = true;
    const cap = window.setTimeout(() => { if (alive) setCareersSettled(true); }, CAREERS_WAIT_MS);
    (supabase.rpc as unknown as (fn: string) => Promise<{ data: unknown; error: unknown }>)('public_track_record')
      .then(({ data, error }) => {
        if (!alive || error || !isTrackRecordData(data)) return;
        setCareers({ alumni_areas: data.alumni_areas ?? [], alumni_without_area: data.alumni_without_area ?? 0 });
      }, () => undefined)
      .finally(() => { if (alive) setCareersSettled(true); });
    return () => { alive = false; window.clearTimeout(cap); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase.rpc('public_alumni_directory');
        if (error) throw error;
        const payload = data as unknown as DirectoryPayload;
        // Cities are read through the formatter, so "milan", "Milano" and
        // "Milan" reach the page as the single option "Milan, Italy" both
        // in the list and in the filter.
        const rows = (payload?.rows ?? []).map((row) => ({
          ...row,
          city: normaliseCity(row.city) || null,
        }));
        const cities = [...new Set(
          (payload?.cities ?? []).map((c) => normaliseCity(c)).filter(Boolean),
        )].sort();
        setDirectory({
          total: payload?.total ?? 0,
          rows,
          job_areas: [...(payload?.job_areas ?? [])].sort(),
          career_areas: (payload?.career_areas ?? []).filter(isAlumniCareerKey),
          companies: [...(payload?.companies ?? [])].sort(),
          cities,
        });
      } catch (error) {
        console.error('Error fetching alumni:', error);
        setDirectory({ total: 0, rows: [], job_areas: [], career_areas: [], companies: [], cities: [] });
      } finally {
        setIsDataLoading(false);
      }
    })();
  }, []);

  // The page holds a loader while the directory arrives, so the browser's
  // own jump to #founders fires against a page that is not there yet. Once
  // the content is on screen, land on the anchor ourselves.
  useEffect(() => {
    if (isDataLoading || !imagesLoaded) return;
    if (window.location.hash !== '#founders') return;
    const id = window.setTimeout(() => {
      const target = document.getElementById('founders');
      if (!target) return;
      const top = target.getBoundingClientRect().top + window.scrollY - 112;
      window.scrollTo({ top, behavior: 'smooth' });
    }, 80);
    return () => window.clearTimeout(id);
  }, [isDataLoading, imagesLoaded]);

  const filtersActive = companyFilter !== 'all' || cityFilter !== 'all' || careerFilter !== 'all';

  // Step 120: from the globe, the list of one city (the other filters let go).
  const showCity = (cityKey: string) => {
    const options = directory?.cities ?? [];
    if (!options.includes(cityKey)) return;
    setCareerFilter('all');
    setCompanyFilter('all');
    setCityFilter(cityKey);
    setCurrentPage(1);
    window.requestAnimationFrame(() => document.getElementById('alumni-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  // The base-wide match count for the current filters comes from the server,
  // because most matching alumni may live beyond the visible 100.
  useEffect(() => {
    if (!filtersActive) { setTotalMatches(null); return; }
    let active = true;
    (async () => {
      try {
        // Step 107: by career area (public_alumni_match_count, migration
        // 20261124090000); the job areas as typed are no longer a filter.
        const { data, error } = await supabase.rpc('public_alumni_match_count', {
          p_career_area: careerFilter === 'all' ? undefined : careerFilter,
          p_company: companyFilter === 'all' ? undefined : companyFilter,
          p_city: cityFilter === 'all' ? undefined : cityFilter,
        });
        if (error) throw error;
        if (active) setTotalMatches(typeof data === 'number' ? data : 'few');
      } catch { if (active) setTotalMatches(null); }
    })();
    return () => { active = false; };
  }, [filtersActive, careerFilter, companyFilter, cityFilter]);

  const alumni = directory?.rows ?? [];

  const filteredAlumni = useMemo(() => {
    return alumni.filter((alumnus) => {
      const matchesCompany = companyFilter === 'all' || alumnus.company === companyFilter;
      const matchesCity = cityFilter === 'all' || alumnus.city === cityFilter;
      const matchesCareer = careerFilter === 'all' || alumnus.career_area === careerFilter;
      return matchesCompany && matchesCity && matchesCareer;
    });
  }, [alumni, companyFilter, cityFilter, careerFilter]);

  // Pagination for filtered alumni
  const totalPages = Math.ceil(filteredAlumni.length / ALUMNI_PER_PAGE);
  const paginatedAlumni = useMemo(() => {
    const startIndex = (currentPage - 1) * ALUMNI_PER_PAGE;
    return filteredAlumni.slice(startIndex, startIndex + ALUMNI_PER_PAGE);
  }, [filteredAlumni, currentPage]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [companyFilter, cityFilter, careerFilter]);

  // Open on the page of the alumnus a link points at, bring the entry into
  // view and outline it for a moment. Once, and only for the unfiltered list.
  useEffect(() => {
    if (!personParam || personFocused.current || isDataLoading || !imagesLoaded) return;
    const index = filteredAlumni.findIndex((a) => a.id === personParam);
    if (index < 0) return;
    personFocused.current = true;
    setCurrentPage(Math.floor(index / ALUMNI_PER_PAGE) + 1);
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`person-${personParam}`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-primary', 'bg-muted');
      window.setTimeout(() => el.classList.remove('ring-2', 'ring-primary', 'bg-muted'), 3000);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [personParam, filteredAlumni, isDataLoading, imagesLoaded]);

  // Group paginated alumni by graduation year
  const groupedAlumni = useMemo(() => {
    const groups: Record<number, AlumniRecord[]> = {};
    paginatedAlumni.forEach((alumnus) => {
      if (!groups[alumnus.graduation_year]) {
        groups[alumnus.graduation_year] = [];
      }
      groups[alumnus.graduation_year].push(alumnus);
    });
    return groups;
  }, [paginatedAlumni]);

  // Sort years descending
  const sortedYears = useMemo(() => {
    return Object.keys(groupedAlumni).map(Number).sort((a, b) => b - a);
  }, [groupedAlumni]);

  // Matches that exist in the base but are hidden from the public page.
  const hiddenMatches = filtersActive && typeof totalMatches === 'number'
    ? Math.max(0, totalMatches - filteredAlumni.length)
    : 0;
  const fewMatches = filtersActive && totalMatches === 'few';

  // Fixed founders list - always show these 5 in alphabetical order with full details from alumni database
  const founders = [
    { id: 'founder-1', name: 'Lucrezia', surname: 'Cimiotti', degree: "MSC ECONOMICS\nCLASS OF 2020", graduation_year: 2020, job_area: 'Markets (Structuring)', company: 'J.P.Morgan', city: normaliseCity('Paris'), linkedin_url: 'https://www.linkedin.com/in/lucrezia-cimiotti-5b2aa1151/' },
    { id: 'founder-2', name: 'Federico', surname: 'Fantauzzi', degree: "MSC ACCOUNTING\nCLASS OF 2020", graduation_year: 2020, job_area: 'Valuation & M&A', company: 'KPMG', city: normaliseCity('Milan'), linkedin_url: 'https://www.linkedin.com/in/federico-fantauzzi-a6a9b2160/' },
    { id: 'founder-3', name: 'Francesca', surname: 'Rigante', degree: "MSC ECONOMICS\nCLASS OF 2020", graduation_year: 2020, job_area: 'Markets', company: 'Citi', city: normaliseCity('London'), linkedin_url: 'https://www.linkedin.com/in/francesca-rigante-79b121143/' },
    { id: 'founder-4', name: 'Arturo', surname: 'Schembri', degree: "MSC ECONOMICS\nCLASS OF 2020", graduation_year: 2020, job_area: 'Brokerage', company: 'Hercle', city: normaliseCity('Milan'), linkedin_url: 'https://www.linkedin.com/in/arturo-schembri/' },
    { id: 'founder-5', name: 'Stefano', surname: 'Serio', degree: "MSC FINANCE\nCLASS OF 2020", graduation_year: 2020, job_area: 'Consulting', company: 'McKinsey&Co', city: normaliseCity('Milan'), linkedin_url: 'https://www.linkedin.com/in/stefano-serio-a272a6136/' },
  ];

  if (isDataLoading || !imagesLoaded || !careersSettled) {
    return <PageLoader />;
  }

  return (
    <div className="theme-alumni-accent">
      <Seo page="/people/alumni" />
      <div data-page-hero className="relative">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${alumniBg})` }} />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10">
          <PageIntroduction
            title={ALUMNI.title}
            transparentBackground
          />
        </div>
      </div>

      {/* Description Section */}
      <section className="pt-section-sm md:pt-section bg-background">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            {ALUMNI.intro.heading}
          </h2>
          <p className="font-body text-body-lg text-muted-foreground">
            {ALUMNI.intro.body}
          </p>
        </div>
      </section>

      {/* =================================================================
          FOUR BLOCKS IN ONE SECTION, SPACED LIKE FOUR SECTIONS.

          The globe, the founders, the alumni calls and the directory are
          four separate subjects, but they live inside a single container
          rather than in four `<section>` elements, because they share one
          measure and one background and splitting them would change
          nothing a reader can see.

          What a reader COULD see was the spacing. They were separated by
          80, 96 and 96 pixels, none of which is a value the site uses
          anywhere else, so this page read at roughly two thirds of the
          rhythm every other page keeps and at three different intervals
          within itself.

          They now carry `mb-section-sm md:mb-section`, which is 80 on a
          phone and 128 from md up: exactly the join /partnerships and
          /events put between two adjacent sections, and exactly the join
          this container already has with the description above it. The
          page reads 128 in, 128 between every block, and 128 out.
          (Step 124: Step 121 had doubled every join to 256, and the page
          asked for far more scrolling than its content needs; the four
          blocks are back on the site's rhythm.)
          ================================================================= */}
      <div className="container py-section-sm md:py-section">
        {/* Step 120: a city pressed on the globe opens its figures, and
            "See them in the list below" filters the list to that city. */}
        <AlumniGlobe onShowCity={showCity} />

        {/* Our Founders. The 2017 founding milestone on /about links straight here. */}
        <div id="founders" className="mb-section-sm md:mb-section scroll-mt-28">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">{ALUMNI.founders.heading}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-[.7rem] md:gap-5">
            {founders.map((founder) => (
              <article
                key={founder.id}
                className="group bg-muted p-[1.1rem] flex flex-col transition-colors duration-300 ease-out hover:bg-[#ece9f4] focus-within:bg-[#ece9f4]"
              >
                <h3 className="font-serif text-[1.25rem] text-foreground transition-transform duration-300 ease-out group-hover:-translate-y-[2px]">
                  {founder.surname} {founder.name}
                </h3>
                <p className="font-body text-[.74rem] uppercase tracking-[.08em] text-muted-foreground mt-1 whitespace-pre-wrap">
                  {founder.degree}
                </p>
                <p className="font-body text-body font-medium text-foreground mt-3">
                  {founder.company}
                </p>
                <p className="font-body text-small text-muted-foreground mt-1">
                  {founder.job_area}
                </p>
                <p className="font-body text-[0.95rem] text-muted-foreground mt-1">
                  {founder.city}
                </p>
                <div className="mt-auto pt-4">
                  {founder.linkedin_url && (
                    <a
                      href={founder.linkedin_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${founder.name} ${founder.surname} LinkedIn profile`}
                      className="tap-24 inline-flex text-accent"
                    >
                      <img src={linkedinIcon} alt="LinkedIn" width={23} height={23} className="w-[1.4375rem] h-[1.4375rem] shrink-0 object-contain" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Between the founders and the directory: the network in action.
            The section removes itself when there is no call with a poster
            to show, so the page never carries an empty shelf. */}
        <AlumniCallsCarousel />

        {/* Step 121: the whole network, one sign-in away, once on the page:
            after the alumni calls and before the Alumni List. */}
        <div className="mb-section-sm md:mb-section">
          <AlumniAccessCallout />
        </div>

        {/* THE DIRECTORY BEGINS HERE, and until now nothing said so. The
            founders above are six named people in a card grid; below is
            every alumnus the association has, behind three filters. On a
            phone, where the two are separated by a scroll rather than by
            being visible at once, the second simply began with a row of
            dropdowns and no explanation of what they filtered.

            The site's standard section heading: serif, accent, hairline
            under it. No descriptive copy - the list underneath is the
            description. */}
        <h2 id="alumni-list" className="scroll-mt-28 font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
          {ALUMNI.list.heading}
        </h2>

        {/* Filters: options span the ENTIRE alumni base; no labels, body font,
            flat corners, and the bar scrolls with the page (not sticky). */}
        <div className="pb-4 mb-4 border-b border-separator">
          {/* The three filters share the row edge to edge, so they line up with
              the alumni entries listed underneath instead of trailing off
              into empty space. */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={careerFilter}
              onChange={(e) => setCareerFilter(e.target.value)}
              className="font-body bg-background border border-separator px-3 h-10 w-full"
              aria-label="Career area"
            >
              <option value="all">All career areas</option>
              {(directory?.career_areas ?? []).map((key) => (
                <option key={key} value={key}>{alumniCareerLabel(key)}</option>
              ))}
            </select>

            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="font-body bg-background border border-separator px-3 h-10 w-full"
              aria-label="Company"
            >
              <option value="all">All Companies</option>
              {(directory?.companies ?? []).map((company) => (
                <option key={company} value={company}>{company}</option>
              ))}
            </select>

            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="font-body bg-background border border-separator px-3 h-10 w-full"
              aria-label="City"
            >
              <option value="all">All Cities</option>
              {(directory?.cities ?? []).map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
          </div>

          {/* The three filters stay the same width as the entries; the way
              out of them sits directly beneath. */}
          <ClearFilters
            count={
              (careerFilter !== 'all' ? 1 : 0) +
              (companyFilter !== 'all' ? 1 : 0) +
              (cityFilter !== 'all' ? 1 : 0)
            }
            onClear={() => { setCareerFilter('all'); setCompanyFilter('all'); setCityFilter('all'); }}
            className="mt-3"
          />

          <p className="font-body text-small text-muted-foreground mt-4">
            {fewMatches ? (
              <>
                Fewer than 3 people found across the alumni community{filteredAlumni.length > 0 && <>, of which {filteredAlumni.length} shown here</>}. Full access is restricted to active members and alumni: <Link to={user ? WORKSPACE_ALUMNI : '/auth'} state={user ? undefined : { from: WORKSPACE_ALUMNI }} className="text-accent underline underline-offset-4">{user ? 'see them all in the Workspace' : 'sign in to see them all'}</Link>.
              </>
            ) : filtersActive && typeof totalMatches === 'number' ? (
              <>
                {totalMatches} {totalMatches === 1 ? 'person' : 'people'} found across the alumni community
                {hiddenMatches > 0 && <>, of which {filteredAlumni.length} shown here. Full access is restricted to active members and alumni: <Link to={user ? WORKSPACE_ALUMNI : '/auth'} state={user ? undefined : { from: WORKSPACE_ALUMNI }} className="text-accent underline underline-offset-4">{user ? 'see them all in the Workspace' : 'sign in to see them all'}</Link>.</>}
                {hiddenMatches === 0 && <>.</>}
              </>
            ) : (
              <>{ALUMNI.list.showing(alumni.length, directory?.total ?? alumni.length)}</>
            )}
          </p>
        </div>


        {/* Alumni List */}
        {alumni.length === 0 ? (
          <p className="font-body text-muted-foreground">No alumni data available yet.</p>
        ) : filteredAlumni.length === 0 ? (
          <p className="font-body text-muted-foreground">
            {fewMatches
              ? 'None of the alumni shown here match your criteria, and fewer than 3 do across the alumni community. Full access is restricted to active members and alumni.'
              : filtersActive && typeof totalMatches === 'number' && totalMatches > 0
              ? `${totalMatches} ${totalMatches === 1 ? 'person' : 'people'} found, but outside the publicly visible list. Full access is restricted to active members and alumni.`
              : 'No alumni match your criteria.'}
          </p>
        ) : (
          <div className="space-y-8">
            {sortedYears.map((year) => (
              <div key={year}>
                <h3 className="font-serif text-heading mb-4 pb-2 border-b border-separator text-accent">
                  Class of {year}
                </h3>
                <div className="space-y-1">
                  {groupedAlumni[year]
                    .sort((a, b) => a.surname.localeCompare(b.surname))
                    .map((alumnus) => (
                      <div
                        key={alumnus.id}
                        id={`person-${alumnus.id}`}
                        className="px-4 py-3 hover:bg-muted/50 transition-colors"
                      >
                        {/* Mobile layout - stacked */}
                        <div className="sm:hidden">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-body-lg font-medium" style={{ fontFamily: '"Times New Roman", Times, serif' }}>
                              {alumnus.surname} {alumnus.name}
                            </span>
                            {alumnus.linkedin_url ? (
                              <a
                                href={alumnus.linkedin_url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <img src={linkedinIcon} alt="LinkedIn" width={23} height={23} className="w-[1.4375rem] h-[1.4375rem] shrink-0 object-contain" />
                              </a>
                            ) : null}
                          </div>
                          <p className="font-body text-small text-muted-foreground">
                            {alumnus.company || '-'}{alumnus.city ? ` · ${alumnus.city}` : ''}
                          </p>
                          {(alumnus.career_area || alumnus.job_area) && (
                            <p className="font-body text-xs text-muted-foreground/70 mt-0.5">
                              {[alumniCareerLabel(alumnus.career_area), alumnus.job_area].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>

                        {/* Desktop layout - 5 columns */}
                        <div className="hidden sm:flex items-center">
                          <span className="text-body-lg font-medium w-[20%] truncate text-left" style={{ fontFamily: '"Times New Roman", Times, serif' }}>
                            {alumnus.surname} {alumnus.name}
                          </span>
                          <span className="w-[10%] flex justify-start">
                            {alumnus.linkedin_url ? (
                              <a
                                href={alumnus.linkedin_url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <img src={linkedinIcon} alt="LinkedIn" width={23} height={23} className="w-[1.4375rem] h-[1.4375rem] shrink-0 object-contain" />
                              </a>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </span>
                          {/* The career area, the role as typed beside it on hover. */}
                          <span className="font-body text-body text-muted-foreground w-[25%] truncate text-left" title={alumnus.job_area || undefined}>
                            {alumniCareerLabel(alumnus.career_area) || alumnus.job_area || '-'}
                          </span>
                          <span className="font-body text-body text-muted-foreground w-[25%] truncate text-left">
                            {alumnus.company || '-'}
                          </span>
                          <span className="font-body text-body text-muted-foreground w-[20%] truncate text-left">
                            {alumnus.city || '-'}
                          </span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <Pagination className="mt-8 overflow-x-auto">
            <PaginationContent className="flex-wrap justify-center gap-1">
              <PaginationItem>
                <PaginationPrevious
                  onClick={() => currentPage > 1 && setCurrentPage(currentPage - 1)}
                  className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                />
              </PaginationItem>

              {(() => {
                const pages: (number | 'ellipsis')[] = [];
                if (totalPages <= 5) {
                  for (let i = 1; i <= totalPages; i++) pages.push(i);
                } else {
                  if (currentPage <= 3) {
                    pages.push(1, 2, 3, 4, 'ellipsis', totalPages);
                  } else if (currentPage >= totalPages - 2) {
                    pages.push(1, 'ellipsis', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
                  } else {
                    pages.push(1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', totalPages);
                  }
                }
                return pages.map((page, index) => (
                  <PaginationItem key={index}>
                    {page === 'ellipsis' ? (
                      <span className="px-3 py-2">...</span>
                    ) : (
                      <PaginationLink
                        isActive={currentPage === page}
                        onClick={() => setCurrentPage(page)}
                        className="cursor-pointer"
                      >
                        {page}
                      </PaginationLink>
                    )}
                  </PaginationItem>
                ));
              })()}

              <PaginationItem>
                <PaginationNext
                  onClick={() => currentPage < totalPages && setCurrentPage(currentPage + 1)}
                  className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        )}

      </div>

      {/* Step 133: how large the network is, that its directory is private
          and where it is kept, and the career areas, in full sentences.
          After the fifty names and before the key figures (the President's
          choice): the list above it is a part of the directory, and this
          says how large the whole is. */}
      <AlumniNetworkFigures figures={network} careers={careers} shown={alumni.length || PUBLIC_ALUMNI_SHOWN} />

      {/* <Page> in numbers: the last section before the footer (Step 92). */}
      <NumbersSection pageKey="alumni" />
    </div>
  );
};

export default Alumni;
