// The Events page's words (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

export const EVENTS = {
  title: 'Events',
  intro: {
    heading: "Minerva Events, bridging the gap between academia and industry",
    first: "Minerva delivers a year-round programme designed to develop technical judgement and long-term connections. Each semester, the Society hosts flagship events with industry professionals, alongside company visits and internal gatherings where each team presents its work.",
    second: "Frequent alumni calls give current members direct access to a truly international network, enabling candid Q&A on academic choices, recruitment pathways, and the realities of roles across banks, asset managers, academia and economic research.",
  },
  upcoming: { heading: 'Upcoming' },
  past: { heading: 'Past events' },
} as const;
