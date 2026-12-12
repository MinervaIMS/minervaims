import { Link } from "react-router-dom";
import { Seo } from '@/components/shared/Seo';
import { PageIntroduction, PageLoader } from "@/components/shared";
import { OrgChart } from "@/components/shared/OrgChart";
import { HistoryTimeline } from "@/components/shared/HistoryTimeline";
import { LibraryPreview } from "@/components/shared/LibraryPreview";
import { useImagePreload } from "@/hooks/useImagePreload";
import { HERO_OVERLAY_URL } from "@/lib/hero-overlay";
import aboutBgAsset from "@/assets/mims-about-us.webp.asset.json";
import { heroImage } from "@/lib/asset-image";
import { NumbersSection } from '@/components/numbers/NumbersSection';
import { useKeyNumbers } from '@/hooks/useKeyNumbers';
import { ABOUT } from '@/lib/pages-content/about';
import { SOCIETY_SHORT_IT, SOCIETY_WHAT, networkFigures, networkSentenceIt } from '@/lib/society-description';

// The page's words are in src/lib/pages-content/about.ts (Step 133): the page and
// the copy of it the build writes for readers without JavaScript read the
// same constants, so the two cannot say different things.
const WHAT_WE_DO = ABOUT.whatWeDo.blocks;

const About = () => {
  const aboutBg = heroImage(aboutBgAsset.url);
    // The dark wash over the hero is a SECOND downloaded image, not a gradient
  // (see lib/hero-overlay.ts). Preloading it with the photograph is what stops
  // the page opening on the bright, unshaded picture and darkening a moment
  // later. Both `.hero-overlay` and `.page-intro-overlay` use this same asset.
  const imagesLoaded = useImagePreload([aboutBg, HERO_OVERLAY_URL]);
  // The alumni network's figures, for the Italian summary: the registry's,
  // as everywhere (the number rule).
  const network = networkFigures(useKeyNumbers());

  if (!imagesLoaded) {
    return <PageLoader />;
  }

  return (
    <>
      <Seo page="/about" />
      {/* SECTION 0 - Hero with title and photo background */}
      <div data-page-hero className="relative">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${aboutBg})` }} />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10">
          <PageIntroduction
            title={ABOUT.title}
            transparentBackground
          />
        </div>
      </div>

      {/* SECTION 1 - What We Do
          The bottom half of the rhythm is halved because the section below
          is the pinned timeline, a full viewport that opens with a band of
          its own. Counting both in full is what left a gap here that no
          other boundary on the page has. */}
      <section className="bg-background text-foreground pt-section-sm md:pt-section pb-10 md:pb-16">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-left text-accent">{ABOUT.whatWeDo.heading}</h2>
          {/* A LEAD, THEN THREE LABELLED BLOCKS. Four paragraphs of equal
              weight gave the reader nothing to navigate by; a label in the
              margin tells them what each block is before they read it, and
              lets them read only the one they came for. */}
          <div className="text-left">
            {/* The lead reads at the section heading's size, on a measure
                two fifths narrower than the section, centred in it. A
                sentence set across the full width of this page is a line
                of about a hundred and forty characters; at this measure it
                is closer to seventy, which is where a reader stops losing
                their place between lines. */}
            <p className="mx-auto max-w-[50.4rem] text-center font-serif text-heading leading-snug text-muted-foreground whitespace-pre-line">
              {ABOUT.whatWeDo.lead}
            </p>
            {/* What the Society does, in the one description every page
                shares (src/lib/society-description.ts, Step 133): the lead
                says who and since when, this sentence says what. */}
            <p className="mx-auto mt-6 max-w-[50.4rem] text-center font-body text-body-lg leading-relaxed text-muted-foreground" data-society-what>
              {SOCIETY_WHAT}
            </p>

            {/* The three blocks stay at their previous measure, now centred
                in the section. The container carries a top rule as well as
                the dividing ones, so the lead is separated from LEARN by
                exactly the line that separates LEARN from MEET. */}
            <div className="mx-auto max-w-4xl mt-8 md:mt-10 border-t border-separator divide-y divide-separator">
              {WHAT_WE_DO.map((block) => (
                <div
                  key={block.label}
                  className="grid gap-y-2 py-8 md:py-10 md:grid-cols-[8rem_1fr] md:gap-x-10"
                >
                  <h3 className="font-serif text-heading italic tracking-wide text-accent md:pt-1">
                    {block.label}
                  </h3>
                  <p className="font-body text-body-lg leading-relaxed text-muted-foreground">
                    {block.body}
                  </p>
                </div>
              ))}
            </div>

            {/* The same description in Italian (Step 133): for readers and for
                questions asked in Italian, marked as Italian for a screen
                reader. One source, as the English above. */}
            <div className="mx-auto max-w-4xl border-t border-separator pt-8 md:pt-10" lang="it" data-society-italian>
              <h3 className="font-body text-xs uppercase tracking-wider text-muted-foreground">{ABOUT.italian.heading}</h3>
              <p className="mt-3 font-body text-body leading-relaxed text-muted-foreground">
                {SOCIETY_SHORT_IT} {networkSentenceIt(network)}
              </p>
            </div>
          </div>

        </div>
      </section>

      {/* SECTION 1b - Our History */}
      <HistoryTimeline />

      {/* SECTION 1c - The track record (Step 93): the history above, as
          counts by year, on its own page. */}
      <section className="bg-background pt-10 md:pt-16">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            {ABOUT.track.heading}
          </h2>
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            <p className="font-body text-body-lg text-muted-foreground max-w-3xl">
              {ABOUT.track.body}
            </p>
            <Link to={ABOUT.track.link.href} className="cta-link whitespace-nowrap shrink-0">
              {ABOUT.track.link.label}
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 2 - Readings Curated By Our Members
          Half rhythm on top for the same reason as above. */}
      <section className="bg-background pt-10 md:pt-16 pb-section-sm md:pb-section">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            {ABOUT.readings.heading}
          </h2>
          {/* DESCRIPTION AND CTA FIRST, THEN THE LIBRARY. The sentence and
              the way in are read before the visual bookcase is shown. */}
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 mb-10 md:mb-14">
            <p className="font-body text-body-lg text-muted-foreground max-w-3xl">
              {ABOUT.readings.body}
            </p>
            <Link
              to={ABOUT.readings.link.href}
              className="cta-link whitespace-nowrap shrink-0"
            >
              {ABOUT.readings.link.label}
            </Link>
          </div>
          <div>
            <LibraryPreview />
          </div>
        </div>
      </section>

      {/* SECTION 4 - Organisational Structure */}
      <section id="organisational-structure" className="bg-background py-section-sm md:py-section">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">{ABOUT.structure.heading}</h2>

          {/* How the Society is organised, in words (Step 133): what the
              chart below draws, readable by anybody and by any machine, and
              the two division names older descriptions still use. */}
          <div className="mb-10 max-w-4xl space-y-4 md:mb-14" data-about-structure>
            <p className="font-body text-body-lg text-muted-foreground">{ABOUT.structure.intro}</p>
            <p className="font-body text-body text-muted-foreground">{ABOUT.structure.former}</p>
          </div>

          {/* The chart carries its own call to action: the label follows the
              selected division, so it lands on that division's team. */}
          <OrgChart />
        </div>
      </section>

      {/* <Page> in numbers: the last section before the footer (Step 92). */}
      <NumbersSection pageKey="about" />
    </>
  );
};

export default About;
