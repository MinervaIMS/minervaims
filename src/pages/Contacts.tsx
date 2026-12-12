import { Seo } from '@/components/shared/Seo';
import { Link } from "react-router-dom";
import { PageIntroduction, PageLoader } from "@/components/shared";
import { useImagePreload } from "@/hooks/useImagePreload";
import { HERO_OVERLAY_URL } from "@/lib/hero-overlay";
import contactsBgAsset from "@/assets/MIMS_Contacts.webp.asset.json";
import { heroImage } from "@/lib/asset-image";
import { NumbersSection } from "@/components/numbers/NumbersSection";
import { CONTACTS } from '@/lib/pages-content/contacts';

// =====================================================================
// CONTACTS. The address, then the two ways in (Company relations and
// Partnerships), each with its paragraph and its link, as two sections of
// equal weight. Since Step 114 the six key figures that stood under them
// close the page in "Working with Minerva in numbers", the section every
// content page ends with (NumbersSection, page key 'contacts'), and the
// final figures are in the page text from the first frame (the number
// rule, AGENTS.md).
// =====================================================================

const Contacts = () => {
  const contactsBg = heroImage(contactsBgAsset.url);
    // The dark wash over the hero is a SECOND downloaded image, not a gradient
  // (see lib/hero-overlay.ts). Preloading it with the photograph is what stops
  // the page opening on the bright, unshaded picture and darkening a moment
  // later. Both `.hero-overlay` and `.page-intro-overlay` use this same asset.
  const imagesLoaded = useImagePreload([contactsBg, HERO_OVERLAY_URL]);

  if (!imagesLoaded) {
    return <PageLoader />;
  }

  return (
    <>
      <Seo page="/contacts" />

      <div data-page-hero className="relative">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${contactsBg})` }}
        />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10">
          <PageIntroduction title={CONTACTS.title} transparentBackground />
        </div>
      </div>

      <section className="py-section-sm md:py-section bg-background">
        <div className="container">
          <div>
            <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
              {CONTACTS.touch.heading}
            </h2>
            <p className="font-body text-body-lg text-muted-foreground max-w-3xl">
              {CONTACTS.touch.body}
            </p>

            <div className="mt-14 pb-8 sm:pb-0 sm:pr-7 flex justify-center">
              <a
                href="mailto:as.minerva@unibocconi.it"
                className="group inline-flex items-center gap-3 font-serif text-3xl md:text-4xl text-accent break-words"
              >
                <span className="underline-offset-4 group-hover:underline">
                  as.minerva@unibocconi.it
                </span>
              </a>
            </div>
          </div>

          {/* Company relations and Partnerships, as two sections of equal
              weight (Step 105): the same heading, rule, paragraph and link
              each. Their figures close the page (Step 114). `mt-section-sm
              md:mt-section`: two blocks, each with its own heading and rule,
              are two subjects, and the site joins two subjects at 80 on a
              phone and 128 from md up. */}
          <div className="mt-section-sm md:mt-section">
            <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
              {CONTACTS.company.heading}
            </h2>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
              <p className="font-body text-body-lg text-muted-foreground max-w-3xl">
                {CONTACTS.company.body}
              </p>
              <Link to="/company-relations" className="cta-link whitespace-nowrap shrink-0">
                {CONTACTS.company.link.label}
              </Link>
            </div>
          </div>

          <div className="mt-section-sm md:mt-section">
            <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
              {CONTACTS.partnerships.heading}
            </h2>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
              <p className="font-body text-body-lg text-muted-foreground max-w-3xl">
                {CONTACTS.partnerships.body}
              </p>
              <Link to="/partnerships" className="cta-link whitespace-nowrap shrink-0">
                {CONTACTS.partnerships.link.label}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* WORKING WITH MINERVA IN NUMBERS (Step 114): the figures of both
          ways in, at the end of the page as on every content page. */}
      <NumbersSection pageKey="contacts" />
    </>
  );
};

export default Contacts;
