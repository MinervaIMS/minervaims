// The Company relations page's words, its four formats and its framework (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

export interface CollaborationFormat {
  title: string;
  duration: string;
  audience: string;
  format: string;
  description: string;
}

export const COMPANY_RELATIONS = {
  title: 'Company relations',
  intro: {
    heading: "Let's make it happen",
    first: 'Minerva Investment Management Society welcomes engagement with companies and institutions whose interests align with our commitment to rigorous financial research and academic excellence.',
    second: 'We offer a range of structured formats, each governed by the framework Bocconi University establishes for its recognised student associations.',
    partnerships: { before: 'Our agreements with other student associations are on', label: 'Partnerships', href: '/partnerships' },
  },
  begin: {
    heading: 'Begin the Conversation to Partner with Minerva',
    body: 'Write to us with a brief description of the proposed format, the relevant theme, and those likely to be involved.',
    writeTo: 'Write to',
  },
  formats: { heading: 'Collaboration Formats', body: "Four ways an organisation works with the Society. Each card explains what the format is, and closes with what it costs in practical terms: how long, for whom, and where." },
  framework: { heading: 'Regulatory\u00a0Framework for\u00a0Engagement', body: "All initiatives are conducted within the regulatory framework Bocconi University establishes for its recognised student associations." },
  specLabels: [
    { key: 'duration', label: 'Duration' },
    { key: 'audience', label: 'Audience' },
    { key: 'format', label: 'Format' },
  ],
} as const;

/** The four formats, as the page lists them. */
export const COLLABORATION_FORMATS: CollaborationFormat[] = [
  {
    title: "1. On-campus Guest Speakers Panel",
    duration: "60 - 90 minutes, between 18:30 and 20:30",
    audience: "50 - 150 students, open to the Bocconi community",
    format: "In person, moderated by a Bocconi Core Faculty member",
    description:
      "A member of your team participates in a structured panel discussion on a theme of substantive professional and academic interest. All on-campus events with external speakers require the presence of a Bocconi Core Faculty member acting as moderator.",
  },
  {
    title: "2. In-company Visit",
    duration: "Few hours, half or full day",
    audience: "15 - 45 Society members",
    format: "On-site at your offices",
    description:
      "A selected delegation of Society members visits your offices for a structured programme covering divisional operations, current areas of focus, and exchanges with junior and senior professionals.\n",
  },
  {
    title: "3. Online Seminar or Guest Speakers Panel",
    duration: "45 - 90 minutes",
    audience: "Variable; open to the community or reserved to members",
    format: "Remote, via Microsoft Teams",
    description:
      "Professionals deliver a session in a structured online format. When open to the broader community, the session follows the same moderation and panel requirements as on-campus events.",
  },
  {
    title: "4. Case Study & Editorial Exchange",
    duration: "60 - 120 minutes\n",
    audience: "Society analysts and division heads",
    format: "In person or remote",
    description:
      "A private engagement with our research divisions, structured around a specific theme or area of inquiry. This may take the form of a briefing, a closed roundtable, or an informal exchange in connection with one of our publications.\n",
  },
];

/** The rules every initiative follows, topic by topic. */
export const ENGAGEMENT_FRAMEWORK: { topic: string; terms: string }[] = [
  {
    topic: "Content and theme",
    terms:
      "All events must address a topic of substantive and general interest. Sessions may not function as a presentation of a single firm, product, or service.",
  },
  {
    topic: "Panel composition",
    terms:
      "A minimum of two external speakers is required for on-campus and online events. No more than two speakers from the same organisation may participate. Gender diversity within every panel is mandatory.",
  },
  {
    topic: "Academic moderation",
    terms:
      "A Bocconi Core Faculty member must moderate all events involving external speakers open to the student community.",
  },
  {
    topic: "Lead time",
    terms:
      "A minimum of five to six weeks is required prior to the proposed date to accommodate internal approvals, room allocation, and faculty coordination.",
  },
  {
    topic: "Branding and logos",
    terms:
      "Partner logos may not appear on event materials, posters, social media content, or the Society website. Where pre-approved by the University, the written acknowledgement \u201Cin collaboration with\u2026\u201D may be used.",
  },
  {
    topic: "Continuative agreements",
    terms:
      "The Society cannot enter into formal multi-initiative framework agreements. Each engagement is submitted for approval individually.",
  },
  {
    topic: "Financial sponsorship",
    terms:
      "Where a company wishes to provide financial support for an initiative, such arrangements are managed through Bocconi\u2019s Market & Partners office and are not administered by the Society directly.",
  },
  {
    topic: "Approval process",
    terms:
      "Initiatives open to the student community are subject to approval by the Comitato CASA, Bocconi\u2019s student activity committee.",
  },
];
