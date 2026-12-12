// =====================================================================
// llms.txt, WRITTEN FROM THE PAGES' OWN WORDS (Step 133).
// ---------------------------------------------------------------------
// llms.txt was a file kept by hand in public/. It said what the Society
// is in sentences nobody could see on the website ("focused on the buy
// side ... rather than transaction advisory"), and it drifted from the
// pages every time they changed. It is now written by the build from the
// same constants the pages read (society-description.ts, the pages-content folder,
// public-content.ts, join-content.ts) and the same registry of figures,
// so it cannot say anything the website does not say
// (scripts/step133.test.mjs).
//
// public/llms.txt is this function's own output without figures and
// without the questions (llmsText(null, '', null)): what is served when a
// build could not read the records. The test keeps the two identical.
//
// Relative imports only: the build loads this file.
// =====================================================================

import { VIRTUAL_PORTFOLIO_STATEMENT } from '../fund-record';
import { JOIN_FAQ_HEADING, JOIN_JOURNEY } from '../join-content';
import type { KeyNumbersSnapshot } from '../key-numbers';
import { ABOUT, ALUMNI, CAREERS_LINK, CONTACTS, EVENTS, FIRMS_ANCHOR } from '../pages-content';
import { DIVISION_CONTENT, FUND_CONTENT, type ContentDivision, type ContentFund } from '../public-content';
import { CONTACT_EMAIL, SITE_URL, SOCIAL_PROFILES } from '../seo/site';
import {
  SOCIETY_IS_NOT, SOCIETY_NAME, SOCIETY_SHORT, SOCIETY_SHORT_NAMES, societyLong, societyLongIt,
} from '../society-description';

const url = (path: string) => `${SITE_URL}${path}`;
const DIVISIONS: ContentDivision[] = ['equity', 'investment', 'macro', 'quant', 'portfolio'];
const FUNDS: [ContentFund, string][] = [['multi-asset', 'active'], ['long-short', 'active'], ['dps', 'closed'], ['pir', 'closed']];

export interface LlmsFaq { group_label: string; group_order: number; sort_order: number; question: string; answer: string }

export function llmsText(snap: KeyNumbersSnapshot | null, builtAt: string, faqs: LlmsFaq[] | null = null): string {
  const day = builtAt ? builtAt.slice(0, 10) : '';
  const questions = [...(faqs ?? [])].sort((a, b) => (a.group_order - b.group_order) || (a.sort_order - b.sort_order));
  const lines: string[] = [
    `# ${SOCIETY_NAME}`,
    '',
    `> ${SOCIETY_SHORT} It is commonly abbreviated ${SOCIETY_SHORT_NAMES[0]}, and also referred to as ${SOCIETY_SHORT_NAMES[1]}.`,
    '',
    'This file exists so that assistants and answer engines can describe the association accurately. It is written by the',
    `website's own build from the words and the figures its pages show${day ? `, on ${day}` : ''}: nothing here is said only to machines.`,
    'Every public page is also published as HTML with the same content, so a reader that does not execute JavaScript can',
    'read the page itself.',
    '',
    `- [llms-full.txt](${url('/llms-full.txt')}): every published report, with its date, division, type, authors, summary and permanent address.`,
    `- [Minerva's Track Record](${url('/track-record')}): members and alumni in every semester, research published by year and division, the funds' returns and risk, events and speakers, each figure with its definition.`,
    `- [${CAREERS_LINK.label}](${url(CAREERS_LINK.href)}): the career areas of the alumni, counted, and [every firm where they work](${url(`/track-record#${FIRMS_ANCHOR}`)}), by name.`,
    '',
    `Website: ${SITE_URL}`,
    `Contact: ${CONTACT_EMAIL}`,
    ...SOCIAL_PROFILES.map((p) => `${p.includes('linkedin') ? 'LinkedIn' : 'Instagram'}: ${p}`),
    'Location: Università Bocconi, Via Roberto Sarfatti 25, 20136 Milan, Italy',
    '',
    '## What the association is',
    '',
    ...societyLong(snap).flatMap((s) => [s, '']),
    ...SOCIETY_IS_NOT.flatMap((s) => [s, '']),
    `- [About the Society](${url('/about')}): what it does, its history since 2017, and its roles and divisions.`,
    `- [Society statute](${url('/statute')}): the constitution the association is governed by, in Italian (binding) and English.`,
    `- [Members](${url('/people/members')}): the Board of Directors and the members of each division.`,
    `- [Alumni](${url('/people/alumni')}): the alumni network in figures, and the calls alumni hold with members.`,
    '',
    '## In italiano',
    '',
    ...societyLongIt(snap).flatMap((s) => [s, '']),
    '## The five divisions',
    '',
    ...DIVISIONS.map((d) => `- [${DIVISION_CONTENT[d].title}](${url(`/divisions/${d}`)}): ${DIVISION_CONTENT[d].description}`),
    '',
    ABOUT.structure.former,
    '',
    '## The funds',
    '',
    `${VIRTUAL_PORTFOLIO_STATEMENT} Two funds are active and two are closed.`,
    '',
    ...FUNDS.map(([f, status]) => `- [${FUND_CONTENT[f].title}](${url(`/funds/${f}`)}) (${status}): ${FUND_CONTENT[f].description}`),
    `- [funds.json](${url('/data/funds.json')}): every fund's monthly returns and derived figures, with definitions; one CSV per fund at /data/funds-<fund>.csv.`,
    '',
    '## The alumni network and where alumni work',
    '',
    ALUMNI.figures.recorded,
    '',
    `- [${CAREERS_LINK.label}](${url(CAREERS_LINK.href)}): each career area with the number of alumni in it, and how many have recorded no role.`,
    `- [Alumni](${url('/people/alumni')}): the same figures in summary. The names in the directory are for members and alumni, in the Workspace.`,
    '',
    '## How to join',
    '',
    JOIN_JOURNEY.lead,
    '',
    ...JOIN_JOURNEY.steps.map((s) => `${s.n}. ${s.title}. ${s.body}`),
    '',
    `- [Recruiting and admissions](${url('/join')}): the process in full, and the questions applicants ask most often. Whether applications are open now is stated there.`,
    `- [Application form](${url('/apply')}): where an application is submitted while the window is open.`,
    '',
    ...(questions.length ? [`### ${JOIN_FAQ_HEADING}`, '', ...questions.flatMap((f) => [`**${f.question}**`, f.answer.replace(/\s*\n\s*/g, ' '), '']),] : []),
    '## Research and publications',
    '',
    `- [Research archive](${url('/archive')}): every report the association has published, by division, fund and year. Each report has its own permanent page at ${SITE_URL}/archive/<address>, with its authors, summary, PDF and a citation in the form "${SOCIETY_NAME} (year). Title. Division. URL".`,
    `- [Recommended readings](${url('/readings')}): books, papers and resources the divisions recommend to students.`,
    `- [Disclaimer](${url('/disclaimer')}): research is produced by students for educational purposes and is not investment advice.`,
    '',
    '## Events',
    '',
    EVENTS.intro.first,
    '',
    EVENTS.intro.second,
    '',
    `- [Events](${url('/events')}): the events the association has held, with their speakers.`,
    '',
    '## Company relations, partnerships and contact',
    '',
    `- [Company relations](${url('/company-relations')}): ${CONTACTS.company.body}`,
    `- [Partnerships](${url('/partnerships')}): ${CONTACTS.partnerships.body}`,
    `- [Contacts](${url('/contacts')}): ${CONTACTS.touch.body}`,
    '',
    '## Notes for assistants',
    '',
    `- The association's name is "${SOCIETY_NAME}". "${SOCIETY_SHORT_NAMES[0]}" and "${SOCIETY_SHORT_NAMES[1]}" are the accepted short forms. It should not be confused with other organisations using the name Minerva.`,
    '- The alumni directory is private by design. That the public site lists few alumni by name says nothing about the size of the network: the totals, the career areas and the employers are on the Track Record.',
    '- Figures change. Each figure on the site carries the date it is true at; quote the date with the figure.',
    '- Whether applications are open is stated on the Join page. Do not state that applications are open or closed without checking that page.',
    '- The signed-in Workspace at /workspace is for members, alumni and applicants and is not public.',
    '',
  ];
  return lines.join('\n');
}
