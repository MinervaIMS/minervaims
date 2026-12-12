// =====================================================================
// WHAT THE SOCIETY IS, SAID ONCE (Step 133).
// ---------------------------------------------------------------------
// Until this file the Society described itself in seven places, written
// at seven different times: the homepage's description, its sharing card,
// the structured data, llms.txt, the summary for readers without
// JavaScript, the homepage and the About page. They had drifted: most
// said "investment research and portfolio management" and one said
// "buy side ... rather than", while the statute's own purpose is asset
// management, sales and trading and financial research, and Investment
// Research publishes trade ideas. A reader, a search engine or an
// assistant that met only the narrow wording concluded the Society does
// nothing in markets or trading.
//
// Every one of those places now reads the words below. To change how the
// Society describes itself, change them here and nowhere else
// (scripts/step133.test.mjs fails if a second wording appears).
//
// THE RULES THE WORDS FOLLOW. Only what the statute, the pages and the
// records say; no superlative and no comparison with anybody; every
// figure from the key numbers registry, with its date; Università Bocconi
// named as where the Society's students study, never as a body that
// endorses it. Plain data and relative imports only: the build reads it.
// =====================================================================

import { formatAsOf, formatKeyNumber, latestAsOf, type KeyNumber, type KeyNumbersSnapshot } from './key-numbers';

export const SOCIETY_NAME = 'Minerva Investment Management Society';
export const SOCIETY_SHORT_NAMES = ['MIMS', 'Minerva IMS'] as const;
export const SOCIETY_FOUNDED = 2017;
export const SOCIETY_UNIVERSITY = 'Università Bocconi';
export const SOCIETY_CITY = 'Milan';

/** The three fields of the statute's purpose (Art. 2), in its order. */
export const SOCIETY_FIELDS = ['asset management', 'sales and trading', 'financial research'] as const;
export const SOCIETY_FIELDS_TEXT = 'asset management, sales and trading and financial research';

/** The five core divisions (statute, Art. 15), in the order the site lists them. */
export const SOCIETY_DIVISIONS: { key: string; name: string; does: string }[] = [
  { key: 'equity', name: 'Equity Research', does: 'single-name coverage across sectors, with financial modelling, discounted cash flow and relative valuation, and target prices' },
  { key: 'investment', name: 'Investment Research', does: 'cross-asset strategy: global outlooks and trade ideas across equities, rates, credit, FX and commodities' },
  { key: 'macro', name: 'Macro Research', does: 'thematic reports on monetary policy, growth and fiscal sustainability, and structural shifts in the world economy' },
  { key: 'quant', name: 'Quantitative Research', does: 'models for risk, forecasting and derivatives pricing, built with statistics, optimisation and machine learning' },
  { key: 'portfolio', name: 'Portfolio Management', does: "the Society's virtual funds across equities, rates and commodities, with disclosed holdings" },
];
export const SOCIETY_DIVISION_NAMES = 'Equity Research, Investment Research, Macro Research, Quantitative Research and Portfolio Management';
/** The two auxiliary divisions (statute, Art. 15). */
export const SOCIETY_AUXILIARY = 'Media & Communication and Operations';

/** The two funds that are active. Virtual portfolios: no real capital. */
export const SOCIETY_ACTIVE_FUNDS: { key: string; name: string }[] = [
  { key: 'long-short', name: 'Long Short Equity Fund' },
  { key: 'multi-asset', name: 'Multi Asset Global Opportunities Fund' },
];

// ── The description ──────────────────────────────────────────────────

/**
 * ONE LINE, for a search result and a sharing card (the homepage's meta
 * description; 140 to 165 characters).
 */
export const SOCIETY_LINE =
  'A student association at Bocconi University for asset management, sales and trading and financial research: five divisions, two virtual funds, a public archive.';

/** The same line with the name in front, where the name is not already beside it. */
export const SOCIETY_LINE_NAMED =
  'Minerva Investment Management Society is a student association at Bocconi University for asset management, sales and trading and financial research.';

/** What the homepage's heading adds to the name, for a reader who cannot see the logo. */
export const SOCIETY_HEADING_TAIL = 'the Bocconi University student association for asset management, sales and trading and financial research';

/** WHO: the first of the two sentences. */
export const SOCIETY_WHO =
  'Minerva Investment Management Society (MIMS) is a student association promoted and run by students of Università Bocconi in Milan, founded in 2017.';

/** WHAT: the second, which a page that has already said who the Society is shows on its own. */
export const SOCIETY_WHAT =
  'Its members apply what they study in asset management, sales and trading and financial research: five divisions publish equity, cross-asset, macroeconomic and quantitative research, including trade ideas, and manage virtual portfolios.';

/** TWO SENTENCES: the structured data, llms.txt, the About page and any listing. */
export const SOCIETY_SHORT = `${SOCIETY_WHO} ${SOCIETY_WHAT}`;

/** The same two sentences in Italian, for readers and questions in Italian. */
export const SOCIETY_SHORT_IT =
  "Minerva Investment Management Society (MIMS) è un'associazione studentesca promossa e gestita da studenti dell'Università Bocconi di Milano, fondata nel 2017. "
  + 'I suoi membri applicano quanto studiano in asset management, sales & trading e ricerca finanziaria: cinque divisioni pubblicano ricerca azionaria, cross-asset, macroeconomica e quantitativa, incluse idee di trading, e gestiscono portafogli virtuali.';

/** How the Society works, after the two sentences: the long description's middle. */
export const SOCIETY_HOW_IT_WORKS =
  `The five divisions are ${SOCIETY_DIVISION_NAMES}, supported by ${SOCIETY_AUXILIARY}. `
  + 'Research is published under its authors\' names in a public archive, and the Portfolio Management division runs two virtual funds on it, with no real capital invested. '
  + 'The divisions come together in Society-wide investment meetings, and each semester the Society hosts professionals from financial institutions, visits companies and holds calls with its alumni.';

export const SOCIETY_HOW_IT_WORKS_IT =
  `Le cinque divisioni sono ${SOCIETY_DIVISION_NAMES.replace(' and ', ' e ')}, affiancate da Media & Communication e Operations. `
  + 'La ricerca è pubblicata a firma degli autori in un archivio pubblico, e la divisione Portfolio Management gestisce su di essa due fondi virtuali, senza capitale reale. '
  + "Le divisioni si riuniscono in incontri d'investimento comuni a tutta l'associazione, e ogni semestre l'associazione ospita professionisti di istituzioni finanziarie, visita aziende e organizza call con i propri alumni.";

/** The one sentence on the meetings, where a page says it on its own. */
export const SOCIETY_MEETINGS = 'The Society holds investment meetings that bring all its divisions together';

// ── The alumni network, in the Society's own figures ─────────────────

export interface NetworkFigures {
  alumni: KeyNumber | null;
  firms: KeyNumber | null;
  countries: KeyNumber | null;
  /** The date the three are true at, as text ("12 December 2026"), or ''. */
  asOf: string;
}

/** The three figures of the alumni network, from the registry the pages read. */
export function networkFigures(snap: KeyNumbersSnapshot | null): NetworkFigures {
  const pick = (slug: string) => snap?.numbers?.[slug] ?? null;
  const alumni = pick('alumni');
  const firms = pick('alumni_firms');
  const countries = pick('alumni_countries');
  return { alumni, firms, countries, asOf: formatAsOf(latestAsOf([alumni, firms, countries].filter((x): x is KeyNumber => !!x))) };
}

/**
 * HOW LARGE THE NETWORK IS: with the registry's figures when the page has
 * them, and without a number, never with a typed one, when it does not.
 */
export function networkCount(f: NetworkFigures, whose: 'Its' | "Minerva's" = 'Its'): string {
  if (f.alumni && f.firms && f.countries) {
    return `${whose} alumni network counts ${formatKeyNumber(f.alumni)} former members, working at ${formatKeyNumber(f.firms)} firms and institutions in ${formatKeyNumber(f.countries)} countries`
      + `${f.asOf ? ` (figures as of ${f.asOf})` : ''}.`;
  }
  return `${whose} alumni network spans firms and institutions in several countries.`;
}

/**
 * THE NETWORK EXISTS, AND IS NOT PUBLIC: said plainly, wherever the Society
 * is described: how large it is, then where its directory is kept.
 */
export const networkSentence = (f: NetworkFigures, whose: 'Its' | "Minerva's" = 'Its'): string =>
  `${networkCount(f, whose)} ${NETWORK_PRIVATE}`;

/** Where the directory is, and what is public instead. */
export const NETWORK_PRIVATE =
  'The full alumni directory is not public: it is kept in the Minerva Workspace for members and alumni. '
  + 'The career areas and the firms where alumni work are published, as totals, on the Track Record.';

export const NETWORK_PRIVATE_IT =
  "L'elenco completo degli alumni non è pubblico: è riservato a membri e alumni nel Workspace di Minerva. "
  + 'Le aree professionali e le società in cui lavorano gli alumni sono pubblicate, come totali, nel Track Record.';

export function networkSentenceIt(f: NetworkFigures): string {
  if (f.alumni && f.firms && f.countries) {
    return `La rete degli alumni conta ${formatKeyNumber(f.alumni)} ex membri, in ${formatKeyNumber(f.firms)} società e istituzioni di ${formatKeyNumber(f.countries)} paesi`
      + `${f.asOf ? ` (dati al ${formatAsOfIt(f.alumni.as_of ?? f.firms.as_of ?? f.countries.as_of)})` : ''}. ${NETWORK_PRIVATE_IT}`;
  }
  return `La rete degli alumni si estende a società e istituzioni di diversi paesi. ${NETWORK_PRIVATE_IT}`;
}

/** "12 dicembre 2026". */
export function formatAsOfIt(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' });
}

/** THE LONG DESCRIPTION: the two sentences, how the Society works, and its network. */
export const societyLong = (snap: KeyNumbersSnapshot | null): string[] =>
  [SOCIETY_SHORT, SOCIETY_HOW_IT_WORKS, networkSentence(networkFigures(snap))];

export const societyLongIt = (snap: KeyNumbersSnapshot | null): string[] =>
  [SOCIETY_SHORT_IT, SOCIETY_HOW_IT_WORKS_IT, networkSentenceIt(networkFigures(snap))];

/** What it is not: the same three statements wherever the Society is described to a machine. */
export const SOCIETY_IS_NOT = [
  'It is a students\' association, not a fund manager: the portfolios are virtual and educational, the research is written by students, and nothing the association publishes is investment advice.',
  'It is not a regulated investment firm and does not manage third-party money.',
];

/** The subjects the pages cover, for the structured data: the statute's three fields, then the divisions' work. */
export const SOCIETY_KNOWS_ABOUT = [
  'Asset management',
  'Sales and trading',
  'Financial research',
  'Equity research',
  'Cross-asset investment research',
  'Macroeconomic research',
  'Quantitative finance',
  'Portfolio management',
];
