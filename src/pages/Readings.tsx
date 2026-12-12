import { useState, useEffect, lazy, Suspense } from 'react';
import { Seo } from '@/components/shared/Seo';
import { useNavigate } from 'react-router-dom';
import { PageIntroduction, PageLoader } from '@/components/shared';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useImagePreload } from '@/hooks/useImagePreload';
import { HERO_OVERLAY_URL } from '@/lib/hero-overlay';
import { Search, ChevronDown } from 'lucide-react';
import readingsBgAsset from '@/assets/mims-readings.webp.asset.json';
import { heroImage } from '@/lib/asset-image';
import { readingTypeLabels, type Reading, type ReadingType } from '@/components/readings/types';
import { workspacePath } from '@/lib/workspace-nav';
import { NumbersSection } from '@/components/numbers/NumbersSection';

// The bookcase (and its GSAP choreography) loads in its own chunk so the
// page's first paint stays light.
const Bookcase = lazy(() => import('@/components/readings/Bookcase'));

// Roles that can access the readings dashboard section
const readingsAccessRoles = [
  'admin', 'president', 'vice_president', 'head_of_asset_management',
  'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant',
  'portfolio_manager'
];

const Readings = () => {
  const readingsBg = heroImage(readingsBgAsset.url);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<ReadingType | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const { user, roles } = useAuth();
  const navigate = useNavigate();
    // The dark wash over the hero is a SECOND downloaded image, not a gradient
  // (see lib/hero-overlay.ts). Preloading it with the photograph is what stops
  // the page opening on the bright, unshaded picture and darkening a moment
  // later. Both `.hero-overlay` and `.page-intro-overlay` use this same asset.
  const imagesLoaded = useImagePreload([readingsBg, HERO_OVERLAY_URL]);


  // Check if user can submit readings
  const canSubmit = user && roles.some(r => readingsAccessRoles.includes(r.role));

  useEffect(() => {
    const fetchReadings = async () => {
      try {
        const { data, error } = await supabase
          .from('readings')
          .select('*')
          .order('display_order', { ascending: true });

        if (error) throw error;
        setReadings((data as Reading[]) || []);
      } catch (error) {
        console.error('Error fetching readings:', error);
      } finally {
        setIsDataLoading(false);
      }
    };

    fetchReadings();
  }, []);

  const handleSubmitClick = () => {
    if (canSubmit) {
      // Deep link into the workspace subsection that actually holds this
      // library: Website > Readings, where a recommendation is added.
      navigate(workspacePath('website', 'website-readings'));
    }
  };

  if (isDataLoading || !imagesLoaded) {
    return <PageLoader />;
  }

  return (
    <>
      <Seo page="/readings" />
      {/* First Section: Title with Background */}
      <div data-page-hero className="relative">
        <div 
          className="absolute inset-0 bg-cover bg-center" 
          style={{ backgroundImage: `url(${readingsBg})` }} 
        />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10">
          <PageIntroduction
            title="Reading Recommendations"
            transparentBackground
          />
        </div>
      </div>

      {/* Second Section: Description */}
      <section className="pt-section-sm md:pt-section pb-6 md:pb-8 bg-background">
        <div className="container px-4 sm:px-6 lg:px-8">
          <h2 className="font-serif text-heading mb-4 sm:mb-6 pb-3 border-b border-separator text-accent">
            Curated Readings to Share Knowledge
          </h2>
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 sm:gap-6 lg:gap-12">
            <p className="font-body text-sm sm:text-body-lg text-muted-foreground max-w-3xl leading-relaxed">
              Reading Recommendations is MIMS' curated collection of books, academic papers and technical references selected to support serious learning in finance and investment management. The library is designed to share knowledge across students, Society members and alumni, and to provide a common foundation built on the most influential writings in the field. Each entry includes a brief rationale and is attributed to the contributor, supporting a culture of disciplined study and open exchange.
            </p>
            <div className="shrink-0 w-full lg:w-auto">
              {canSubmit ? (
                <button
                  onClick={handleSubmitClick}
                  className="w-full lg:w-auto inline-block px-6 sm:px-10 py-3 sm:py-4 bg-background text-accent border border-accent font-serif text-base sm:text-lg shadow-none hover:bg-accent hover:text-background hover:shadow-[0_4px_10px_rgba(0,0,0,0.15)] transition-all duration-200 text-center"
                >
                  Submit a Recommendation
                </button>
              ) : (
                <div className="text-center lg:text-left">
                  <span className="w-full lg:w-auto inline-block px-6 sm:px-10 py-3 sm:py-4 bg-muted text-muted-foreground border border-separator font-serif text-base sm:text-lg cursor-not-allowed text-center">
                    Submit a Recommendation
                  </span>
                  <p className="font-body text-xs sm:text-small text-muted-foreground mt-2 max-w-xs mx-auto lg:mx-0">
                    Submissions are available only to selected contributors in the society.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Third Section: Readings List */}
      <section className="pt-6 md:pt-8 pb-10 md:pb-16 bg-background">
        <div className="container px-4 sm:px-6 lg:px-8">
          <h2 className="font-serif text-heading mb-4 sm:mb-6 pb-3 border-b border-separator text-accent">
            Our Library
          </h2>

          {/* Search and reading type filter, on one row. */}
          <div className="flex flex-row items-center gap-3 sm:gap-4 mb-6 sm:mb-8">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-accent/60" />
              <input
                type="text"
                placeholder="Search readings..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2.5 sm:py-2 pl-9 rounded-none font-body border border-accent/40 bg-transparent text-accent placeholder:text-accent/50 focus:border-accent focus:outline-none transition-all duration-200 text-sm sm:text-base"
              />
            </div>
            <div className="relative w-[46%] max-w-[176px] sm:max-w-none sm:w-56 shrink-0">
              <select
                value={activeCategory}
                onChange={(e) => setActiveCategory(e.target.value as ReadingType | 'all')}
                aria-label="Filter by reading type"
                className="w-full appearance-none px-4 py-2.5 sm:py-2 pr-9 rounded-none font-body border border-accent/40 bg-transparent text-accent focus:border-accent focus:outline-none transition-all duration-200 text-sm sm:text-base"
              >
                <option value="all">All types</option>
                {(Object.keys(readingTypeLabels) as ReadingType[]).map((type) => (
                  <option key={type} value={type}>{readingTypeLabels[type]}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-accent/60 pointer-events-none" />
            </div>
          </div>

          <Suspense fallback={<div className="min-h-[480px]" aria-hidden />}>
            <Bookcase readings={readings} activeCategory={activeCategory} searchQuery={searchQuery} />
          </Suspense>
        </div>
      </section>

      {/* Disclaimer Section.
          The library and its disclaimer are one subject, so they are
          joined at the site's HALF rhythm: 40 on a phone, 64 from md up,
          which is 64 above from the list and 64 below from this band.
          It used to be 128 above and 32 below, a 160px join that appeared
          nowhere else on the site and made a two-line legal note read as
          a section in its own right. */}
      <section className="py-10 md:py-16 bg-muted">
        <div className="container px-4 sm:px-6 lg:px-8">
          <h3 className="font-serif text-base sm:text-xl mb-3 sm:mb-4 text-foreground text-center">
            Recommended Readings Disclaimer
          </h3>
          <p className="font-body text-xs sm:text-sm text-foreground text-center max-w-4xl mx-auto leading-relaxed">
            MIMS is not affiliated with, endorsed by, or associated with any authors, publishers, or editorial organisations referenced on this page. Recommendations are shared solely for educational purposes, reflecting the Society's commitment to knowledge-sharing across current members and alumni.
          </p>
        </div>
      </section>

      {/* <Page> in numbers: the last section before the footer (Step 92). */}
      <NumbersSection pageKey="readings" />
    </>
  );
};

export default Readings;
