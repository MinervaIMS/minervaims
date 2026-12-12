// The homepage's words, and the two sections it shares with Join (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

import { SOCIETY_FIELDS_TEXT } from '../society-description';

export const HOME = {
  /** The statement's two lines; the words between asterisks are set in italics. */
  statement: [
    'We research *markets*, author quantitative *publications*, run virtual *funds*,',
    'while learning from each other and from the *best professionals* in the industry.',
  ],
  /**
   * The first sentence is the President's, kept word for word ("the
   * University's leading association": his decision of 12 December 2026).
   * The second names the three fields of the statute's purpose.
   */
  about: "Founded at Bocconi in 2017, Minerva Investment Management Society is the University's leading association dedicated to asset management, organised as an investment management firm, with research divisions and a portfolio management team accountable for the funds. "
    + `Its members apply what they study in ${SOCIETY_FIELDS_TEXT}.`,
  divisionLink: 'Visit Division',
  fundsHeading: 'Funds Performance',
  reportsHeading: 'Latest Reports',
  reportsLink: 'Browse The Reports',
} as const;

/** What the homepage says of each division, on its card. */
export const HOME_DIVISIONS: { division: 'equity' | 'investment' | 'macro' | 'portfolio' | 'quant'; description: string }[] = [
  { division: 'equity', description: 'Equity Research covers listed companies through fundamental analysis. The team studies business models, industry dynamics and financial statements, builds valuation models, and publishes clear investment theses with key catalysts and risks.' },
  { division: 'investment', description: 'Investment Research provides cross-asset market views. The team analyses macro conditions and valuations across equities, fixed income, FX and commodities, and publishes outlooks and trade ideas to guide portfolio positioning and risk-taking.' },
  { division: 'macro', description: 'Macro Research analyses global growth, inflation and policy. The team develops scenarios on central banks, fiscal policy and structural trends, and explains how these drivers affect markets, asset prices and portfolio risks.' },
  { division: 'portfolio', description: "Portfolio Management runs MIMS' student-managed portfolios. The team turns research into allocations, sizes positions, monitors exposures and performance, and documents rebalancing decisions through due diligence and transparent reporting." },
  { division: 'quant', description: 'Quantitative Research builds data-driven models and tools. The team applies statistics, machine learning and derivatives modelling to support forecasting, portfolio construction and risk measurement, publishing technical research and practical frameworks.' },
];

/** The band of employers on the homepage and on Join. */
export const ALUMNI_BAND = {
  heading: 'Our Alumni Stand at the Forefront of Global Markets and Academia',
} as const;

export const WORKSPACE_SECTION = {
  heading: 'The Minerva Workspace',
  body: "The Minerva Workspace is our proprietary operating platform: recruiting, report templates, code repositories, events, alumni list, fund performance and much more. It's the infrastructure providing the speed and consistency we need to pursue complex projects and organise initiatives for members only.",
} as const;
