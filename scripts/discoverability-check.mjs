#!/usr/bin/env node
// =====================================================================
// WHAT EACH PUBLIC ADDRESS GIVES ITS READERS (Step 133).
// ---------------------------------------------------------------------
// Search engines and assistants describe Minerva from what its addresses
// hand them. Many of them do not run JavaScript: they read the HTML the
// server sends and nothing else. This script records, for every public
// address worth citing, what such a reader gets, what a browser draws,
// and whether the two agree, so that a page that has gone back to a
// generic body is noticed the day it happens and not when an assistant
// repeats it.
//
// RUN BY HAND, AFTER EVERY PUBLICATION. It is not a test and is never run
// by the test suite: it reads the live website.
//
//   node scripts/discoverability-check.mjs
//       the live site, as a reader without JavaScript
//   node scripts/discoverability-check.mjs --rendered
//       and as a browser draws it (needs Playwright: npx playwright install chromium)
//   node scripts/discoverability-check.mjs --out check.json --md check.md
//       keep the record (keep it outside the repository)
//   node scripts/discoverability-check.mjs --compare earlier.json
//       say what changed since an earlier record
//   node scripts/discoverability-check.mjs --origin http://localhost:4173
//       a build served locally (npm run build, npm run preview)
//   node scripts/discoverability-check.mjs --strict
//       end with an error if a page that should carry its own content does not
//
// It asks each address once, as any visitor would, sends nothing and
// signs in nowhere. Behind a proxy, Node needs NODE_USE_ENV_PROXY=1.
// =====================================================================

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name, fallback = '') => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};

const ORIGIN = value('origin', 'https://minervaims.org').replace(/\/+$/, '');
const LIVE = /^https:\/\/minervaims\.org$/.test(ORIGIN);
const UA = 'Mozilla/5.0 (compatible; minervaims-discoverability-check)';
const TIMEOUT_MS = 40000;
/** An address nobody has ever published: what the site answers when there is no page. */
const UNKNOWN = '/discoverability-check-unknown-address';

/** The pages that must carry their own content in the HTML. */
const PAGES = [
  '/', '/about', '/people/alumni', '/people/members', '/join', '/events', '/track-record', '/archive',
  '/statute', '/partnerships', '/company-relations', '/readings', '/contacts',
];
const DIVISIONS = ['equity', 'investment', 'macro', 'portfolio', 'quant'].map((d) => `/divisions/${d}`);
const FUNDS = ['long-short', 'multi-asset', 'dps', 'pir'].map((f) => `/funds/${f}`);
/** One report that must always be there, and two more taken from the sitemap. */
const FIXED_REPORT = '/archive/trade-ideas-may-2025';
/** Addresses that were retired: each must lead to its page, never show a generic body. */
const RETIRED = { '/numbers': '/track-record', '/people': '/people/members', '/members': '/people/members', '/members/team': '/people/members', '/members/alumni': '/people/alumni' };
/** The files machines read. */
const FILES = ['/llms.txt', '/llms-full.txt', '/sitemap.xml', '/robots.txt', '/data/key-numbers.json', '/data/funds.json'];
/** Other spellings of the site's address: each must end at https://minervaims.org. */
const VARIANTS = LIVE ? [
  'https://www.minervaims.org/about', 'http://minervaims.org/about', 'https://minervaims.it/about',
  'http://www.minervaims.it/', 'https://minervaims.org/about/', 'https://minervaims.org/track-record/',
] : [];

// ── Reading an address as it is sent ─────────────────────────────────

async function ask(url) {
  const hops = [];
  let at = url;
  for (let i = 0; i < 8; i += 1) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(at, { redirect: 'manual', headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, signal: ctrl.signal });
      const location = res.headers.get('location');
      hops.push({ url: at, status: res.status, location: location ?? null });
      if (res.status >= 300 && res.status < 400 && location) { at = new URL(location, at).href; continue; }
      const body = await res.text();
      const keep = ['content-type', 'cache-control', 'x-robots-tag', 'last-modified', 'etag', 'content-language'];
      const headers = Object.fromEntries(keep.map((k) => [k, res.headers.get(k)]).filter(([, v]) => v));
      return { hops, final_url: at, status: res.status, headers, body };
    } catch (error) {
      hops.push({ url: at, status: 0, location: null, error: String(error?.cause?.code ?? error?.message ?? error) });
      return { hops, final_url: at, status: 0, headers: {}, body: '' };
    } finally {
      clearTimeout(timer);
    }
  }
  return { hops, final_url: at, status: 0, headers: {}, body: '' };
}

// ── Reading HTML without running it ──────────────────────────────────

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', middot: '·', euro: '€' };
const decode = (s) => String(s ?? '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
const squash = (s) => s.replace(/\s+/g, ' ').trim();
const first = (html, re) => { const m = re.exec(html); return m ? squash(decode(m[1])) : ''; };
const attr = (tag, name) => { const m = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag); return m ? decode(m[1]) : ''; };
const tagWith = (html, tagName, test) => (html.match(new RegExp(`<${tagName}\\b[^>]*>`, 'gi')) ?? []).find(test) ?? '';

/**
 * The text a reader without JavaScript is given: the body, without scripts,
 * styles and templates (no browser draws a template), with what a
 * <noscript> holds, since that is exactly what such a reader is shown.
 * One piece per block of text (a heading, a paragraph, a list item, a cell).
 */
function pieces(html) {
  let b = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|template|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(b);
  b = body ? body[1] : b;
  b = b.replace(/<\/?noscript[^>]*>/gi, '\n');
  b = b.replace(/<\/?(h[1-6]|p|li|dt|dd|td|th|tr|div|section|article|header|footer|main|nav|ul|ol|dl|table|caption|br|blockquote|figcaption|summary|details|aside)\b[^>]*>/gi, '\n');
  b = decode(b.replace(/<[^>]+>/g, ' '));
  return b.split('\n').map(squash).filter(Boolean);
}

/** The same piece whatever its capitals, quotes and spaces. */
const norm = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^a-z0-9%€+.,'" -]/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s) => (s.match(/\S+/g) ?? []).length;
const sha = (s) => createHash('sha1').update(s).digest('hex').slice(0, 10);

function readHead(html) {
  const robots = tagWith(html, 'meta', (t) => /name\s*=\s*"robots"/i.test(t));
  const description = tagWith(html, 'meta', (t) => /name\s*=\s*"description"/i.test(t));
  const canonical = tagWith(html, 'link', (t) => /rel\s*=\s*"canonical"/i.test(t));
  const refresh = tagWith(html, 'meta', (t) => /http-equiv\s*=\s*"refresh"/i.test(t));
  const types = new Set();
  for (const m of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (v) => {
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v === 'object') { if (typeof v['@type'] === 'string') types.add(v['@type']); Object.values(v).forEach(walk); }
      };
      walk(JSON.parse(m[1]));
    } catch { types.add('(unreadable)'); }
  }
  return {
    title: first(html, /<title[^>]*>([\s\S]*?)<\/title>/i),
    description: attr(description, 'content'),
    canonical: attr(canonical, 'href'),
    robots: attr(robots, 'content'),
    refresh: attr(refresh, 'content'),
    h1: first(html.replace(/<template\b[\s\S]*?<\/template>/gi, ' '), /<h1[^>]*>([\s\S]*?)<\/h1>/i).replace(/<[^>]+>/g, ''),
    json_ld_types: [...types].sort(),
    static_block: /<div id="mims-static"/.test(html),
    noscript_words: words(squash(decode((/<noscript>([\s\S]*?)<\/noscript>/i.exec(html)?.[1] ?? '').replace(/<[^>]+>/g, ' ')))),
  };
}

// ── One address ──────────────────────────────────────────────────────

const absolute = (address) => (/^https?:\/\//.test(address) ? address : `${ORIGIN}${address}`);
const short = (url) => url.replace(ORIGIN, '') || '/';

/** Own content, the shell, a page that only sends the reader on, or nothing. */
function verdict(rec, control, home) {
  if (rec.status === 0) return 'no answer';
  if (rec.status >= 400) return `not found (${rec.status})`;
  if (!rec.pieces) return 'a file';
  if (/^\s*0\s*;/.test(rec.refresh ?? '') || /^\s*0\s*$/.test(rec.refresh ?? '')) return 'sends the reader on';
  const known = new Set((control?.pieces ?? []).map(norm));
  const own = rec.pieces.filter((x) => !known.has(norm(x)));
  rec.own_words = words(own.join(' '));
  // The host answers an address it has no file for with the homepage's own
  // document. So the homepage is judged by itself (its copy of the page is
  // in its HTML, or it is not), and the unknown address by what it was given.
  if (rec === control) return home && rec.text_sha === home.text_sha ? "the homepage's document" : 'the shell';
  if (rec.address === '/') return rec.static_block && rec.text_words >= 150 ? 'its own content' : 'the shell';
  // Any other page is its own when most of what it says is said nowhere in that document.
  return rec.own_words >= 60 && rec.own_words >= rec.text_words * 0.3 ? 'its own content' : 'the shell';
}

// ── The same address in a browser ────────────────────────────────────

async function openBrowser() {
  let playwright;
  try { playwright = await import('playwright'); } catch {
    // A Playwright installed for the whole machine is found the older way.
    try { playwright = createRequire(import.meta.url)('playwright'); } catch { return null; }
  }
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  return playwright.chromium.launch(proxy && !/localhost|127\.0\.0\.1/.test(ORIGIN) ? { proxy: { server: proxy } } : {});
}

/** Everything a page says once its folded parts, its later pages and its other language have been opened. */
async function openEverything(page) {
  const main = '#main-content';
  const text = () => page.evaluate((sel) => (document.querySelector(sel)?.textContent ?? '').replace(/\s+/g, ' ').trim(), main);
  let all = '';
  // One press at a time, read after each: a set of questions keeps one
  // answer open, so pressing them all at once would leave only the last.
  // A button that opens a menu or a list of choices is not a folded part.
  const unfold = async () => {
    const count = await page.evaluate((sel) => {
      const area = document.querySelector(sel);
      if (!area) return 0;
      for (const d of area.querySelectorAll('details:not([open])')) d.open = true;
      return area.querySelectorAll('button[aria-expanded]').length;
    }, main);
    for (let i = 0; i < Math.min(count, 150); i += 1) {
      const pressed = await page.evaluate(([sel, n]) => {
        const b = document.querySelector(sel)?.querySelectorAll('button[aria-expanded]')[n];
        if (!b || b.getAttribute('aria-expanded') !== 'false' || b.hasAttribute('aria-haspopup') || b.getAttribute('role') === 'combobox') return false;
        b.click();
        return true;
      }, [main, i]);
      if (pressed) { await page.waitForTimeout(120); all += ` ${await text()}`; }
    }
  };
  const collect = async () => { all += ` ${await text()}`; await unfold(); await page.waitForTimeout(150); all += ` ${await text()}`; };
  await collect();
  // The later pages of a list (the archive, the past events).
  for (let i = 0; i < 40; i += 1) {
    const went = await page.evaluate((sel) => {
      const next = document.querySelector(sel)?.querySelector('[aria-label="Go to next page"]');
      // The control stays on its last page, switched off by this one class.
      if (!next || next.getAttribute('aria-disabled') === 'true' || next.classList.contains('pointer-events-none')) return false;
      next.click();
      return true;
    }, main);
    if (!went) break;
    await page.waitForTimeout(350);
    await collect();
  }
  // The statute's other language.
  const italian = await page.evaluate((sel) => {
    const b = [...(document.querySelector(sel)?.querySelectorAll('button[aria-pressed="false"]') ?? [])].find((x) => /^italiano$/i.test((x.textContent ?? '').trim()));
    if (!b) return false;
    b.click();
    return true;
  }, main);
  if (italian) { await page.waitForTimeout(400); all += ` ${await text()}`; }
  return all;
}

async function draw(browser, rec) {
  const context = await browser.newContext({ userAgent: `${UA} Chrome`, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(absolute(rec.address), { waitUntil: 'domcontentloaded', timeout: TIMEOUT_MS });
    // The app has drawn the page once its main region holds real text.
    await page.waitForFunction(() => {
      const main = document.querySelector('#main-content') ?? document.querySelector('#root');
      return !!main && (main.textContent ?? '').replace(/\s+/g, ' ').trim().length > 200 && !document.getElementById('mims-static');
    }, null, { timeout: 25000 }).catch(() => undefined);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
    await page.waitForTimeout(600);
    const seen = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const root = document.querySelector('#root');
      return {
        final_url: location.href,
        title: document.title,
        canonical: q('link[rel="canonical"]')?.getAttribute('href') ?? '',
        robots: q('meta[name="robots"]')?.getAttribute('content') ?? '',
        h1: (q('#root h1')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        visible: (document.body.innerText ?? '').replace(/\s+/g, ' ').trim(),
        all: (root?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      };
    });
    // A page keeps part of what it says one press away: an answer under its
    // question, the details of an event, the next page of a list, the
    // statute's other language. That is the page's content too, so each is
    // opened, as a reader would, before the HTML is compared with the page.
    if (rec.kind === 'page') seen.all += ` ${await openEverything(page)}`;
    // What the HTML says that the drawn page does not: text for machines only.
    // Compared without spaces, since a browser joins neighbouring pieces of
    // text ("01" and "People") that the HTML keeps apart.
    const tight = (x) => norm(x).replace(/ /g, '');
    const drawn = tight(seen.all);
    // An address that only sends the reader on, or that does not exist, has no page of its own to compare.
    // A line that joins two facts with a dot or a bar (a report's date and its
    // fund) is on the page when each of its facts is, wherever the page puts them.
    const onPage = (x) => drawn.includes(tight(x)) || (/\s[·|]\s/.test(x) && x.split(/\s[·|]\s/).every((part) => !tight(part) || drawn.includes(tight(part))));
    const missing = rec.kind !== 'page' ? [] : (rec.main_pieces ?? rec.pieces ?? []).filter((x) => words(x) >= 4 && !onPage(x));
    rec.rendered = {
      final_url: seen.final_url, title: seen.title, canonical: seen.canonical, robots: seen.robots, h1: seen.h1,
      words: words(seen.visible), text_sha: sha(seen.visible),
      html_text_not_on_the_page: missing.length, examples: missing.slice(0, 5),
    };
  } catch (error) {
    rec.rendered = { error: String(error?.message ?? error).split('\n')[0] };
  } finally {
    await context.close();
  }
}

/** The page's own part of the HTML: inside <main> of the static copy, the frame's menu and footer left out. */
function mainPieces(rec, body) {
  const at = body.indexOf('<div id="mims-static"');
  if (at < 0) return null;
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(body.slice(at));
  return main ? pieces(`<body>${main[1].replace(/<nav aria-label="Breadcrumb"[\s\S]*?<\/nav>/i, ' ')}</body>`) : null;
}

// ── The run ──────────────────────────────────────────────────────────

async function reportsFromSitemap() {
  const r = await ask(`${ORIGIN}/sitemap.xml`);
  const locs = [...r.body.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]*)<\/lastmod>/g)].map((m) => ({ path: m[1].replace(/^https?:\/\/[^/]+/, '') || '/', lastmod: m[2] }));
  const reports = locs.filter((l) => /^\/archive\/[^/]+$/.test(l.path) && l.path !== FIXED_REPORT).sort((a, b) => b.lastmod.localeCompare(a.lastmod));
  // The pages, the reports apart: a report's date is the day its file last
  // changed, and many were stamped on one day; a page's date should be its own.
  const pages = locs.filter((l) => !/^\/archive\/[^/]+$/.test(l.path));
  const dates = new Map();
  for (const l of pages) dates.set(l.lastmod, (dates.get(l.lastmod) ?? 0) + 1);
  const [commonDate, commonCount] = [...dates.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return { reports: reports.slice(0, 2).map((l) => l.path), entries: locs.length, pages: pages.length, most_common_date: commonDate, entries_on_that_date: commonCount, listed: new Set(locs.map((l) => l.path)) };
}

const started = new Date();
const sitemap = await reportsFromSitemap();
const plan = [
  [UNKNOWN, 'unknown'],
  ...PAGES.map((a) => [a, 'page']), ...DIVISIONS.map((a) => [a, 'page']), ...FUNDS.map((a) => [a, 'page']),
  ...[FIXED_REPORT, ...sitemap.reports].map((a) => [a, 'page']),
  ...Object.keys(RETIRED).map((a) => [a, 'retired']),
  ...VARIANTS.map((a) => [a, 'variant']),
  ...FILES.map((a) => [a, 'file']),
];

const records = [];
const bodies = new Map();
for (const [address, kind] of plan) {
  const r = await ask(absolute(address));
  bodies.set(address, r.body);
  const isHtml = /html/i.test(r.headers['content-type'] ?? '') || /^\s*<!doctype html/i.test(r.body);
  const rec = { address, kind, hops: r.hops, final_url: r.final_url, status: r.status, headers: r.headers, bytes: Buffer.byteLength(r.body) };
  if (isHtml) {
    const p = pieces(r.body);
    Object.assign(rec, readHead(r.body), { text_words: words(p.join(' ')), text_sha: sha(p.join('\n')), pieces: p });
    const mp = mainPieces(rec, r.body);
    if (mp) rec.main_pieces = mp;
  } else {
    Object.assign(rec, { text_words: words(r.body), text_sha: sha(r.body), first_line: squash(r.body.slice(0, 160)) });
  }
  records.push(rec);
  process.stderr.write(`read ${address}\n`);
}

const control = records.find((r) => r.kind === 'unknown');
const home = records.find((r) => r.address === '/');
for (const rec of records) {
  rec.verdict = verdict(rec, control, home);
  if (rec.kind === 'page') rec.in_sitemap = sitemap.listed.has(rec.address);
  if (rec.kind === 'retired') rec.leads_to = RETIRED[rec.address];
}

if (flag('rendered')) {
  const browser = await openBrowser();
  if (!browser) {
    process.stderr.write('Playwright is not installed here: the pages were not drawn (npm i -D playwright, npx playwright install chromium).\n');
  } else {
    for (const rec of records) {
      if (!rec.pieces || rec.kind === 'variant' || rec.status >= 400 || rec.status === 0) continue;
      await draw(browser, rec);
      process.stderr.write(`drew ${rec.address}\n`);
    }
    await browser.close();
  }
}

// ── What it found ────────────────────────────────────────────────────

const problems = [];
for (const rec of records) {
  const say = (what) => problems.push(`${rec.address}: ${what}`);
  const redirected = rec.hops.length > 1;
  if (rec.kind === 'page') {
    if (rec.status !== 200) say(`answers ${rec.status}`);
    if (rec.verdict !== 'its own content') say(`a reader without JavaScript gets ${rec.verdict}`);
    if (rec.canonical !== `${LIVE ? 'https://minervaims.org' : rec.canonical.replace(/^(https?:\/\/[^/]+).*/, '$1')}${rec.address === '/' ? '/' : rec.address}`) say(`canonical is "${rec.canonical}"`);
    if (!/^index/.test(rec.robots)) say(`robots is "${rec.robots}"`);
    if (rec.in_sitemap === false) say('is not in the sitemap');
    if (rec.rendered && rec.rendered.html_text_not_on_the_page > 0) say(`${rec.rendered.html_text_not_on_the_page} passages of its HTML are not on the drawn page`);
    if (rec.rendered && rec.rendered.h1 && rec.h1 && norm(rec.rendered.h1) !== norm(rec.h1)) say(`heading "${rec.h1}" in the HTML, "${rec.rendered.h1}" on the page`);
  }
  if (rec.kind === 'retired') {
    const target = rec.leads_to;
    const serverSends = redirected && short(rec.final_url).replace(/\/$/, '') === target;
    const pageSends = rec.verdict === 'sends the reader on' && (rec.refresh ?? '').includes(target);
    if (!serverSends && !pageSends) say(`a retired address that answers with ${rec.verdict} and does not send a reader without JavaScript to ${target}`);
    if (!serverSends && rec.canonical && !rec.canonical.endsWith(target)) say(`canonical is "${rec.canonical}", not ${target}`);
  }
  if (rec.kind === 'unknown') {
    if (rec.status === 200 && /^index/.test(rec.robots ?? '')) say(`an address that does not exist answers 200 with ${rec.verdict}, canonical "${rec.canonical}"${rec.rendered?.robots ? ` (a browser is then told "${rec.rendered.robots}")` : ''}: the host has no "not found" answer`);
  }
  if (rec.kind === 'variant') {
    const ok = short(rec.final_url).length > 0 && rec.final_url.startsWith('https://minervaims.org/') && rec.hops.slice(0, -1).every((h) => h.status === 301 || h.status === 308);
    const slash = /\/$/.test(rec.address) && rec.address.startsWith('https://minervaims.org/');
    if (!ok && !slash) say(`ends at ${rec.final_url} through ${rec.hops.map((h) => h.status).join(' > ')}`);
    if (slash && rec.canonical && /\/$/.test(rec.canonical.replace('https://minervaims.org', '')) && rec.canonical !== 'https://minervaims.org/') say(`the address with a final slash names itself as canonical: ${rec.canonical}`);
  }
  if (rec.kind === 'file' && rec.status !== 200) say(`answers ${rec.status}`);
}
if (sitemap.pages && sitemap.entries_on_that_date / sitemap.pages > 0.5) {
  problems.push(`/sitemap.xml: ${sitemap.entries_on_that_date} of its ${sitemap.pages} pages (the reports apart) carry the same date, ${sitemap.most_common_date}`);
}

const result = {
  checked_at: started.toISOString(), origin: ORIGIN, rendered: flag('rendered'),
  sitemap: { entries: sitemap.entries, pages: sitemap.pages, most_common_date: sitemap.most_common_date, pages_on_that_date: sitemap.entries_on_that_date },
  summary: {
    pages: records.filter((r) => r.kind === 'page').length,
    pages_with_their_own_content: records.filter((r) => r.kind === 'page' && r.verdict === 'its own content').length,
    problems: problems.length,
  },
  problems,
  // The text itself is kept as its fingerprint and its length: enough to
  // see a change, without storing the site a second time.
  addresses: records.map(({ pieces: _p, main_pieces: _m, ...rest }) => rest),
};

const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 70);
const md = [
  `# What each address gives its readers`,
  ``,
  `${ORIGIN}, ${started.toISOString().slice(0, 16).replace('T', ' ')} UTC. Pages with their own content in the HTML: **${result.summary.pages_with_their_own_content} of ${result.summary.pages}**. Points to look at: **${problems.length}**.`,
  ``,
  `| Address | Status | Reader without JavaScript | Words | Title | Canonical | Robots |${flag('rendered') ? ' Words drawn | HTML text not on the page |' : ''}`,
  `|---|---|---|---|---|---|---|${flag('rendered') ? '---|---|' : ''}`,
  ...records.map((r) => `| ${cell(r.address.replace('https://', '').replace('http://', 'http '))} | ${r.hops.map((h) => h.status).join(' > ')} | ${cell(r.verdict)} | ${r.text_words ?? ''} | ${cell(r.title ?? r.first_line)} | ${cell(short(r.canonical ?? ''))} | ${cell((r.robots ?? '').split(',').slice(0, 2).join(','))} |${flag('rendered') ? ` ${r.rendered?.words ?? ''} | ${r.rendered ? (r.rendered.error ? 'not drawn' : r.rendered.html_text_not_on_the_page) : ''} |` : ''}`),
  ``,
  `## Points to look at`,
  ``,
  ...(problems.length ? problems.map((p) => `- ${p}`) : ['None.']),
  ``,
].join('\n');

if (value('compare')) {
  const before = JSON.parse(readFileSync(value('compare'), 'utf8'));
  const old = new Map(before.addresses.map((a) => [a.address, a]));
  const lines = [];
  for (const now of result.addresses) {
    const was = old.get(now.address);
    if (!was) { lines.push(`- ${now.address}: new in this run (${now.verdict})`); continue; }
    const changes = [];
    for (const k of ['status', 'verdict', 'title', 'canonical', 'robots', 'h1']) if ((was[k] ?? '') !== (now[k] ?? '')) changes.push(`${k}: "${was[k] ?? ''}" became "${now[k] ?? ''}"`);
    if (was.text_sha !== now.text_sha) changes.push(`text: ${was.text_words} words became ${now.text_words}`);
    if (changes.length) lines.push(`- ${now.address}: ${changes.join('; ')}`);
  }
  process.stdout.write(`\n## Since ${before.checked_at.slice(0, 10)}\n\n${lines.length ? lines.join('\n') : 'Nothing changed.'}\n`);
}

if (value('out')) writeFileSync(value('out'), `${JSON.stringify(result, null, 1)}\n`);
if (value('md')) writeFileSync(value('md'), md);
process.stdout.write(`${md}\n`);
if (flag('strict') && problems.length) process.exitCode = 1;
