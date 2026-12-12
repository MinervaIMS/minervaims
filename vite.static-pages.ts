import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { SITE_URL, absoluteUrl } from './src/lib/seo/site';
import { DIVISION_META, FUND_META, ROUTE_META } from './src/lib/seo/routes';
import { applyHeadTags, headTags, type HeadInput } from './src/lib/seo/head-tags';
import { ROUTE_SHARE_CARD, SHARE_ALIASES, reportShareCard, workspaceSharePages } from './src/lib/seo/share-cards';
import { eventShareHead, type ShareableEvent } from './src/lib/event-share';
import { formShareHead, type ShareableForm } from './src/lib/form-share';
import { HIDEABLE_PAGES } from './src/lib/hideable-pages';
import {
  breadcrumbSchema, fundDatasetSchema, fundSchema, graph, reportListSchema, reportSchema, type JsonLd,
} from './src/lib/seo/structured-data';
import {
  isPublicReport, relatedReports, reportMetaDescription, reportPath, reportShareDescription, toListItem, type PublicReport,
} from './src/lib/reports-public';
import { SOCIETY } from './src/lib/report-meta';
import {
  RECORD_FUNDS, VIRTUAL_PORTFOLIO_STATEMENT, fundCsv, fundRecordShown, isFundsSnapshot, type FundsSnapshot,
} from './src/lib/fund-record';
import { isTrackRecordData, type TrackRecordData } from './src/lib/track-record';
import { KEY_NUMBERS_ELEMENT_ID, isKeyNumbersSnapshot, type KeyNumbersSnapshot } from './src/lib/key-numbers';
import { TRACK_PAGE_TITLE, allTrackFigures, trackAsOf, trackDatasetJsonLd, trackFigures } from './src/lib/track-record-page';
import { DIVISION_CONTENT, FUND_CONTENT, type ContentDivision, type ContentFund } from './src/lib/public-content';
import {
  archiveBody, divisionBody, esc, fileIdRedirectScript, frame, fundBody, llmsFullText, reportBody, trackRecordBody,
  type StaticDivisionPage,
} from './src/lib/static/render';
import { PAGE_DATA_ELEMENT_ID, QUIET_STATIC_CSS, STATIC_STYLE_ELEMENT_ID, pageDataKey } from './src/lib/page-data';
import { alumniFirmNames } from './src/lib/alumni-careers';
import {
  aboutBody, alumniBody, companyRelationsBody, contactsBody, eventsBody, homeBody, joinBody, membersBody,
  partnershipsBody, readingsBody, retiredPage, statuteBody,
  type StaticBoardMember, type StaticEvent, type StaticFaq, type StaticHistoryRow, type StaticPartner, type StaticReading,
} from './src/lib/static/pages';
import { llmsText } from './src/lib/static/llms';
import { CONTENT_UPDATED } from './src/lib/pages-content';
import { faqSchema } from './src/lib/seo/structured-data';

// =====================================================================
// THE PAGES WORTH CITING, AS REAL HTML (Step 93).
// ---------------------------------------------------------------------
// Part of the ordinary `vite build` Lovable runs on Publish, like the key
// numbers (vite.key-numbers.ts). It reads the published records once,
// with the public key, through the same database functions the site
// reads, and writes:
//
//   archive/<address>/index.html    one per published report
//   archive/index.html              the archive, and the redirect of old
//                                   "/archive?fileId=" links
//   funds/<fund>/index.html         the four funds
//   divisions/<division>/index.html the five divisions
//   track-record/index.html
//   index.html (the homepage), about/, people/alumni/, people/members/,
//   join/, events/, partnerships/, company-relations/, readings/,
//   statute/, contacts/               since Step 133: each with the page's
//                                   own words in its HTML, kept out of
//                                   sight while the app draws (the quiet
//                                   copy, lib/page-data.ts)
//   numbers/, people/, members/...  since Step 133: a small page that
//                                   sends the reader on (a retired address)
//   llms.txt                        since Step 133: written here, from the
//                                   pages' own words (lib/static/llms.ts)
//   data/funds.json, data/funds-<fund>.csv
//   llms-full.txt                   every report, as plain text
//   sitemap.xml                     every page, with its real last change
//
// and, since Step 109, THE LINK PREVIEWS: every other public address
// (about/index.html, join/index.html, events/index.html...), each public
// event's registration page and its short link (events/<id>/register,
// e/<code>), each published form and its short link (forms/<id>,
// f/<code>) and each workspace page, as the app's own index.html with
// only that page's head: its title, its description and its sharing card
// (lib/seo/head-tags.ts, the function the app's Seo component uses), so a
// link pasted into WhatsApp, LinkedIn or iMessage shows the page it opens
// rather than the homepage. Nothing in their body changes: the app starts
// exactly as it does at any address.
//
// Each page is the app's own index.html with the page's title, its
// description, its canonical address and its structured data in <head>,
// the page itself as HTML in <body>, and the data the app needs to draw
// the same page (lib/page-data.ts). The host serves /x from x/index.html,
// so a crawler that does not run JavaScript reads the page; a person sees
// it until the app has drawn the same page over it.
//
// THE BUILD NEVER FAILS BECAUSE OF DATA. Anything that cannot be read in
// time is simply not written, and that page stays what it was: the app,
// reading its data live.
// =====================================================================

const TIMEOUT_MS = 15000;

interface Env { url: string; anonKey: string; root: string }

interface Data {
  /** The events a visitor can read, recent and to come (website_events). */
  events: ShareableEvent[] | null;
  /** Their short codes, by event id (public_event_share_codes). */
  eventCodes: Map<string, string>;
  /** The published forms, with their short codes (public_form_share_links). */
  forms: (ShareableForm & { short_code: string | null })[] | null;
  reports: PublicReport[] | null;
  funds: FundsSnapshot | null;
  track: TrackRecordData | null;
  divisions: Record<string, StaticDivisionPage & { updated_at?: string }> | null;
  hidden: Set<string>;
  // Step 133: what the eleven other public pages read.
  history: StaticHistoryRow[] | null;
  board: StaticBoardMember[] | null;
  siteEvents: StaticEvent[] | null;
  faqs: StaticFaq[] | null;
  partners: StaticPartner[] | null;
  readings: (StaticReading & { created_at?: string | null })[] | null;
  alumniDirectory: { total: number; shown: number } | null;
}

// =====================================================================
// A COLD DATABASE IS ASKED AGAIN (Step 93B).
// ---------------------------------------------------------------------
// The first build after Step 93 went live wrote no report pages: the
// public_reports call ran into the statement timeout on a cold database
// and the build, seeing no answer, wrote nothing. A server error, a
// timeout, a rate limit or a dropped connection is now asked again,
// twice, after 2 and 6 seconds; a clear refusal (401, 404...) is not.
// =====================================================================
const RETRY_WAITS_MS = [2000, 6000];

async function callOnce(env: Env, pathPart: string, init?: RequestInit): Promise<{ data: unknown; retry: boolean }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${env.url.replace(/\/$/, '')}${pathPart}`, {
      ...init,
      headers: { apikey: env.anonKey, Authorization: `Bearer ${env.anonKey}`, 'Content-Type': 'application/json' },
      signal: ctrl.signal,
    });
    if (!res.ok) return { data: null, retry: res.status >= 500 || res.status === 408 || res.status === 429 };
    return { data: (await res.json()) as unknown, retry: false };
  } catch {
    return { data: null, retry: true };
  } finally {
    clearTimeout(timer);
  }
}

async function call(env: Env, pathPart: string, init?: RequestInit): Promise<unknown> {
  if (!env.url || !env.anonKey) return null;
  let r = await callOnce(env, pathPart, init);
  for (const wait of RETRY_WAITS_MS) {
    if (!r.retry) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
    r = await callOnce(env, pathPart, init);
  }
  return r.data;
}

const rpc = (env: Env, fn: string) => call(env, `/rest/v1/rpc/${fn}`, { method: 'POST', body: '{}' });

/** How far back an event's registration link keeps its own preview. */
const EVENT_PREVIEW_DAYS = 60;

async function readData(env: Env): Promise<Data> {
  const since = new Date(Date.now() - EVENT_PREVIEW_DAYS * 86400000).toISOString().slice(0, 10);
  const [reports, funds, track, divisions, visibility, events, codes, forms, alumniDirectory,
    history, board, siteEvents, faqs, partners, readings] = await Promise.all([
    rpc(env, 'public_reports'),
    rpc(env, 'public_fund_track_records'),
    rpc(env, 'public_track_record'),
    call(env, '/rest/v1/division_pages?select=division,standards,review,tools,updated_at'),
    call(env, '/rest/v1/page_visibility?select=page_key,is_hidden'),
    // An alumni call's date is not public, so the view gives none: those
    // are taken while their registration is open.
    call(env, `/rest/v1/website_events?select=id,title,event_type,date,start_at,end_at,place,online,description&or=(date.gte.${since},and(date.is.null,registration_enabled.is.true))`),
    rpc(env, 'public_event_share_codes'),
    rpc(env, 'public_form_share_links'),
    rpc(env, 'public_alumni_directory'),
    // Step 133: the public records the other pages show, read as the pages
    // read them (the same tables, views and functions, with the public key).
    call(env, '/rest/v1/history_events?select=year,title,description,href,is_active,updated_at&order=year.asc'),
    call(env, '/rest/v1/team_members?select=name,surname,position,is_board&is_board=is.true'),
    call(env, '/rest/v1/website_events?select=id,title,date,is_past,place,online,moderator,guest,description,event_type,listing_order,poster_url&show_on_website=is.true&order=listing_order.asc'),
    call(env, '/rest/v1/join_faqs?select=group_label,group_order,sort_order,question,answer&is_published=is.true&order=group_order.asc,sort_order.asc'),
    rpc(env, 'public_partnerships'),
    call(env, '/rest/v1/readings?select=title,author,description,reading_type,publication_year,display_order,created_at&order=display_order.asc'),
  ]);
  const list = <T,>(v: unknown, ok: (x: T) => boolean): T[] | null => (Array.isArray(v) ? (v as T[]).filter((x) => !!x && ok(x)) : null);
  const text = (v: unknown) => typeof v === 'string' && !!v.trim();
  const dir = alumniDirectory as { total?: unknown; rows?: unknown } | null;
  const codeRows = Array.isArray(codes) ? (codes as { id?: unknown; short_code?: unknown }[]) : [];
  return {
    events: Array.isArray(events)
      ? (events as ShareableEvent[]).filter((e) => !!e && typeof e.id === 'string' && /^[0-9a-f-]{36}$/i.test(e.id) && typeof e.title === 'string' && !!e.title.trim())
      : null,
    forms: Array.isArray(forms)
      ? (forms as (ShareableForm & { short_code: string | null })[]).filter((f) => !!f && typeof f.id === 'string' && /^[0-9a-f-]{36}$/i.test(f.id) && typeof f.title === 'string' && !!f.title.trim())
      : null,
    eventCodes: new Map(codeRows
      .filter((r) => typeof r.id === 'string' && typeof r.short_code === 'string' && /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/.test(r.short_code))
      .map((r) => [r.id as string, r.short_code as string])),
    reports: Array.isArray(reports) ? reports.filter(isPublicReport) : null,
    funds: isFundsSnapshot(funds) ? funds : null,
    // Step 112: the firms where alumni work travel with the track record, so
    // its static copy and the page's first frame name them.
    track: isTrackRecordData(track)
      ? { ...track, alumni_firms: alumniFirmNames((alumniDirectory as { companies?: unknown } | null)?.companies) }
      : null,
    divisions: Array.isArray(divisions)
      ? Object.fromEntries((divisions as (StaticDivisionPage & { division: string })[]).map((d) => [d.division, d]))
      : null,
    hidden: new Set(Array.isArray(visibility)
      ? (visibility as { page_key: string; is_hidden: boolean }[]).filter((v) => v.is_hidden).map((v) => v.page_key)
      : []),
    history: list<StaticHistoryRow>(history, (r) => typeof r.year === 'number'),
    board: list<StaticBoardMember>(board, (m) => text(m.name) && text(m.surname) && text(m.position)),
    siteEvents: list<StaticEvent>(siteEvents, (e) => text(e.title)),
    faqs: list<StaticFaq>(faqs, (f) => text(f.question) && text(f.answer)),
    partners: Array.isArray(partners)
      ? (partners as StaticPartner[]).filter((x) => !!x && text(x.name)).map((x) => ({ ...x, reports: Array.isArray(x.reports) ? x.reports : [], events: Array.isArray(x.events) ? x.events : [] }))
      : null,
    readings: list<StaticReading>(readings, (r) => text(r.title) && text(r.author)),
    alumniDirectory: dir && typeof dir.total === 'number' && Array.isArray(dir.rows) ? { total: dir.total, shown: dir.rows.length } : null,
  };
}

/**
 * The key figures the app itself will read on this page: the copy
 * vite.key-numbers.ts embedded in index.html. The static track record is
 * built from the same copy, so its figures are the app's to the digit.
 */
function embeddedKeyNumbers(html: string): KeyNumbersSnapshot | null {
  const m = new RegExp(`<script type="application/json" id="${KEY_NUMBERS_ELEMENT_ID}">([\\s\\S]*?)</script>`).exec(html);
  if (!m) return null;
  try {
    const v = JSON.parse(m[1]) as unknown;
    return isKeyNumbersSnapshot(v) ? v : null;
  } catch {
    return null;
  }
}

/** JSON that is safe inside a <script> element. */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c')
  .split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029');

interface PageSpec {
  path: string;
  title: string;
  description: string;
  socialTitle?: string;
  socialDescription?: string;
  /** The sharing picture (lib/seo/share-cards.ts); the address's own otherwise. */
  card?: string;
  breadcrumbs: { name: string; path: string }[];
  nodes: (JsonLd | null | undefined)[];
  dataKey: string;
  data: unknown;
  body: string;
  head?: string;
}

/** The app's index.html, made into one page (see the comment at the top). */
function pageHtml(base: string, p: PageSpec): string {
  const trail = [{ name: 'Home', path: '/' }, ...p.breadcrumbs];
  const ld = graph([breadcrumbSchema(trail), ...p.nodes]);
  // The head: the very tags the app's Seo component writes (Step 109).
  let html = applyHeadTags(base, headTags({
    path: p.path, title: p.title, description: p.description,
    socialTitle: p.socialTitle, socialDescription: p.socialDescription, card: p.card,
  }));
  const head = [
    `<script type="application/ld+json" data-rh="true">${ld.replace(/</g, '\\u003c')}</script>`,
    `<script type="application/json" id="${PAGE_DATA_ELEMENT_ID}">${scriptJson({ key: p.dataKey, data: p.data })}</script>`,
    `<style id="${STATIC_STYLE_ELEMENT_ID}">#root{display:none}</style>`,
    p.head ?? '',
  ].filter(Boolean).join('\n    ');
  html = html.replace('</head>', `    ${head}\n  </head>`);
  // The site summary for readers without JavaScript is the page itself
  // here, so the generic one is left out.
  html = html.replace(/<noscript>[\s\S]*?<\/noscript>/, '');
  return html.replace('<div id="root">', `${frame(p.body, p.breadcrumbs)}\n    <div id="root">`);
}

/**
 * A page's link preview (Step 109): the app's index.html with that page's
 * head and nothing else changed. The page is drawn by the app, as at any
 * address; only what a chat app or a search engine reads before any
 * script runs is the page's own.
 */
const shellHtml = (base: string, input: HeadInput): string => applyHeadTags(base, headTags(input));

/**
 * A page with its own words in its HTML, kept out of sight while the app
 * draws (Step 133, lib/page-data.ts): the app's index.html with the page's
 * head, its structured data, the copy of the page before the app's root,
 * and the rule that hides that copy from a browser that runs JavaScript.
 * The app starts exactly as it does at any address; the generic summary
 * for readers without JavaScript is replaced by the page itself.
 */
function quietHtml(base: string, p: PageSpec): string {
  const trail = [{ name: 'Home', path: '/' }, ...p.breadcrumbs];
  const nodes = [p.breadcrumbs.length ? breadcrumbSchema(trail) : null, ...p.nodes].filter(Boolean);
  let html = applyHeadTags(base, headTags({ path: p.path, title: p.title, description: p.description, socialTitle: p.socialTitle, card: p.card }));
  const head = [
    nodes.length ? `<script type="application/ld+json" data-rh="true">${graph(nodes).replace(/</g, '\\u003c')}</script>` : '',
    `<script type="application/json" id="${PAGE_DATA_ELEMENT_ID}">${scriptJson({ key: p.dataKey, data: p.data })}</script>`,
    `<style id="${STATIC_STYLE_ELEMENT_ID}">${QUIET_STATIC_CSS}</style>`,
  ].filter(Boolean).join('\n    ');
  html = html.replace('</head>', `    ${head}\n  </head>`);
  html = html.replace(/<noscript>[\s\S]*?<\/noscript>/, '');
  return html.replace('<div id="root">', `${frame(p.body, p.breadcrumbs, true)}\n    <div id="root">`);
}

/** The head of a small page that sends the reader on: the tags of the page it opens. */
function retiredHead(input: HeadInput): string {
  const t = headTags(input);
  const e = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return [
    `    <title>${e(t.title)}</title>`,
    `    <meta name="description" content="${e(t.description)}" />`,
    `    <meta name="robots" content="${e(t.robots)}" />`,
    t.canonical ? `    <link rel="canonical" href="${e(t.canonical)}" />` : '',
    ...t.meta.map((m) => `    <meta ${m.attr}="${m.key}" content="${e(m.content)}" />`),
  ].filter(Boolean).join('\n');
}

/** The file the host serves for an address: /x/y from x/y/index.html. */
const fileFor = (p: string) => `${p.replace(/^\/+|\/+$/g, '')}/index.html`;

const day = (iso: string | null | undefined) => (iso ? String(iso).slice(0, 10) : '');
const latest = (...isos: (string | null | undefined)[]) => isos.map(day).filter(Boolean).sort().pop() ?? '';

/** Rows of the reports a page lists, in the shape the app's lists read. */
const asRows = (rs: PublicReport[]) => rs.map((r) => ({
  id: r.id, slug: r.slug, title: r.title, description: r.description, file_url: r.file_url, date: r.date, division: r.division, fund: r.fund,
}));

export function staticPagesPlugin(env: Env): Plugin {
  let data: Data | null = null;
  let builtAt = '';
  return {
    name: 'mims-static-pages',
    apply: 'build',
    enforce: 'post',
    async buildStart() {
      builtAt = new Date().toISOString();
      data = await readData(env);
      this.info?.(`static pages: ${data.reports ? `${data.reports.length} reports` : 'reports unavailable'}, `
        + `${data.funds ? 'funds' : 'funds unavailable'}, ${data.track ? 'track record' : 'track record unavailable'}`);
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const index = bundle['index.html'];
        if (!data || !index || index.type !== 'asset') return;
        const base = String(index.source);
        const d = data;
        const written = new Set<string>();
        const emit = (fileName: string, source: string) => { written.add(fileName); this.emitFile({ type: 'asset', fileName, source }); };
        const lastmod = new Map<string, string>();
        const reports = d.reports ?? [];
        const archiveHidden = d.hidden.has('archive');

        // ── Reports ─────────────────────────────────────────────────
        if (d.reports && !archiveHidden) {
          for (const r of reports) {
            const related = relatedReports(r, reports).map(toListItem);
            emit(`archive/${r.slug}/index.html`, pageHtml(base, {
              path: reportPath(r.slug),
              title: r.title,
              description: reportMetaDescription(r),
              socialDescription: reportShareDescription(r),
              card: reportShareCard(r.division),
              breadcrumbs: [{ name: 'Archive', path: '/archive' }, { name: r.title, path: reportPath(r.slug) }],
              nodes: [reportSchema(r, absoluteUrl(reportPath(r.slug)))],
              dataKey: `report:${r.slug}`,
              data: { report: r, related },
              body: reportBody(r, related, env.url, SITE_URL),
            }));
            lastmod.set(reportPath(r.slug), day(r.updated_at) || r.date);
          }
          const meta = ROUTE_META['/archive'];
          emit('archive/index.html', pageHtml(base, {
            path: '/archive',
            title: meta?.title ?? 'Archive',
            description: meta?.description ?? '',
            socialTitle: meta?.socialTitle,
            breadcrumbs: [{ name: meta?.title ?? 'Archive', path: '/archive' }],
            nodes: [reportListSchema(reports.slice(0, 40).map((f) => ({
              id: f.id, title: f.title, date: f.date, description: f.description, url: f.file_url, division: f.division,
            })), `Research published by ${SOCIETY}`)],
            dataKey: 'archive',
            data: null,
            body: archiveBody(reports),
            head: fileIdRedirectScript(reports),
          }));
          lastmod.set('/archive', latest(...reports.map((r) => r.updated_at)));
          emit('llms-full.txt', llmsFullText(reports, SITE_URL, builtAt, d.track?.alumni_firms ?? []));
        }

        // ── Funds ───────────────────────────────────────────────────
        if (d.funds) {
          const machine = {
            name: `${SOCIETY}: fund track records`,
            url: absoluteUrl('/track-record'),
            description: `${VIRTUAL_PORTFOLIO_STATEMENT} Only the monthly returns are typed; every other figure is computed from them by one function (public.fund_track_record): the year-to-date and inception-to-date returns compounded, the volatility as the sample standard deviation of monthly returns times the square root of twelve, the Sharpe ratio on the euro short-term rate (EONIA less 8.5 basis points before October 2019), the maximum drawdown of the compounded value, and beta and correlation to market indices over shared months.`,
            built_at: builtAt,
            computed_at: d.funds.computed_at,
            units: { returns: 'percent', volatility: 'percent a year', sharpe: 'ratio', beta: 'ratio', correlation: 'ratio' },
            funds: Object.fromEntries(RECORD_FUNDS.map((f) => {
              const e = d.funds!.funds[f];
              const shown = fundRecordShown(e);
              return [f, {
                name: FUND_CONTENT[f as ContentFund].title,
                url: absoluteUrl(`/funds/${f}`),
                status: e?.status ?? (f === 'dps' || f === 'pir' ? 'closed' : 'active'),
                csv: shown ? absoluteUrl(`/data/funds-${f}.csv`) : null,
                profile: e?.profile ?? null,
                record: shown ? e!.record : null,
              }];
            })),
          };
          emit('data/funds.json', `${JSON.stringify(machine, null, 2)}\n`);
          for (const f of RECORD_FUNDS) {
            const e = d.funds.funds[f];
            if (fundRecordShown(e)) emit(`data/funds-${f}.csv`, fundCsv(f, e!));
          }
          for (const f of RECORD_FUNDS) {
            if (d.hidden.has(`fund-${f}`)) continue;
            const e = d.funds.funds[f] ?? null;
            const c = FUND_CONTENT[f as ContentFund];
            const fundReports = reports.filter((r) => r.fund === f).slice(0, 9);
            emit(`funds/${f}/index.html`, pageHtml(base, {
              path: `/funds/${f}`,
              title: FUND_META[f]?.title ?? c.title,
              description: FUND_META[f]?.description ?? c.subtitle,
              socialTitle: c.title,
              breadcrumbs: [{ name: 'About', path: '/about' }, { name: c.title, path: `/funds/${f}` }],
              nodes: [fundSchema(f), e && fundRecordShown(e) ? fundDatasetSchema(f, e, c.title) : null],
              dataKey: `fund:${f}`,
              data: { entry: e, reports: asRows(fundReports) },
              body: fundBody(f as ContentFund, e, fundReports),
            }));
            lastmod.set(`/funds/${f}`, latest(d.funds.updated_at, ...fundReports.map((r) => r.updated_at)));
          }
        }

        // ── Divisions ───────────────────────────────────────────────
        if (d.reports && d.divisions) {
          for (const dv of Object.keys(DIVISION_CONTENT) as ContentDivision[]) {
            if (d.hidden.has(`division-${dv}`)) continue;
            const page = d.divisions[dv] ?? null;
            const c = DIVISION_CONTENT[dv];
            const divReports = reports.filter((r) => r.division === dv).slice(0, 9);
            emit(`divisions/${dv}/index.html`, pageHtml(base, {
              path: `/divisions/${dv}`,
              title: DIVISION_META[dv]?.title ?? c.title,
              description: DIVISION_META[dv]?.description ?? c.subtitle,
              socialTitle: c.title,
              breadcrumbs: [{ name: 'About', path: '/about' }, { name: c.title, path: `/divisions/${dv}` }],
              nodes: [],
              dataKey: `division:${dv}`,
              data: {
                reports: asRows(divReports),
                page: page ? { division: dv, standards: page.standards, review: page.review, tools: page.tools } : null,
              },
              body: divisionBody(dv, page, divReports),
            }));
            lastmod.set(`/divisions/${dv}`, latest(page?.updated_at, ...divReports.map((r) => r.updated_at)));
          }
        }

        // ── The track record ────────────────────────────────────────
        if (d.track) {
          const meta = ROUTE_META['/track-record'];
          const snap = embeddedKeyNumbers(base);
          const figures = trackFigures(snap);
          emit('track-record/index.html', pageHtml(base, {
            path: '/track-record',
            title: meta?.title ?? TRACK_PAGE_TITLE,
            description: meta?.description ?? '',
            breadcrumbs: [{ name: 'About', path: '/about' }, { name: TRACK_PAGE_TITLE, path: '/track-record' }],
            nodes: [trackDatasetJsonLd(allTrackFigures(figures), trackAsOf(figures))],
            dataKey: 'track-record',
            data: d.track,
            body: trackRecordBody(d.track, snap),
          }));
          lastmod.set('/track-record', day(d.track.last_updated));
        }

        // ── Step 133: the other public pages, each with its own words ──
        // Written from the words the pages read and the public records they
        // read, and kept out of sight while the app draws (quietHtml). A
        // page hidden in Website > Pages gets none, as it shows nothing.
        const numbers = embeddedKeyNumbers(base);
        const today = builtAt.slice(0, 10);
        const quietPages: string[] = [];
        const quiet = (pathName: string, hideKey: string | null, dataKey: string, body: string, changed: string, extra: { data?: unknown; nodes?: (JsonLd | null | undefined)[] } = {}) => {
          const meta = ROUTE_META[pathName];
          if (!meta || meta.noindex || (hideKey && d.hidden.has(hideKey))) return;
          emit(fileFor(pathName), quietHtml(base, {
            path: pathName, title: meta.title, description: meta.description, socialTitle: meta.socialTitle,
            breadcrumbs: [{ name: meta.title, path: pathName }], nodes: extra.nodes ?? [],
            dataKey, data: extra.data ?? null, body,
          }));
          lastmod.set(pathName, changed);
          quietPages.push(pathName);
        };
        const careers = d.track ? { alumni_areas: d.track.alumni_areas ?? [], alumni_without_area: d.track.alumni_without_area ?? 0 } : null;
        // The alumni calls the page's carousel shows: the five most recent with a poster, by title.
        const calls = (d.siteEvents ?? []).filter((e) => e.event_type === 'alumni_call' && !!(e as { poster_url?: string | null }).poster_url).slice(0, 5).map((e) => e.title);
        const heldDays = (d.siteEvents ?? []).map((e) => day(e.date)).filter((x) => x && x <= today);
        quiet('/about', 'about', pageDataKey.about(), aboutBody(numbers, d.history), latest(CONTENT_UPDATED, ...(d.history ?? []).map((h) => h.updated_at)));
        quiet('/people/alumni', 'alumni', pageDataKey.alumni(), alumniBody(numbers, careers, d.alumniDirectory, calls), latest(CONTENT_UPDATED, d.track?.last_updated), { data: { careers } });
        quiet('/people/members', 'team', pageDataKey.members(), membersBody(numbers, d.board), CONTENT_UPDATED);
        quiet('/join', 'join', pageDataKey.join(), joinBody(numbers, d.faqs), CONTENT_UPDATED, { nodes: [faqSchema((d.faqs ?? []).map((f) => ({ question: f.question, answer: f.answer })))] });
        quiet('/events', 'events', pageDataKey.events(), eventsBody(numbers, d.siteEvents), latest(CONTENT_UPDATED, ...heldDays));
        quiet('/partnerships', 'partners', pageDataKey.partnerships(), partnershipsBody(d.partners), CONTENT_UPDATED);
        quiet('/company-relations', 'partnerships', pageDataKey.companyRelations(), companyRelationsBody(numbers), CONTENT_UPDATED);
        quiet('/readings', 'readings', pageDataKey.readings(), readingsBody(numbers, d.readings), latest(CONTENT_UPDATED, ...(d.readings ?? []).map((r) => r.created_at)));
        quiet('/statute', 'statute', pageDataKey.statute(), statuteBody(), CONTENT_UPDATED);
        quiet('/contacts', 'contacts', pageDataKey.contacts(), contactsBody(numbers), CONTENT_UPDATED);

        // The homepage: the same, written into index.html itself, which the
        // host also serves at an address it has no file for. Its first screen
        // stays vite.prerender.ts's, drawn into the page after this.
        const home = ROUTE_META['/'];
        let homeWritten = false;
        if (home) {
          const homeHtml = quietHtml(base, {
            path: '/', title: home.title, description: home.description, socialTitle: home.socialTitle,
            breadcrumbs: [], nodes: [], dataKey: pageDataKey.home(), data: null,
            body: homeBody(numbers, reports),
          });
          // The homepage's own head is index.html's, untouched (its tags are
          // the app's already): only the copy, its rule and its data are added.
          if (homeHtml.includes('<div id="mims-static"')) {
            index.source = homeHtml;
            homeWritten = true;
            lastmod.set('/', latest(CONTENT_UPDATED, ...reports.slice(0, 12).map((r) => r.updated_at)));
          }
        }

        // What the Society is, for assistants: from the same words (llms.ts).
        emit('llms.txt', llmsText(numbers, builtAt, d.faqs));

        // ── The link previews (Step 109) ────────────────────────────
        // Every public address not already written above gets its own head,
        // so a link to it shared in a chat shows that page. A page hidden
        // from the website (Website > Pages) gets none: its link shows the
        // homepage's card, as the page itself shows nothing.
        const hiddenPath = new Set(HIDEABLE_PAGES.filter((h) => d.hidden.has(h.key)).map((h) => h.path));
        let shells = 0;
        const shell = (address: string, input: HeadInput) => {
          const file = fileFor(address);
          if (written.has(file)) return;
          emit(file, shellHtml(base, input));
          shells += 1;
        };
        const routeHead = (path: string): HeadInput | null => {
          const meta = ROUTE_META[path];
          if (!meta || meta.noindex || hiddenPath.has(path)) return null;
          return { path, title: meta.title, description: meta.description, socialTitle: meta.socialTitle };
        };
        for (const path of Object.keys(ROUTE_SHARE_CARD)) {
          if (path === '/') continue; // index.html itself
          const h = routeHead(path);
          if (h) shell(path, h);
        }
        // An address that was retired (Step 133): a small page that sends
        // the reader on, with the card of the page it opens.
        let retired = 0;
        for (const [alias, target] of Object.entries(SHARE_ALIASES)) {
          const h = routeHead(target);
          if (!h || written.has(fileFor(alias))) continue;
          emit(fileFor(alias), retiredPage(retiredHead(h), target, ROUTE_META[target].title));
          retired += 1;
        }
        // A fund or a division whose data could not be read still shares as itself.
        for (const f of RECORD_FUNDS) {
          if (d.hidden.has(`fund-${f}`) || !FUND_META[f]) continue;
          shell(`/funds/${f}`, { path: `/funds/${f}`, title: FUND_META[f].title, description: FUND_META[f].description, socialTitle: FUND_CONTENT[f as ContentFund].title });
        }
        for (const dv of Object.keys(DIVISION_CONTENT) as ContentDivision[]) {
          if (d.hidden.has(`division-${dv}`) || !DIVISION_META[dv]) continue;
          shell(`/divisions/${dv}`, { path: `/divisions/${dv}`, title: DIVISION_META[dv].title, description: DIVISION_META[dv].description, socialTitle: DIVISION_CONTENT[dv].title });
        }
        // Each public event's registration, at its own address and at its
        // short link, with the event's own title, line and picture.
        let eventPreviews = 0;
        // Step 124: the report counts the short-link pages written. A code of
        // an event whose registration is closed has no card of its own: its
        // link is opened by the app (short_link_target), as before.
        let eventShortLinks = 0;
        for (const e of d.events ?? []) {
          const h = eventShareHead(e);
          shell(h.path, h);
          const code = d.eventCodes.get(e.id);
          if (code) { shell(`/e/${code}`, h); eventShortLinks += 1; }
          eventPreviews += 1;
        }
        // Each published form, by its own title, at its address and its
        // short link (the President's choice: the page shows the title to
        // anybody holding the link already).
        let formPreviews = 0;
        for (const f of d.forms ?? []) {
          const h = formShareHead(f);
          shell(h.path, h);
          if (f.short_code && /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/.test(f.short_code)) shell(`/f/${f.short_code}`, h);
          formPreviews += 1;
        }
        // The workspace: behind sign-in and never indexed, but a link
        // passed between members still says which page it opens.
        for (const w of workspaceSharePages()) {
          shell(w.path, { path: w.path, title: w.title, documentTitle: w.documentTitle, description: w.description, card: w.card, noindex: true });
        }

        // ── The sitemap: every page, with its real last change ──────
        try {
          const xml = readFileSync(path.join(env.root, 'public/sitemap.xml'), 'utf8');
          const entries = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]*)<\/lastmod>\s*<changefreq>([^<]*)<\/changefreq>\s*<priority>([^<]*)<\/priority>\s*<\/url>/g)]
            .map((m) => ({ loc: m[1], lastmod: m[2], changefreq: m[3], priority: m[4] }))
            // Step 133: a page hidden in Website > Pages shows nothing, so the
            // sitemap does not send anybody to it.
            .filter((e) => !hiddenPath.has(e.loc.replace(SITE_URL, '') || '/'));
          if (entries.length >= 15) {
            const pathOf = (loc: string) => loc.replace(SITE_URL, '') || '/';
            const seen = new Set(entries.map((e) => pathOf(e.loc)));
            for (const e of entries) {
              const lm = lastmod.get(pathOf(e.loc));
              if (lm) e.lastmod = lm;
            }
            if (!seen.has('/track-record') && lastmod.has('/track-record')) {
              entries.push({ loc: absoluteUrl('/track-record'), lastmod: lastmod.get('/track-record')!, changefreq: 'weekly', priority: '0.8' });
            }
            if (d.reports && !archiveHidden) {
              for (const r of reports) {
                entries.push({ loc: absoluteUrl(reportPath(r.slug)), lastmod: lastmod.get(reportPath(r.slug)) ?? r.date, changefreq: 'yearly', priority: '0.6' });
              }
            }
            const body = entries.map((e) => `  <url>\n    <loc>${esc(e.loc)}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`).join('\n');
            emit('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<!--\n  Written by the build (vite.static-pages.ts) from public/sitemap.xml and the\n  published records: every report's page, and each page's real last change.\n-->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
          }
        } catch {
          // public/sitemap.xml stays as it is.
        }

        // When the build ran, and what each page could be written from.
        emit('static-pages.json', `${JSON.stringify({
          built_at: builtAt,
          reports: d.reports && !archiveHidden ? reports.length : 0,
          funds: d.funds ? RECORD_FUNDS.filter((f) => !d.hidden.has(`fund-${f}`)).length : 0,
          divisions: d.reports && d.divisions ? Object.keys(DIVISION_CONTENT).filter((x) => !d.hidden.has(`division-${x}`)).length : 0,
          track_record: !!d.track,
          link_previews: shells,
          quiet_pages: quietPages,
          home_page: homeWritten,
          retired_addresses: retired,
          event_previews: d.events ? eventPreviews : null,
          event_short_links: eventShortLinks,
          form_previews: d.forms ? formPreviews : null,
          hidden: [...d.hidden],
        }, null, 2)}\n`);
      },
    },
  };
}
