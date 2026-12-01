// =====================================================================
// Structured data: the site, stated as facts rather than as prose.
// ---------------------------------------------------------------------
// This is the single highest-value thing on the page for both audiences
// the association now has to write for.
//
// A search engine uses it to understand what the association IS rather
// than guessing from the words on the page, which is what earns a rich
// result rather than a blue link.
//
// A language model answering "what is Minerva IMS at Bocconi and how do
// I apply" uses it because it is unambiguous: a paragraph has to be
// interpreted, whereas `foundingDate: 2017` and a list of five divisions
// with their own descriptions do not. Where the prose and the structured
// data would disagree the structured data wins, so everything here is
// built from the same strings the pages themselves render.
//
// Every builder returns a plain object. `Seo` serialises it; nothing here
// touches the DOM.
// =====================================================================

import {
  SITE_URL, SITE_NAME, SITE_SHORT_NAME, SITE_ALT_NAME, SOCIAL_PROFILES, CONTACT_EMAIL,
  absoluteUrl, DEFAULT_OG_IMAGE,
} from './site';
import { DIVISION_META, FUND_META } from './routes';
import { REPORT_TYPE_LABELS, reportDivisionLabel, reportFundLabel, SOCIETY, type ReportType } from '../report-meta';
import type { PublicReport } from '../reports-public';
import { VIRTUAL_PORTFOLIO_STATEMENT, type FundEntry } from '../fund-record';

/** A loose JSON-LD node. Deliberately not modelled: schema.org is large. */
export type JsonLd = Record<string, unknown>;

/** The stable identifier every other node points back at. */
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

/**
 * The association itself.
 *
 * `@id` matters more than it looks: it lets the event, breadcrumb and
 * collection nodes on other pages refer to THIS organisation rather than
 * each asserting a fresh, unrelated one, which is how a crawler ends up
 * believing a site describes several different bodies with the same name.
 */
export function organizationSchema(): JsonLd {
  return {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: SITE_NAME,
    alternateName: [SITE_SHORT_NAME, SITE_ALT_NAME],
    url: SITE_URL,
    logo: {
      '@type': 'ImageObject',
      url: absoluteUrl('/favicon.png'),
      width: 512,
      height: 512,
    },
    image: absoluteUrl(DEFAULT_OG_IMAGE),
    description:
      'A student association of Università Bocconi, founded in 2017, dedicated to investment research and portfolio management. It runs five research divisions and two student-managed funds, publishes research reports, and maintains an international alumni network.',
    foundingDate: '2017',
    email: CONTACT_EMAIL,
    sameAs: SOCIAL_PROFILES,
    parentOrganization: {
      '@type': 'CollegeOrUniversity',
      name: 'Università Bocconi',
      alternateName: 'Bocconi University',
      url: 'https://www.unibocconi.it',
    },
    location: {
      '@type': 'Place',
      name: 'Università Bocconi',
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Via Roberto Sarfatti 25',
        addressLocality: 'Milan',
        postalCode: '20136',
        addressCountry: 'IT',
      },
    },
    knowsAbout: [
      'Equity research',
      'Investment research',
      'Macroeconomic research',
      'Portfolio management',
      'Quantitative finance',
      'Asset management',
    ],
    // The divisions, as sub-organisations. This is what lets a model answer
    // "which divisions does Minerva have" without reading five pages.
    subOrganization: Object.entries(DIVISION_META).map(([key, meta]) => ({
      '@type': 'Organization',
      name: meta.title.replace(/ Division$/, ''),
      url: absoluteUrl(`/divisions/${key}`),
      description: meta.description,
    })),
  };
}

/** The website, as distinct from the association that publishes it. */
export function websiteSchema(): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    // The same two short forms as the Organization (Step 94).
    alternateName: [SITE_SHORT_NAME, SITE_ALT_NAME],
    inLanguage: 'en-GB',
    publisher: { '@id': ORGANIZATION_ID },
  };
}

/**
 * The trail from the homepage to this page.
 *
 * Search results show it in place of a raw URL, and it tells a crawler
 * where a page sits rather than leaving it to infer structure from the
 * address. `position` is 1-based; the current page is included and is its
 * own last item, which is what the specification asks for.
 */
export function breadcrumbSchema(trail: { name: string; path: string }[]): JsonLd {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

/**
 * A set of questions and their answers.
 *
 * Used on /join, where the association already publishes real admissions
 * questions. This is the single most directly useful node on the site for
 * somebody asking a language model about applying, because each answer is
 * attached to the exact question it answers rather than being a paragraph
 * that happens to contain it.
 *
 * Answers are plain text: schema.org allows limited HTML, and stripping it
 * is safer than passing through whatever an editor typed.
 */
export function faqSchema(entries: { question: string; answer: string }[]): JsonLd | null {
  const clean = entries
    .map((e) => ({ question: e.question?.trim(), answer: e.answer?.trim() }))
    .filter((e) => e.question && e.answer);
  if (clean.length === 0) return null;
  return {
    '@type': 'FAQPage',
    mainEntity: clean.map((e) => ({
      '@type': 'Question',
      name: e.question,
      acceptedAnswer: { '@type': 'Answer', text: e.answer },
    })),
  };
}

/** One event the association has held or will hold. */
export interface EventInput {
  id: string;
  title: string;
  date: string;
  place?: string | null;
  description?: string | null;
  online?: boolean | null;
  posterUrl?: string | null;
  guests?: string[] | null;
}

/**
 * The events on a page, as a list of events.
 *
 * `eventAttendanceMode` and `eventStatus` are required for a valid Event
 * node; omitting them is the usual reason an otherwise correct events page
 * earns nothing in search. A past event stays `EventScheduled`: it
 * happened, which is different from having been cancelled.
 */
export function eventListSchema(events: EventInput[], listName: string): JsonLd | null {
  if (events.length === 0) return null;
  return {
    '@type': 'ItemList',
    name: listName,
    numberOfItems: events.length,
    itemListElement: events.map((e, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Event',
        name: e.title,
        startDate: e.date,
        eventAttendanceMode: e.online
          ? 'https://schema.org/OnlineEventAttendanceMode'
          : 'https://schema.org/OfflineEventAttendanceMode',
        eventStatus: 'https://schema.org/EventScheduled',
        ...(e.description ? { description: e.description } : {}),
        ...(e.posterUrl ? { image: absoluteUrl(e.posterUrl) } : {}),
        location: e.online
          ? { '@type': 'VirtualLocation', url: absoluteUrl('/events') }
          : { '@type': 'Place', name: e.place || 'Università Bocconi', address: {
              '@type': 'PostalAddress', addressLocality: 'Milan', addressCountry: 'IT',
            } },
        organizer: { '@id': ORGANIZATION_ID },
        ...(e.guests && e.guests.length
          ? { performer: e.guests.map((g) => ({ '@type': 'Person', name: g.split(' - ')[0] })) }
          : {}),
      },
    })),
  };
}

/** One published research report. */
export interface ReportInput {
  id: string;
  title: string;
  date: string;
  description?: string | null;
  url?: string | null;
  division?: string | null;
}

/**
 * The research on a page, as a list of scholarly articles.
 *
 * `Report` is the closest schema.org type to what these documents are:
 * dated, authored analysis published by an organisation. Naming the
 * association as both author and publisher is accurate, since the reports
 * are collective work and are not individually bylined on the site.
 */
export function reportListSchema(reports: ReportInput[], listName: string): JsonLd | null {
  if (reports.length === 0) return null;
  return {
    '@type': 'ItemList',
    name: listName,
    numberOfItems: reports.length,
    itemListElement: reports.map((r, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Report',
        name: r.title,
        datePublished: r.date,
        ...(r.description ? { abstract: r.description } : {}),
        ...(r.url ? { url: r.url } : {}),
        inLanguage: 'en',
        author: { '@id': ORGANIZATION_ID },
        publisher: { '@id': ORGANIZATION_ID },
        isAccessibleForFree: true,
      },
    })),
  };
}

/**
 * ONE REPORT, ON ITS OWN PAGE (Step 93).
 *
 * A quantitative paper is a `ScholarlyArticle`; every other report is a
 * `Report`. Each author is a Person with the role printed on the cover,
 * and, when the website lists them, the address of their entry. The PDF
 * is the encoding, with its real size of pages kept out: schema.org has
 * no page count for an article, and an invented field is worse than none.
 */
export function reportSchema(r: PublicReport, url: string): JsonLd {
  const type = r.report_type === 'quant_paper' ? 'ScholarlyArticle' : 'Report';
  const authors = (r.authors || []).map((a) => {
    // Step 115: an author from another society belongs to it, not to us.
    const affiliation = a.external
      ? (a.affiliation ? { '@type': 'Organization', name: a.affiliation } : null)
      : { '@id': ORGANIZATION_ID };
    return {
      '@type': 'Person',
      name: a.name,
      ...(a.role ? { jobTitle: a.role } : {}),
      ...(a.link ? { url: absoluteUrl(a.link) } : {}),
      ...(affiliation ? { affiliation } : {}),
    };
  });
  const keywords = [...(r.tags || []), reportDivisionLabel(r.division), reportFundLabel(r.fund)].filter(Boolean);
  return {
    '@type': type,
    '@id': `${url}#report`,
    url,
    mainEntityOfPage: url,
    headline: r.title.length > 110 ? `${r.title.slice(0, 107).trimEnd()}...` : r.title,
    name: r.title,
    datePublished: r.date,
    ...(r.updated_at ? { dateModified: r.updated_at.slice(0, 10) } : {}),
    ...(r.description ? { abstract: r.description, description: r.description } : {}),
    genre: REPORT_TYPE_LABELS[r.report_type as ReportType] ?? 'Report',
    ...(keywords.length ? { keywords: keywords.join(', ') } : {}),
    inLanguage: 'en',
    image: absoluteUrl(DEFAULT_OG_IMAGE),
    author: authors.length ? authors : { '@id': ORGANIZATION_ID },
    ...(r.collaboration ? { contributor: { '@type': 'Organization', name: r.collaboration } } : {}),
    publisher: { '@id': ORGANIZATION_ID },
    sourceOrganization: {
      '@type': 'Organization',
      name: reportDivisionLabel(r.division),
      url: absoluteUrl(`/divisions/${r.division}`),
      parentOrganization: { '@id': ORGANIZATION_ID },
    },
    isAccessibleForFree: true,
    isPartOf: { '@type': 'CollectionPage', name: `Research archive of the ${SOCIETY}`, url: absoluteUrl('/archive') },
    encoding: { '@type': 'MediaObject', encodingFormat: 'application/pdf', contentUrl: r.file_url },
  };
}

/**
 * A fund's monthly returns, as a Dataset with its two downloads (Step 93):
 * the CSV of the typed returns and the JSON of every derived figure.
 */
export function fundDatasetSchema(fund: string, entry: FundEntry, label: string): JsonLd | null {
  const r = entry.record;
  if (!r || r.months_count < 1) return null;
  return {
    '@type': 'Dataset',
    '@id': `${absoluteUrl(`/funds/${fund}`)}#dataset`,
    name: `${label}: monthly returns`,
    description: `Monthly returns of the ${label} of the ${SOCIETY}, with the statistics derived from them (cumulative and annualised return, volatility, Sharpe ratio on the €STR, maximum drawdown, best and worst month). ${VIRTUAL_PORTFOLIO_STATEMENT}`,
    url: absoluteUrl(`/funds/${fund}`),
    creator: { '@id': ORGANIZATION_ID },
    publisher: { '@id': ORGANIZATION_ID },
    isAccessibleForFree: true,
    inLanguage: 'en',
    ...(r.first_month && r.last_month ? { temporalCoverage: `${r.first_month}/${r.last_month}` } : {}),
    variableMeasured: ['Monthly return (%)', 'Year-to-date return (%)', 'Inception-to-date return (%)', 'Annualised volatility (%)', 'Sharpe ratio'],
    measurementTechnique: 'Simulated net asset value of a virtual (paper) portfolio, net, in EUR',
    ...(entry.profile?.updated_at ? { dateModified: entry.profile.updated_at.slice(0, 10) } : {}),
    distribution: [
      { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: absoluteUrl(`/data/funds-${fund}.csv`) },
      { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: absoluteUrl('/data/funds.json') },
    ],
  };
}

/** The two student-managed funds, for the About and fund pages. */
export function fundSchema(key: string): JsonLd | null {
  const meta = FUND_META[key];
  if (!meta) return null;
  return {
    '@type': 'InvestmentOrDeposit',
    name: meta.title,
    description: meta.description,
    url: absoluteUrl(`/funds/${key}`),
    provider: { '@id': ORGANIZATION_ID },
  };
}

/**
 * Wrap one or more nodes in a single `@graph`.
 *
 * One script tag holding a graph is easier for a consumer to resolve than
 * five sibling tags each asserting its own island, and it is the only way
 * the `@id` references above actually join up.
 */
export function graph(nodes: (JsonLd | null | undefined)[]): string {
  const kept = nodes.filter(Boolean) as JsonLd[];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': kept });
}
