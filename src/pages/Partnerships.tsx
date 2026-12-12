import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { Seo } from '@/components/shared/Seo';
import { PageIntroduction, PageLoader } from '@/components/shared';
import { useImagePreload } from '@/hooks/useImagePreload';
import { HERO_OVERLAY_URL } from '@/lib/hero-overlay';
import londonBgAsset from '@/assets/MIMS_London_Background.webp.asset.json';
import { heroImage } from '@/lib/asset-image';
import { listPublishedPartners, partnerEventPath, type PublicPartner } from '@/lib/partnerships-api';

// =====================================================================
// PARTNERSHIPS (/partnerships), Step 105; two kinds since Step 114.
// ---------------------------------------------------------------------
// The partners the Board lists in Website > Partnerships, in two groups
// set clearly apart:
//
//   Partner companies       companies whose services support the
//                           members' studies and careers (any discount
//                           they give members is never on this page:
//                           members read it in their workspace)
//   Student associations    the associations the Society collaborates
//                           with, each with the reports written and the
//                           events organised together
//
// Each partner has its logo, name, what the agreement covers and a link.
// The page starts empty and says so. Relations with companies through
// events (visits, speakers, webinars) are on Company relations.
// =====================================================================

const longDate = (d: string | null) => {
  if (!d) return '';
  const t = new Date(`${d.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

// Step 116: THE LOGO LEADS THE CARD, LARGE, ON WHITE, as a partner's own
// mark is meant to be seen (many are drawn for a white ground); a partner
// without a logo shows its name there instead. THE DESCRIPTION, and an
// association's joint reports and events, are folded under "Read more"
// (a native disclosure: the words stay in the page for search engines and
// screen readers, and open with one press), so the cards read as a wall
// of partners rather than a wall of text.
function PartnerLogo({ p }: { p: PublicPartner }) {
  return (
    <div className="flex h-32 items-center justify-center border-b border-separator bg-white px-6 md:h-36" data-partner-logo>
      {p.logo_url
        ? <img src={p.logo_url} alt={`${p.name} logo`} className="max-h-20 max-w-[85%] object-contain md:max-h-24" loading="lazy" decoding="async" />
        : <span className="text-center font-serif text-subheading text-accent" aria-hidden="true">{p.name}</span>}
    </div>
  );
}

function WebsiteLink({ p }: { p: PublicPartner }) {
  if (!p.url) return null;
  return (
    <a href={p.url} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex items-center gap-1.5 self-start pt-5 font-body text-small text-primary underline underline-offset-4 hover:text-accent">
      Visit their website<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** What a card folds: the description, and for an association what was done together. */
function ReadMore({ p, children }: { p: PublicPartner; children?: ReactNode }) {
  return (
    <details className="group mt-3" data-partner-more>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-body text-small text-primary underline-offset-4 hover:text-accent hover:underline md:min-h-0 [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">Read more</span>
        <span className="hidden group-open:inline">Read less</span>
        <span className="sr-only"> about {p.name}</span>
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="pt-2">
        {p.summary && <p className="font-body text-body text-muted-foreground">{p.summary}</p>}
        {children}
      </div>
    </details>
  );
}

/** A partner company: what its service offers our members. */
function CompanyCard({ p }: { p: PublicPartner }) {
  return (
    <li className="flex">
      <div className="flex w-full flex-col border border-separator bg-muted" data-partner-category="company">
        <PartnerLogo p={p} />
        <div className="flex flex-1 flex-col p-6 md:p-7">
          <h3 className="font-serif text-subheading text-foreground">{p.name}</h3>
          {p.summary && <ReadMore p={p} />}
          <WebsiteLink p={p} />
        </div>
      </div>
    </li>
  );
}

/** A student association: the collaboration, and what came of it. */
function AssociationCard({ p }: { p: PublicPartner }) {
  const together = p.reports.length + p.events.length;
  return (
    <li className="flex">
      <div className="flex w-full flex-col border border-separator bg-muted" data-partner-category="association">
        <PartnerLogo p={p} />
        <div className="flex flex-1 flex-col p-6 md:p-7">
          <h3 className="font-serif text-subheading text-foreground">{p.name}</h3>
          {together > 0 && (
            <p className="mt-1 font-body text-small text-muted-foreground">
              {[p.reports.length ? `${p.reports.length} ${p.reports.length === 1 ? 'report' : 'reports'} written together` : '',
                p.events.length ? `${p.events.length} ${p.events.length === 1 ? 'event' : 'events'} organised together` : ''].filter(Boolean).join(', ')}
            </p>
          )}
          {(p.summary || together > 0) && (
            <ReadMore p={p}>
              {p.reports.length > 0 && (
                <div className="mt-4 border-t border-separator pt-4" data-partner-reports>
                  <p className="font-body text-xs uppercase tracking-wider text-muted-foreground">Written together</p>
                  <ul className="mt-2 space-y-2">
                    {p.reports.map((r) => (
                      <li key={r.slug}>
                        <Link to={`/archive/${r.slug}`} className="font-serif text-body text-foreground underline-offset-4 hover:text-accent hover:underline">{r.title}</Link>
                        {r.date && <span className="block font-body text-xs text-muted-foreground">{longDate(r.date)}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.events.length > 0 && (
                <div className="mt-4 border-t border-separator pt-4" data-partner-events>
                  <p className="font-body text-xs uppercase tracking-wider text-muted-foreground">Organised together</p>
                  <ul className="mt-2 space-y-2">
                    {p.events.map((e) => (
                      <li key={`${e.title}-${e.date}`}>
                        <Link to={partnerEventPath(e.title)} className="font-serif text-body text-foreground underline-offset-4 hover:text-accent hover:underline">{e.title}</Link>
                        {e.date && <span className="block font-body text-xs text-muted-foreground">{longDate(e.date)}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </ReadMore>
          )}
          <WebsiteLink p={p} />
        </div>
      </div>
    </li>
  );
}

const Partnerships = () => {
  const londonBg = heroImage(londonBgAsset.url);
  const imagesLoaded = useImagePreload([londonBg, HERO_OVERLAY_URL]);
  const [partners, setPartners] = useState<PublicPartner[] | null>(null);
  useEffect(() => { listPublishedPartners().then(setPartners); }, []);

  if (!imagesLoaded || partners === null) return <PageLoader />;
  const companies = partners.filter((p) => p.category === 'company');
  const associations = partners.filter((p) => p.category === 'association');

  return (
    <>
      <Seo page="/partnerships" />

      <div data-page-hero className="relative">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${londonBg})` }} />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10">
          <PageIntroduction title="Partnerships" transparentBackground />
        </div>
      </div>

      <section className="py-section-sm md:py-section bg-background">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">Working together</h2>
          <p className="font-body text-body-lg text-muted-foreground max-w-3xl">
            Minerva Investment Management Society works with two kinds of partner. Partner companies offer services that support our members&apos; studies and careers. Student associations collaborate with us on research we write together and events we organise together. Every partnership follows the rules Bocconi University sets for its recognised student associations.
          </p>
          <p className="font-body text-body text-muted-foreground max-w-3xl mt-4">
            Companies and professionals who meet our members through visits, talks and webinars are on{' '}
            <Link to="/company-relations" className="text-accent underline underline-offset-4 hover:opacity-80">Company relations</Link>.
          </p>
        </div>
      </section>

      {companies.length === 0 && associations.length === 0 ? (
        <section className="pb-section-sm md:pb-section bg-background">
          <div className="container">
            <div className="bg-muted p-8 md:p-10 max-w-3xl">
              <p className="font-body text-body-lg text-foreground">Our current agreements will be listed here.</p>
              <p className="font-body text-body text-muted-foreground mt-2">
                To propose a partnership or a collaboration, write to us from{' '}
                <Link to="/contacts" className="text-accent underline underline-offset-4 hover:opacity-80">Contacts</Link>.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="pb-section-sm md:pb-section bg-background" aria-labelledby="partner-companies" data-partner-group="company">
            <div className="container">
              <h2 id="partner-companies" className="font-serif text-heading mb-3 pb-3 border-b border-separator text-accent">Partner companies</h2>
              <p className="font-body text-body text-muted-foreground max-w-3xl mb-8">Companies whose services support our members, from preparing applications to training for assessments.</p>
              {companies.length > 0 ? (
                <ul className="grid grid-cols-1 gap-[.7rem] sm:grid-cols-2 md:gap-4 lg:grid-cols-3">
                  {companies.map((p) => <CompanyCard key={p.id} p={p} />)}
                </ul>
              ) : (
                <p className="font-body text-body text-muted-foreground bg-muted p-6 max-w-3xl">Our partner companies will be listed here.</p>
              )}
            </div>
          </section>

          <section className="pb-section-sm md:pb-section bg-background" aria-labelledby="partner-associations" data-partner-group="association">
            <div className="container">
              <h2 id="partner-associations" className="font-serif text-heading mb-3 pb-3 border-b border-separator text-accent">Student associations</h2>
              <p className="font-body text-body text-muted-foreground max-w-3xl mb-8">Associations we collaborate with: the research we have written together and the events we have organised together.</p>
              {associations.length > 0 ? (
                <ul className="grid grid-cols-1 gap-[.7rem] sm:grid-cols-2 md:gap-4 lg:grid-cols-3">
                  {associations.map((p) => <AssociationCard key={p.id} p={p} />)}
                </ul>
              ) : (
                <p className="font-body text-body text-muted-foreground bg-muted p-6 max-w-3xl">Our collaborations with other student associations will be listed here.</p>
              )}
            </div>
          </section>
        </>
      )}

      <section className="pb-section-sm md:pb-section bg-background">
        <div className="container">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 border-t border-separator pt-8">
            <p className="font-body text-body-lg text-muted-foreground max-w-3xl">
              A company with a service for students, or a student association interested in working with Minerva? We would be glad to hear from you.
            </p>
            <Link to="/contacts" className="cta-link whitespace-nowrap shrink-0">Get in touch</Link>
          </div>
        </div>
      </section>
    </>
  );
};

export default Partnerships;
