// The About page's words, and the chart of roles as an outline (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

import { SOCIETY_MEETINGS } from '../society-description';

export const ABOUT = {
  title: 'About',
  whatWeDo: {
    heading: 'What We Do',
    lead: "Minerva Investment Management Society is promoted and run by students of Bocconi University. Founded in 2017, it's Bocconi's first association dedicated to asset management and the only one with student-managed virtual funds.",
    blocks: [
      {
        label: 'Learn',
        body: 'Members research markets within specialised divisions and publish what they find: equity reports, '
          + 'macroeconomic articles, investment outlooks and quantitative papers, all structured to professional '
          + "investment-industry standards. Publications carry their authors' names and are released through the Society's archive.",
      },
      {
        label: 'Meet',
        body: 'Work here is done in teams, under deadlines, alongside peers who are ambitious and generous with what they '
          + 'know. Members develop professional experience in a firm-style environment and build relationships lasting '
          + `far beyond their time in the Society. ${SOCIETY_MEETINGS}, and internal presentations, regular aperitivos, and more keep the membership `
          + 'close across divisions.',
      },
      {
        label: 'Engage',
        body: 'Each semester Minerva hosts professionals from leading financial institutions for panels and talks, organises '
          + 'company visits, and runs calls with an alumni network now working across major financial centres. The result '
          + 'is a view of the industry formed from the people inside it, not from a brochure.',
      },
    ],
  },
  history: { heading: 'Our History' },
  track: {
    heading: 'Our Track Record',
    body: "The reports published by each division every year, the funds' returns and risk, the events and speakers, and the members and alumni of each semester, counted from the association's own records, with their definitions.",
    link: { href: '/track-record', label: 'See The Track Record' },
  },
  readings: {
    heading: 'Readings Curated By Our Members',
    body: "A curated set of essential finance readings, built by MIMS and shared across students, members and alumni. Explore landmark papers, technical textbooks and free-time books, each recommended with a clear rationale to accelerate learning.",
    link: { href: '/readings', label: 'Discover Our Library' },
  },
  structure: {
    heading: 'Roles & Divisions',
    /** How the Society is organised, in words, above the chart that draws it. */
    intro: 'Minerva is led by a Board of Directors and organised in five core divisions, Equity Research, Investment Research, Macro Research, Quantitative Research and Portfolio Management, which runs the Long Short Equity Fund and the Multi-Asset Global Opportunities Fund, with Media & Communication and Operations beside them.',
    /** The names older descriptions of the Society still use, set beside today's. */
    former: 'Earlier rosters also name two divisions the Society no longer has, Risk Management and Markets & Alternatives Research; their places were taken by Quantitative Research and Investment Research.',
    link: { href: '/people/members', label: 'Meet the Team' },
  },
  italian: { heading: 'In italiano' },
} as const;

/**
 * The chart of roles, as an outline: the same offices, in the same order,
 * as the chart on the page (components/shared/OrgChart.tsx; the test holds
 * the two together).
 */
export const ORG_OUTLINE: { office: string; href: string; under?: { office: string; href: string; teams?: string[] }[] }[] = [
  { office: 'President', href: '/people/members?division=executive' },
  { office: 'Vice President', href: '/people/members?division=executive' },
  {
    office: 'Head of Asset Management', href: '/people/members?division=executive',
    under: [
      { office: 'Head of Equity Research', href: '/people/members?division=equity', teams: ['Team Leader', 'Analysts'] },
      { office: 'Head of Investment Research', href: '/people/members?division=investment', teams: ['Equities', 'Fixed Income', 'FX & Commodities'] },
      { office: 'Head of Macro Research', href: '/people/members?division=macro', teams: ['Team Leader', 'Analysts'] },
      { office: 'Head of Quantitative Research', href: '/people/members?division=quant', teams: ['Analysts'] },
      { office: 'Head of Portfolio Management', href: '/people/members?division=portfolio', teams: ['Long Short Equity Fund', 'Multi-Asset Global Opportunities Fund'] },
    ],
  },
  { office: 'Head of Media and Communication', href: '/people/members?division=media-ops', under: [{ office: 'Media Analysts', href: '/people/members?division=media-ops' }] },
  { office: 'Head of Operations', href: '/people/members?division=media-ops' },
];
