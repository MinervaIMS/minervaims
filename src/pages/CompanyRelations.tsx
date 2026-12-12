import { Fragment } from "react";
import { Seo } from '@/components/shared/Seo';
import { Link } from 'react-router-dom';
import { PageIntroduction, PageLoader } from "@/components/shared";
import { useImagePreload } from "@/hooks/useImagePreload";
import { HERO_OVERLAY_URL } from "@/lib/hero-overlay";
import milanBgAsset from "@/assets/MIMS_Milan_Background-v2.webp.asset.json";
import { heroImage } from "@/lib/asset-image";
import { NumbersSection } from '@/components/numbers/NumbersSection';
import { COLLABORATION_FORMATS, COMPANY_RELATIONS, ENGAGEMENT_FRAMEWORK } from '@/lib/pages-content/company-relations';

// The page's words, its four formats and the framework are in
// src/lib/pages-content/company-relations.ts (Step 133): the copy of the page the build writes
// for readers without JavaScript reads the same constants.
const FORMATS = COLLABORATION_FORMATS;
const FRAMEWORK = ENGAGEMENT_FRAMEWORK;
const SPEC_LABELS = COMPANY_RELATIONS.specLabels;

const stripLeadingNumber = (title: string) => title.replace(/^\s*\d+[.)]\s*/, '');

// =====================================================================
// COMPANY RELATIONS (/company-relations). Until Step 105 this was the
// "Partnerships" page, at /partnerships. The Statute (the CASA rules)
// keeps partnerships for other student associations and networks, on a
// prior request to the CASA Committee, and rules them out with companies
// and institutions; relations with companies take the formats below. The
// agreements with other student associations now have
// their own page, /partnerships. This page's internal key stays
// "partnerships" (its switch in Website > Pages and its "in numbers"
// figures), so nothing stored had to change.
// =====================================================================
const CompanyRelations = () => {
  const milanBg = heroImage(milanBgAsset.url);
    // The dark wash over the hero is a SECOND downloaded image, not a gradient
  // (see lib/hero-overlay.ts). Preloading it with the photograph is what stops
  // the page opening on the bright, unshaded picture and darkening a moment
  // later. Both `.hero-overlay` and `.page-intro-overlay` use this same asset.
  const imagesLoaded = useImagePreload([milanBg, HERO_OVERLAY_URL]);

  if (!imagesLoaded) {
    return <PageLoader />;
  }

  return (
    <>
      <Seo page="/company-relations" />

      <div data-page-hero className="relative">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${milanBg})` }}
        />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10">
          <PageIntroduction title={COMPANY_RELATIONS.title} transparentBackground />
        </div>
      </div>

      {/* SECTION 1: Lead + intro */}
      <section className="py-section-sm md:py-section bg-background">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            {COMPANY_RELATIONS.intro.heading}
          </h2>
          <p className="font-body text-body-lg text-muted-foreground max-w-3xl">
            {COMPANY_RELATIONS.intro.first}&nbsp;
            <br />
            {COMPANY_RELATIONS.intro.second}
          </p>
          <p className="font-body text-body text-muted-foreground max-w-3xl mt-4">
            {COMPANY_RELATIONS.intro.partnerships.before}{' '}
            <Link to="/partnerships" className="text-accent underline underline-offset-4 hover:opacity-80">Partnerships</Link>.
          </p>
        </div>
      </section>

      {/* SECTION 2: Establish a partnership (navy block) */}
      <section className="pb-section-sm md:pb-section bg-background">
        <div className="container">
          <div className="bg-accent p-8 md:p-12">
            <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-8 md:gap-10 items-center">
              <div>
                <h2 className="font-serif text-heading text-background">
                  {COMPANY_RELATIONS.begin.heading}
                </h2>
                <p className="font-body text-body-lg text-background/85 mt-4 max-w-xl leading-relaxed">
                  {COMPANY_RELATIONS.begin.body}&nbsp;
                </p>
              </div>
              <div className="md:justify-self-end md:text-right">
                <div className="font-body uppercase tracking-[.1em] text-xs text-background/70">
                  {COMPANY_RELATIONS.begin.writeTo}
                </div>
                <a
                  href="mailto:as.minerva@unibocconi.it"
                  className="block font-serif text-2xl md:text-3xl text-background mt-2.5 underline-offset-4 hover:underline break-words"
                >
                  as.minerva@unibocconi.it
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Formats */}
      <section className="pb-section-sm md:pb-section bg-background">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            {COMPANY_RELATIONS.formats.heading}
          </h2>

          <p className="font-body text-body-lg text-muted-foreground mb-8 max-w-3xl">
            {COMPANY_RELATIONS.formats.body}
          </p>

          {/* ═══════════════════════════════════════════════════════════════
              FOUR FORMATS, EACH READ IN THE ORDER SOMEBODY ASKS ABOUT IT.
              ---------------------------------------------------------------
              The cards used to be a title over a four-row description list:
              Duration, Audience, Format and Description, each label the same
              size and the same colour as the last, and the paragraph that
              explains what the thing actually IS sitting fourth, in the same
              treatment as "45 - 90 minutes". A reader deciding between four
              formats had to read sixteen equally weighted lines to find the
              four sentences that distinguish them.

              The order is now the order of the question. The number and the
              name identify it; the paragraph explains it, in the body size
              the site uses for reading; and the three practical facts sit
              beneath a hairline as a specification strip, three to a row,
              small and uppercase, which is how the rest of the site sets
              metadata. Nothing was removed and no wording changed.

              The numeral is drawn from the position in the list rather than
              typed into the title, so the four can be reordered without
              renumbering them by hand.
              ═══════════════════════════════════════════════════════════════ */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {FORMATS.map((f, i) => (
              <article
                key={f.title}
                /* The accent rule along the top is the treatment the site
                   already gives a card that is one of a set: it separates
                   the four without four boxes of visible border, and it is
                   what turns the hover into a considered change of state
                   rather than a grey square going slightly less grey. */
                className="flex flex-col bg-muted border-t-2 border-accent p-6 md:p-7 transition-colors hover:bg-[#ece9f4]"
              >
                <div className="flex items-baseline gap-3">
                  <span aria-hidden className="font-serif text-display leading-none text-accent/30 tabular-nums">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3 className="font-serif text-subheading text-accent">
                    {stripLeadingNumber(f.title)}
                  </h3>
                </div>

                {/* `flex-1` so the specification strips of two cards side by
                    side sit on the same line however long the paragraphs are. */}
                <p className="font-body text-body leading-relaxed text-muted-foreground mt-4 flex-1">
                  {f.description.trim()}
                </p>

                <dl className="mt-6 pt-4 border-t border-separator grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-4">
                  {SPEC_LABELS.map(({ key, label }) => (
                    <div key={label}>
                      <dt className="font-body text-xs uppercase tracking-[.08em] text-muted-foreground">
                        {label}
                      </dt>
                      <dd className="font-body text-small leading-snug text-foreground mt-1">
                        {f[key].trim()}
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4: Engagement framework */}
      <section className="py-section-sm md:py-section bg-muted">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            {COMPANY_RELATIONS.framework.heading}
          </h2>
          <p className="font-body text-body-lg text-muted-foreground mt-2">
            {COMPANY_RELATIONS.framework.body}
          </p>

          <div className="mt-6 border-b border-separator">
            {FRAMEWORK.map((row) => (
              <div
                key={row.topic}
                className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-3 md:gap-8 py-5 border-t border-separator"
              >
                <div className="font-serif text-lg md:text-xl text-accent">
                  {row.topic}
                </div>
                <div className="font-body text-body leading-relaxed text-muted-foreground">
                  {row.terms}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* <Page> in numbers: the last section before the footer (Step 92). */}
      <NumbersSection pageKey="partnerships" />
    </>
  );
};

export default CompanyRelations;
