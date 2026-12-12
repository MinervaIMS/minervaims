// =====================================================================
// EVERY PUBLIC PAGE, AS HTML (Step 133).
// ---------------------------------------------------------------------
// Step 93 wrote the reports, the archive, the funds, the divisions and the
// Track Record as real HTML. Every other public address was still the
// app's empty shell, so a reader that does not run JavaScript (most
// assistants, many crawlers) was handed the same generic summary at
// eleven different addresses, and described the Society from that.
//
// This file writes the copies of those eleven pages: the homepage, About,
// Alumni, Members, Join, Events, Partnerships, Company relations,
// Readings, the Statute and Contacts. Each is built from the words the
// page itself reads (the pages-content folder, join-content.ts,
// statute-content.ts, society-description.ts, key-numbers.ts) and from
// the public records the page reads, so the copy holds no sentence and no
// figure the page does not show (scripts/step133.test.mjs; run
// scripts/discoverability-check.mjs --rendered to see it on the live site).
//
// WHAT THE COPIES LEAVE OUT, ON PURPOSE:
//   * people's names beyond the Board of Directors, which the Members page
//     already publishes as structured data: no alumnus, no founder, no
//     analyst, no contributor of a reading, no guest of an alumni call
//     (the pages draw them; the President decides if the copies ever do);
//   * anything that can go out of date between two publications and would
//     mislead: whether applications are open, the next event's
//     registration, the questions of the current intake.
//
// Relative imports only: the build loads this file.
// =====================================================================

import { publicPlace } from '../event-place';
import {
  JOIN_DIVISIONS, JOIN_FAQ_HEADING, JOIN_HERO, JOIN_JOURNEY, JOIN_SOCIETY, JOIN_WRITTEN,
} from '../join-content';
import {
  STATS_SECTION_SUBTITLES, STATS_SECTION_TITLES, describeKeyNumber, formatAsOf, formatBandFigure, formatHeroFigure,
  latestAsOf, type KeyNumber, type KeyNumbersSnapshot,
} from '../key-numbers';
import {
  ABOUT, ALUMNI, ALUMNI_BAND, CAREERS_LINK, COLLABORATION_FORMATS, COMPANY_RELATIONS, CONTACTS, ENGAGEMENT_FRAMEWORK,
  EVENTS, HOME, HOME_DIVISIONS, MEMBERS, ORG_OUTLINE, PARTNERSHIPS, READINGS, WORKSPACE_SECTION,
} from '../pages-content';
import { DIVISION_CONTENT } from '../public-content';
import { reportPath, type PublicReport } from '../reports-public';
import { CONTACT_EMAIL } from '../seo/site';
import {
  NETWORK_PRIVATE, SOCIETY_HEADING_TAIL, SOCIETY_NAME, SOCIETY_SHORT_IT, SOCIETY_WHAT, networkCount, networkFigures,
  networkSentenceIt,
} from '../society-description';
import { STATUTE_ARTICLES, STATUTE_COPY, STATUTE_HERO, type StatuteBlock } from '../statute-content';
import { WHERE_ALUMNI_WORK } from '../alumni-careers';
import type { AlumniAreaRow } from '../track-record';
import { esc, h2, link, section } from './render';

// ── What the build reads for them ────────────────────────────────────

export interface StaticHistoryRow {
  year: number; title: string; description: string; href: string | null; is_active: boolean; updated_at?: string | null;
}
export interface StaticBoardMember { name: string; surname: string; position: string }
export interface StaticEvent {
  id: string; title: string; date: string | null; is_past?: boolean | null; place?: string | null; online?: boolean | null;
  moderator?: string | null; guest?: string[] | null; description?: string | null; event_type?: string | null;
  listing_order?: number | null; updated_at?: string | null;
}
export interface StaticFaq { group_label: string; group_order: number; sort_order: number; question: string; answer: string }
export interface StaticPartner {
  name: string; category: string; summary: string | null; url: string | null;
  reports: { title: string; slug: string; date: string | null }[]; events: { title: string; date: string | null }[];
}
export interface StaticReading {
  title: string; author: string; description: string; reading_type: string; publication_year?: number | null; display_order: number;
}
export interface StaticCareers { alumni_areas: AlumniAreaRow[]; alumni_without_area: number }

const H1 = 'font-serif text-[2.5rem] md:text-[3.5rem] text-accent';
const P = 'font-body text-body-lg text-muted-foreground max-w-3xl';
const SMALL = 'font-body text-small text-muted-foreground max-w-3xl';
const h1 = (t: string) => `<h1 class="${H1}">${esc(t)}</h1>`;
const h3 = (t: string) => `<h3 class="mt-8 mb-3 font-serif text-subheading text-foreground">${esc(t)}</h3>`;
const p = (t: string, cls = P) => `<p class="${cls} mb-4">${esc(t)}</p>`;
const longDate = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/**
 * "<Page> in numbers", as the page's last section shows it: each figure in
 * its band form with its label, when the figures are true, and every
 * definition (components/numbers/NumbersSection.tsx).
 */
export function numbersBand(pageKey: string, snap: KeyNumbersSnapshot | null): string {
  const figures = (snap?.pages?.[pageKey] ?? []).map((slug) => snap!.numbers[slug]).filter((x): x is KeyNumber => !!x);
  if (!figures.length) return '';
  const asOf = formatAsOf(latestAsOf(figures));
  const line = STATS_SECTION_SUBTITLES[pageKey];
  return section(`${h2(STATS_SECTION_TITLES[pageKey] ?? 'Minerva in numbers')}${line ? p(line, SMALL) : ''}
<dl class="grid grid-cols-2 sm:grid-cols-3 gap-x-8">${figures.map((f) => `<div class="py-4 border-b border-separator"><dd class="font-serif text-5xl text-primary">${esc(formatBandFigure(f))}</dd><dt class="mt-2 font-body text-xs uppercase tracking-wider text-muted-foreground">${esc(f.label)}</dt></div>`).join('')}</dl>
<p class="mt-6 ${SMALL}">${asOf ? `Figures as of ${esc(asOf)}. ` : ''}Definitions</p>
<dl class="mt-3 max-w-3xl font-body text-small">${figures.map((f) => `<dt class="mt-3 text-foreground">${esc(f.label)}</dt><dd class="text-muted-foreground">${esc(describeKeyNumber(f))}</dd>`).join('')}</dl>
<p class="mt-4 ${SMALL}">Computed automatically from the association's own records. Every figure, with its definition, is on ${link('/track-record', "Minerva's Track Record")}.</p>`);
}

/** The alumni network, said in full: how large, where its directory is, and the way to the career figures. */
const networkBlock = (snap: KeyNumbersSnapshot | null) =>
  `<p class="${P} mb-4"><span class="text-foreground">${esc(networkCount(networkFigures(snap), "Minerva's"))}</span> ${esc(NETWORK_PRIVATE)} ${link(CAREERS_LINK.href, CAREERS_LINK.label)}.</p>`;

/** A line whose words between asterisks are set in italics, as the homepage sets them. */
const emphasised = (line: string) => line.split('*').map((part, i) => (i % 2 ? `<em>${esc(part)}</em>` : esc(part))).join('');

// ── The homepage ─────────────────────────────────────────────────────

/** The three figures of the hero, in the form the hero shows them (the ten below, with a plus). */
export const HOME_HERO_STATIC: { slug: string; label: string; href: string }[] = [
  { slug: 'reports_published', label: 'Research Reports', href: '/archive' },
  { slug: 'active_members', label: 'Active Members', href: '/people/members' },
  { slug: 'alumni', label: 'Alumni Network', href: '/people/alumni' },
];

export function homeBody(snap: KeyNumbersSnapshot | null, reports: PublicReport[]): string {
  const hero = HOME_HERO_STATIC.map((h) => ({ ...h, n: snap?.numbers?.[h.slug] })).filter((h) => !!h.n);
  const latest = [...reports].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  return `<h1 class="${H1}">${esc(SOCIETY_NAME)}, ${esc(SOCIETY_HEADING_TAIL)}</h1>
${hero.length ? `<dl class="mt-8 grid grid-cols-3 gap-x-8 max-w-3xl">${hero.map((h) => `<div><dd class="font-serif text-5xl text-primary">${esc(formatHeroFigure(h.n!))}</dd><dt class="mt-2 font-body text-xs uppercase tracking-wider text-muted-foreground">${link(h.href, h.label, 'hover:text-accent')}</dt></div>`).join('')}</dl>` : ''}
${section(`<p class="font-serif text-heading text-foreground max-w-4xl mb-6">${emphasised(HOME.statement[0])} ${emphasised(HOME.statement[1])}</p>${p(HOME.about)}`)}
${section(HOME_DIVISIONS.map((c) => `<h3 class="mt-6 mb-2 font-serif text-subheading text-foreground">${link(`/divisions/${c.division}`, DIVISION_CONTENT[c.division].title, 'text-foreground')}</h3><p class="${P}">${esc(c.description)}</p><p class="mt-2 font-body text-small">${link(`/divisions/${c.division}`, HOME.divisionLink)}</p>`).join(''))}
${section(`${h2(ALUMNI_BAND.heading)}${networkBlock(snap)}`)}
${latest.length ? section(`${h2(HOME.reportsHeading)}<ul>${latest.map((r) => `<li class="py-2 border-b border-separator">${link(reportPath(r.slug), r.title, 'font-serif text-body-lg text-foreground')}</li>`).join('')}</ul><p class="mt-6">${link('/archive', HOME.reportsLink, 'cta-link')}</p>`) : ''}
${section(`${h2(WORKSPACE_SECTION.heading)}${p(WORKSPACE_SECTION.body)}`)}
${numbersBand('home', snap)}`;
}

// ── About ────────────────────────────────────────────────────────────

/** The outline of offices, as nested lists: the chart of the page, in words. */
function orgOutline(): string {
  const item = (o: { office: string; href: string; teams?: string[] }) =>
    `${link(o.href, o.office)}${o.teams?.length ? `<ul class="list-disc pl-6 text-muted-foreground">${o.teams.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`;
  return `<ul class="font-body text-body max-w-3xl list-disc pl-6">${ORG_OUTLINE.map((o) => `<li class="py-1">${item(o)}${o.under?.length ? `<ul class="list-disc pl-6">${o.under.map((u) => `<li class="py-1">${item(u)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>`;
}

export function aboutBody(snap: KeyNumbersSnapshot | null, history: StaticHistoryRow[] | null): string {
  const w = ABOUT.whatWeDo;
  const alumni = snap?.numbers?.alumni;
  // "[n]" in a milestone is the alumni figure, as the page's timeline writes it.
  const milestone = (t: string) => (alumni ? t.split('[n]').join(new Intl.NumberFormat('en-GB').format(alumni.value)) : t.split('[n]').join('many'));
  const years = (history ?? []).filter((r) => r.is_active && r.title.trim());
  return `${h1(ABOUT.title)}
${section(`${h2(w.heading)}<p class="font-serif text-heading text-muted-foreground max-w-3xl mb-4">${esc(w.lead)}</p>${p(SOCIETY_WHAT)}
<dl class="max-w-4xl">${w.blocks.map((b) => `<dt class="mt-6 font-serif text-heading italic text-accent">${esc(b.label)}</dt><dd class="${P}">${esc(b.body)}</dd>`).join('')}</dl>
<div lang="it" class="mt-8 max-w-4xl"><h3 class="font-body text-xs uppercase tracking-wider text-muted-foreground">${esc(ABOUT.italian.heading)}</h3><p class="mt-3 font-body text-body text-muted-foreground">${esc(SOCIETY_SHORT_IT)} ${esc(networkSentenceIt(networkFigures(snap)))}</p></div>`)}
${years.length ? section(`${h2(ABOUT.history.heading)}<ol class="max-w-3xl">${years.map((r) => `<li class="py-4 border-b border-separator"><p class="font-body text-xs uppercase tracking-wider text-muted-foreground">${r.year}</p><h3 class="font-serif text-subheading text-foreground">${r.href ? link(r.href, r.title, 'text-foreground') : esc(r.title)}</h3><p class="mt-2 font-body text-body text-muted-foreground">${esc(milestone(r.description))}</p></li>`).join('')}</ol>`) : ''}
${section(`${h2(ABOUT.track.heading)}${p(ABOUT.track.body)}<p>${link(ABOUT.track.link.href, ABOUT.track.link.label, 'cta-link')}</p>`)}
${section(`${h2(ABOUT.readings.heading)}${p(ABOUT.readings.body)}<p>${link(ABOUT.readings.link.href, ABOUT.readings.link.label, 'cta-link')}</p>`)}
${section(`${h2(ABOUT.structure.heading)}${p(ABOUT.structure.intro)}${p(ABOUT.structure.former, 'font-body text-body text-muted-foreground max-w-3xl')}${orgOutline()}<p class="mt-6">${link(ABOUT.structure.link.href, ABOUT.structure.link.label, 'cta-link')}</p>`, 'organisational-structure')}
${numbersBand('about', snap)}`;
}

// ── Alumni ───────────────────────────────────────────────────────────

export function alumniBody(
  snap: KeyNumbersSnapshot | null, careers: StaticCareers | null, directory: { total: number; shown: number } | null, calls: string[],
): string {
  const areas = (careers?.alumni_areas ?? []).filter((a) => a.alumni > 0);
  const shown = directory?.shown || 50;
  const subject = encodeURIComponent('Access to the alumni network in the Minerva Workspace');
  // In the page's own order: the network in figures comes after the list
  // of names and before the key figures (the President's choice).
  return `${h1(ALUMNI.title)}
${section(`${h2(ALUMNI.intro.heading)}${p(ALUMNI.intro.body)}`)}
${calls.length ? section(`${h2(ALUMNI.calls.heading)}<ul class="font-body text-body max-w-3xl">${calls.map((t) => `<li class="py-2 border-b border-separator">${esc(t)}</li>`).join('')}</ul>`) : ''}
${section(`<h2 class="font-serif text-subheading text-accent mb-3">${esc(ALUMNI.access.heading)}</h2><p class="${P}">${esc(ALUMNI.access.before)} ${link(`mailto:${CONTACT_EMAIL}?subject=${subject}`, CONTACT_EMAIL)} ${esc(ALUMNI.access.after)}</p><p class="mt-4">${link('/auth', ALUMNI.access.signIn, 'cta-link')}</p>`)}
${directory && directory.total > 0 ? section(`${h2(ALUMNI.list.heading)}${p(ALUMNI.list.showing(shown, directory.total), SMALL)}`, 'alumni-list') : ''}
${section(`${h2(ALUMNI.figures.heading)}<p class="font-serif text-subheading text-foreground max-w-4xl mb-4">${esc(networkCount(networkFigures(snap), "Minerva's"))}</p>${p(`${NETWORK_PRIVATE} ${ALUMNI.figures.shown(shown)}`)}
${areas.length ? `${h3(ALUMNI.figures.areasHeading)}<ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 font-body text-body max-w-5xl">${areas.map((a) => `<li class="flex justify-between gap-4 border-b border-separator py-3"><span>${esc(a.area)}</span><span class="text-muted-foreground">${a.alumni}</span></li>`).join('')}</ul><p class="mt-4 ${SMALL}">${careers && careers.alumni_without_area > 0 ? `${esc(WHERE_ALUMNI_WORK.without(careers.alumni_without_area))} ` : ''}${esc(ALUMNI.figures.recorded)}</p>` : ''}
<p class="mt-6">${link(CAREERS_LINK.href, CAREERS_LINK.label, 'cta-link')}</p>`, 'alumni-network-figures')}
${numbersBand('alumni', snap)}`;
}

// ── Members ──────────────────────────────────────────────────────────

/** The offices of the Board, in the page's order (src/lib/board.ts). */
const OFFICE_ORDER: Record<string, number> = {
  President: 10, 'Vice President': 20, 'Head of Asset Management': 30,
  'Head of Equity Research': 50, 'Co-Head of Equity Research': 51, 'Head of Investment Research': 52, 'Co-Head of Investment Research': 53,
  'Head of Macro Research': 54, 'Co-Head of Macro Research': 55, 'Head of Portfolio Management': 56, 'Co-Head of Portfolio Management': 57,
  'Head of Quantitative Research': 58, 'Co-Head of Quantitative Research': 59,
  'Head of Media': 70, 'Co-Head of Media': 71, 'Head of Operations': 72, 'Co-Head of Operations': 73,
};
const officeLabel = (position: string) => (position === 'Head of Media' ? 'Head of Media & Communication' : position === 'Co-Head of Media' ? 'Co-Head of Media & Communication' : position);

export function membersBody(snap: KeyNumbersSnapshot | null, board: StaticBoardMember[] | null): string {
  const seats = (board ?? []).filter((m) => OFFICE_ORDER[m.position] !== undefined)
    .sort((a, b) => (OFFICE_ORDER[a.position] - OFFICE_ORDER[b.position]) || a.surname.localeCompare(b.surname, 'en'));
  return `${h1(MEMBERS.title)}
${section(`${h2(MEMBERS.intro.heading)}${p(MEMBERS.intro.body)}`)}
${seats.length ? section(`${h2(MEMBERS.board.heading)}<ul class="font-body text-body max-w-3xl">${seats.map((m) => `<li class="py-2 border-b border-separator"><span class="text-foreground">${esc(`${m.name} ${m.surname}`)}</span> <span class="text-muted-foreground">${esc(officeLabel(m.position))}</span></li>`).join('')}</ul>`) : ''}
${section(`${h2(MEMBERS.structure.heading)}${orgOutline()}`, 'organisational-structure')}
${numbersBand('members', snap)}`;
}

// ── Join ─────────────────────────────────────────────────────────────

export function joinBody(snap: KeyNumbersSnapshot | null, faqs: StaticFaq[] | null): string {
  const groups = new Map<string, StaticFaq[]>();
  for (const f of [...(faqs ?? [])].sort((a, b) => (a.group_order - b.group_order) || (a.sort_order - b.sort_order))) {
    groups.set(f.group_label, [...(groups.get(f.group_label) ?? []), f]);
  }
  return `${h1(JOIN_HERO.title)}
<p class="mt-4 font-serif text-heading text-muted-foreground max-w-3xl">${esc(JOIN_HERO.payoff)}</p>
${section(`${h2(JOIN_SOCIETY.heading)}${p(JOIN_SOCIETY.lead)}${JOIN_SOCIETY.statements.map((s) => `<h3 class="mt-6 mb-2 font-serif text-subheading text-accent">${esc(`${s.figure} ${s.title}`)}</h3><p class="${P}">${esc(s.body)}</p>`).join('')}`)}
${section(`${h2('Our divisions')}${JOIN_DIVISIONS.map((d) => `<h3 class="mt-6 mb-2 font-serif text-subheading text-foreground">${link(`/divisions/${d.key}`, d.name, 'text-foreground')}</h3><p class="${P}">${esc(d.description)}</p>`).join('')}`)}
${section(`${h2(ALUMNI_BAND.heading)}${networkBlock(snap)}`)}
${section(`${h2(JOIN_JOURNEY.heading)}${p(JOIN_JOURNEY.lead)}<ol class="max-w-3xl list-decimal pl-6">${JOIN_JOURNEY.steps.map((s) => `<li class="py-4 border-b border-separator"><h3 class="font-serif text-subheading text-foreground">${esc(s.title)}</h3><p class="mt-2 font-body text-body text-muted-foreground">${esc(s.body)}</p></li>`).join('')}</ol>`)}
${section(`${h2(JOIN_WRITTEN.heading)}${p(JOIN_WRITTEN.lead)}`)}
${section(`${h2(WORKSPACE_SECTION.heading)}${p(WORKSPACE_SECTION.body)}`)}
${groups.size ? section(`${h2(JOIN_FAQ_HEADING)}${[...groups.entries()].map(([label, items]) => `<h3 class="mt-8 mb-3 font-serif text-heading text-accent">${esc(label)}</h3><dl class="max-w-3xl">${items.map((f) => `<dt class="mt-4 font-serif text-subheading text-foreground">${esc(f.question)}</dt><dd class="mt-1 font-body text-body text-muted-foreground">${esc(f.answer)}</dd>`).join('')}</dl>`).join('')}`) : ''}
${numbersBand('join', snap)}`;
}

// ── Events ───────────────────────────────────────────────────────────

export function eventsBody(snap: KeyNumbersSnapshot | null, events: StaticEvent[] | null): string {
  const past = (events ?? []).filter((e) => e.is_past === true || (e.is_past == null && !!e.date && e.date < new Date().toISOString().slice(0, 10)))
    .sort((a, b) => (a.listing_order ?? 0) - (b.listing_order ?? 0));
  const card = (e: StaticEvent) => {
    // An alumni call keeps its date and its guests to the page (they are alumni).
    const call = e.event_type === 'alumni_call';
    const facts = [call ? '' : longDate(e.date), publicPlace(e)].filter(Boolean).join(' | ');
    const guests = !call && e.guest?.length ? `<p class="mt-2 font-body text-small text-muted-foreground">${e.guest.length > 1 ? 'Guests:' : 'Guest:'}</p><ul class="font-body text-small text-muted-foreground list-disc pl-6">${e.guest.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : '';
    const moderator = !call && e.moderator ? `<p class="mt-2 font-body text-small text-muted-foreground">Moderator: ${esc(e.moderator)}</p>` : '';
    return `<li class="py-4 border-b border-separator">${facts ? `<p class="font-body text-xs uppercase tracking-wider text-muted-foreground">${esc(facts)}</p>` : ''}<h3 class="font-serif text-subheading text-foreground">${esc(e.title)}</h3>${e.description ? `<p class="mt-2 font-body text-body text-muted-foreground">${esc(e.description)}</p>` : ''}${moderator}${guests}</li>`;
  };
  return `${h1(EVENTS.title)}
${section(`${h2(EVENTS.intro.heading)}${p(EVENTS.intro.first)}${p(EVENTS.intro.second)}`)}
${past.length ? section(`${h2(EVENTS.past.heading)}<ul class="max-w-4xl">${past.map(card).join('')}</ul>`, 'past-events') : ''}
${numbersBand('events', snap)}`;
}

// ── Partnerships ─────────────────────────────────────────────────────

export function partnershipsBody(partners: StaticPartner[] | null): string {
  const list = partners ?? [];
  const companies = list.filter((x) => x.category !== 'association');
  const associations = list.filter((x) => x.category === 'association');
  const t = PARTNERSHIPS;
  const together = (x: StaticPartner) => [
    x.reports.length ? `${x.reports.length} ${x.reports.length === 1 ? 'report' : 'reports'} written together` : '',
    x.events.length ? `${x.events.length} ${x.events.length === 1 ? 'event' : 'events'} organised together` : '',
  ].filter(Boolean).join(', ');
  const company = (x: StaticPartner) => `<li class="py-4 border-b border-separator"><h3 class="font-serif text-subheading text-foreground">${esc(x.name)}</h3>${x.summary ? `<p class="mt-2 font-body text-body text-muted-foreground">${esc(x.summary)}</p>` : ''}</li>`;
  const association = (x: StaticPartner) => `<li class="py-4 border-b border-separator"><h3 class="font-serif text-subheading text-foreground">${esc(x.name)}</h3>${together(x) ? `<p class="font-body text-small text-muted-foreground">${esc(together(x))}</p>` : ''}${x.summary ? `<p class="mt-2 font-body text-body text-muted-foreground">${esc(x.summary)}</p>` : ''}${x.reports.length ? `<p class="mt-3 font-body text-small text-foreground">${esc(t.associations.reports)}</p><ul class="font-body text-small list-disc pl-6">${x.reports.map((r) => `<li>${link(`/archive/${r.slug}`, r.title)}${r.date ? ` <span class="text-muted-foreground">${esc(longDate(r.date))}</span>` : ''}</li>`).join('')}</ul>` : ''}${x.events.length ? `<p class="mt-3 font-body text-small text-foreground">${esc(t.associations.events)}</p><ul class="font-body text-small list-disc pl-6">${x.events.map((e) => `<li>${esc(e.title)}${e.date ? ` <span class="text-muted-foreground">${esc(longDate(e.date))}</span>` : ''}</li>`).join('')}</ul>` : ''}</li>`;
  return `${h1(t.title)}
${section(`${h2(t.intro.heading)}${p(t.intro.body)}<p class="${P}">${esc(t.intro.companyRelations.before)} ${link(t.intro.companyRelations.href, t.intro.companyRelations.label)}.</p>`)}
${!companies.length && !associations.length
    ? section(`${p(t.none.body)}<p class="${P}">${esc(t.none.before)} ${link(t.none.href, t.none.label)}.</p>`)
    : `${section(`${h2(t.companies.heading)}${p(t.companies.body)}${companies.length ? `<ul class="max-w-4xl">${companies.map(company).join('')}</ul>` : p(t.companies.none)}`)}
${section(`${h2(t.associations.heading)}${p(t.associations.body)}${associations.length ? `<ul class="max-w-4xl">${associations.map(association).join('')}</ul>` : p(t.associations.none)}`)}`}
${section(`${p(t.close.body)}<p>${link(t.close.link.href, t.close.link.label, 'cta-link')}</p>`)}`;
}

// ── Company relations ────────────────────────────────────────────────

export function companyRelationsBody(snap: KeyNumbersSnapshot | null): string {
  const t = COMPANY_RELATIONS;
  const title = (s: string) => s.replace(/^\s*\d+[.)]\s*/, '');
  return `${h1(t.title)}
${section(`${h2(t.intro.heading)}${p(t.intro.first)}${p(t.intro.second)}<p class="${P}">${esc(t.intro.partnerships.before)} ${link(t.intro.partnerships.href, t.intro.partnerships.label)}.</p>`)}
${section(`${h2(t.begin.heading)}${p(t.begin.body)}<p class="${P}">${esc(t.begin.writeTo)} ${link(`mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL)}</p>`)}
${section(`${h2(t.formats.heading)}${p(t.formats.body)}<ol class="max-w-4xl">${COLLABORATION_FORMATS.map((f) => `<li class="py-4 border-b border-separator"><h3 class="font-serif text-subheading text-foreground">${esc(title(f.title))}</h3><p class="mt-2 font-body text-body text-muted-foreground">${esc(f.description.trim())}</p><dl class="mt-3 font-body text-small grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">${t.specLabels.map((l) => `<dt class="text-muted-foreground">${esc(l.label)}</dt><dd>${esc(f[l.key].trim())}</dd>`).join('')}</dl></li>`).join('')}</ol>`)}
${section(`${h2(t.framework.heading)}${p(t.framework.body)}<dl class="max-w-4xl">${ENGAGEMENT_FRAMEWORK.map((r) => `<dt class="mt-4 font-body text-body text-foreground">${esc(r.topic)}</dt><dd class="font-body text-body text-muted-foreground">${esc(r.terms)}</dd>`).join('')}</dl>`)}
${numbersBand('partnerships', snap)}`;
}

// ── Readings ─────────────────────────────────────────────────────────

const READING_TYPES: [string, string][] = [
  ['academic_papers', 'Academic Papers'], ['technical_textbooks', 'Technical Textbooks'], ['free_time_readings', 'Free Time Readings'],
];

export function readingsBody(snap: KeyNumbersSnapshot | null, readings: StaticReading[] | null): string {
  const list = [...(readings ?? [])].sort((a, b) => a.display_order - b.display_order);
  const t = READINGS;
  return `${h1(t.title)}
${section(`${h2(t.intro.heading)}${p(t.intro.body)}`)}
${list.length ? section(`${h2(t.library.heading)}${READING_TYPES.map(([key, label]) => {
    const items = list.filter((r) => r.reading_type === key);
    return items.length ? `${h3(label)}<ul class="max-w-4xl">${items.map((r) => `<li class="py-3 border-b border-separator"><span class="font-serif text-body-lg text-foreground">${esc(r.title)}</span><br><span class="font-body text-small text-muted-foreground">${esc(`by ${r.author}${key === 'academic_papers' && r.publication_year ? ` (${r.publication_year})` : ''}`)}</span>${r.description ? `<p class="mt-2 font-body text-body text-muted-foreground">${esc(r.description)}</p>` : ''}</li>`).join('')}</ul>` : '';
  }).join('')}`) : ''}
${section(`<h3 class="font-serif text-subheading text-foreground mb-3">${esc(t.disclaimer.heading)}</h3>${p(t.disclaimer.body, SMALL)}`)}
${numbersBand('readings', snap)}`;
}

// ── The Statute ──────────────────────────────────────────────────────

const statuteBlock = (b: StatuteBlock) => (typeof b === 'string'
  ? `<p class="font-body text-body text-muted-foreground max-w-4xl mb-3">${esc(b)}</p>`
  : `<table class="font-body text-small border-collapse mb-4"><thead><tr><th scope="col" class="px-3 py-2 text-left">${esc(b.header[0])}</th><th scope="col" class="px-3 py-2 text-left">${esc(b.header[1])}</th></tr></thead><tbody>${b.rows.map(([a, c]) => `<tr class="border-t border-separator"><td class="px-3 py-2">${esc(a)}</td><td class="px-3 py-2">${esc(c)}</td></tr>`).join('')}</tbody></table>`);

/**
 * The Statute in both its languages: the English the page opens on, then
 * the Italian, which is the binding one and which the page shows when
 * "Italiano" is pressed. The words are statute-content.ts's, untouched.
 */
export function statuteBody(): string {
  const version = (lang: 'en' | 'it') => {
    const copy = STATUTE_COPY[lang];
    return `<div lang="${lang}">${p(copy.preamble)}<aside class="mb-6 p-4 bg-muted border-l-2 border-primary"><p class="font-body text-xs uppercase tracking-wider text-muted-foreground">${esc(copy.noticeLabel)}</p><p class="font-body text-body text-muted-foreground">${esc(copy.bindingNote)}</p></aside>
${STATUTE_ARTICLES.map((a) => `<section class="py-4" id="${lang === 'en' ? '' : 'it-'}art-${a.n}"><h2 class="font-serif text-subheading text-accent mb-3">${esc(`Art. ${a.n}. ${lang === 'it' ? a.titleIt : a.titleEn}`)}</h2>${(lang === 'it' ? a.bodyIt : a.bodyEn).map(statuteBlock).join('')}</section>`).join('')}</div>`;
  };
  return `${h1(STATUTE_HERO.title)}
<p class="mt-4 ${P}">${esc(STATUTE_HERO.description)}</p>
${section(version('en'))}
${section(`<h2 class="font-serif text-heading text-accent mb-6">Italiano</h2>${version('it')}`)}`;
}

// ── Contacts ─────────────────────────────────────────────────────────

export function contactsBody(snap: KeyNumbersSnapshot | null): string {
  const t = CONTACTS;
  return `${h1(t.title)}
${section(`${h2(t.touch.heading)}${p(t.touch.body)}<p class="${P}">${link(`mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL)}</p>`)}
${section(`${h2(t.company.heading)}${p(t.company.body)}<p>${link(t.company.link.href, t.company.link.label, 'cta-link')}</p>`)}
${section(`${h2(t.partnerships.heading)}${p(t.partnerships.body)}<p>${link(t.partnerships.link.href, t.partnerships.link.label, 'cta-link')}</p>`)}
${numbersBand('contacts', snap)}`;
}

// ── An address that was retired ──────────────────────────────────────

/**
 * A SMALL PAGE THAT ONLY SENDS THE READER ON (Step 133). The host has no
 * redirects, so a retired address (/numbers, /people, /members...) used to
 * answer with the app's shell: the title of the page it leads to over the
 * generic summary, which a search engine kept as a page of its own (the
 * old "Minerva in numbers", with the figures of the day it was read). It
 * is now this: the page it leads to as canonical, an immediate redirect
 * that needs no JavaScript, the same redirect in script with the query and
 * the anchor kept, and a link a person can follow. Its sharing card is the
 * card of the page it opens (head), so an old link pasted in a chat still
 * shows that page.
 */
export function retiredPage(head: string, target: string, name: string): string {
  const to = JSON.stringify(target).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="refresh" content="0; url=${esc(target)}" />
    <script>try{location.replace(${to}+location.search+location.hash)}catch(e){}</script>
${head}
  </head>
  <body style="margin:0;padding:2rem;font-family:'Times New Roman',Times,serif;color:#1f0f4d;background:#fff">
    <p>This address has moved. The page is now <a href="${esc(target)}" style="color:#1f0f4d">${esc(name)}</a>.</p>
  </body>
</html>
`;
}
