// Step 133: what a search engine or an assistant is handed at each public
// address. Each test fails if its part comes undone.
//
//   1. THE SOCIETY IS DESCRIBED ONCE (src/lib/society-description.ts): the
//      homepage's description, its sharing card, the structured data, the
//      homepage's heading and llms.txt all read it; the narrow wordings
//      ("investment research and portfolio management", "buy side") are
//      gone.
//   2. A PAGE'S WORDS ARE IN ITS OWN FILE of src/lib/pages-content, read by
//      the page and by the copy of the page the build writes; no page keeps
//      a sentence of its own, and no page imports the folder's index (which
//      would put every page's words in the script every page starts with).
//   3. THE COPIES SAY WHAT THE PAGES SAY: built from the same constants and
//      the same public records, with no sentence and no figure of their own,
//      no alumnus's name, and an alumni call without its date or its guests.
//   4. THE COPY IS QUIET: while the app draws, a browser shows the loader and
//      then the page, as before; a reader without JavaScript is shown the
//      copy. On a build (set DIST): every public page has its copy, every
//      retired address sends the reader on, the sitemap lists neither a
//      retired nor a hidden address.
//   5. llms.txt is written from the same words, and public/llms.txt is that
//      function's own output.
//   6. Trade Ideas is a report type of its own (code, mirror and database).
//   7. The sign-in scene's own elements are made by a call, not written as
//      tags, so a development server cannot mark them.
//   8. The career figures have an address of their own, and a link to an
//      anchor waits for a page that draws late.
//
//   node --test scripts/step133.test.mjs
//   DIST=dist MIMS_PG="host=/tmp user=postgres dbname=..." node --test scripts/step133.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const code = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step133-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', packages: 'external',
    alias: { '@': join(ROOT, 'src') }, define: { 'import.meta.env': '{"DEV":false,"PROD":true}' }, logLevel: 'silent',
  });
  return import(pathToFileURL(out).href);
};
const PG = process.env.MIMS_PG;
const psql = (input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', '-At'], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
const DIST = process.env.DIST ? (process.env.DIST.startsWith('/') ? process.env.DIST : join(ROOT, process.env.DIST)) : null;
const built = DIST && existsSync(join(DIST, 'static-pages.json')) ? JSON.parse(readFileSync(join(DIST, 'static-pages.json'), 'utf8')) : null;
const NO_BUILD = !(built && built.reports > 0) && (DIST ? `the build at ${DIST} could not read the records, so it wrote no pages` : 'set DIST to check a build');
const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []));

const S = await load('src/lib/society-description.ts', 'society');
const W = await load('src/lib/pages-content/index.ts', 'words');
const P = await load('src/lib/static/pages.ts', 'pages');
const L = await load('src/lib/static/llms.ts', 'llms');
const D = await load('src/lib/page-data.ts', 'page-data');
const K = await load('src/lib/key-numbers.ts', 'key-numbers');
const J = await load('src/lib/join-content.ts', 'join');
const ST = await load('src/lib/statute-content.ts', 'statute');
const PC = await load('src/lib/public-content.ts', 'public-content');
const AC = await load('src/lib/alumni-careers.ts', 'alumni-careers');
const RM = await load('src/lib/report-meta.ts', 'report-meta');

// ── Reading HTML as a reader without JavaScript does ─────────────────
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const textOf = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/** Letters and digits only: the same words whatever their spaces, quotes and marks. */
const bare = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
/** Every run of text between two tags, cut into sentences. */
const sentences = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').split(/<[^>]+>/).map(decode)
  .flatMap((run) => run.split(/(?<=[.!?:;])\s+/)).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
const wordCount = (s) => (s.match(/\S+/g) ?? []).length;
/** Every string a module's exports hold, however deep. */
const leaves = (v, out = [], seen = new Set()) => {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object' && !seen.has(v)) { seen.add(v); for (const x of Array.isArray(v) ? v : Object.values(v)) leaves(x, out, seen); }
  return out;
};

/** A registry of figures, with values nobody could mistake for the real ones. */
const number = (label, value, extra = {}) => ({
  label, value, format: 'integer', decimals: 0, prefix: '', suffix: '', kind: 'count',
  definition: `${label}: the test's own definition of it.`, period: null, as_of: '2026-12-12', virtual_portfolio: false, ...extra,
});
const SNAP = {
  computed_at: '2026-12-12T08:00:00Z',
  numbers: {
    alumni: number('Alumni', 1234), alumni_firms: number('Firms', 567), alumni_countries: number('Countries', 89),
    active_members: number('Active members', 98), reports_published: number('Reports published', 176),
  },
  pages: {
    home: ['reports_published', 'active_members', 'alumni'], about: ['alumni'], alumni: ['alumni', 'alumni_firms', 'alumni_countries'],
    members: ['active_members'], join: ['active_members'], events: ['alumni'], partnerships: ['alumni_firms'], readings: ['alumni'], contacts: ['alumni'],
  },
};
const NETWORK = S.networkFigures(SNAP);

// ---------------------------------------------------------------- 1
test('the Society is described once, in the fields its statute names', () => {
  assert.equal(S.SOCIETY_FIELDS_TEXT, 'asset management, sales and trading and financial research');
  assert.ok(S.SOCIETY_LINE.length >= 140 && S.SOCIETY_LINE.length <= 165, `the one line is ${S.SOCIETY_LINE.length} characters, for a search result`);
  assert.equal(S.SOCIETY_SHORT, `${S.SOCIETY_WHO} ${S.SOCIETY_WHAT}`);
  for (const text of [S.SOCIETY_LINE, S.SOCIETY_LINE_NAMED, S.SOCIETY_HEADING_TAIL, S.SOCIETY_WHAT, W.HOME.about]) {
    assert.ok(text.includes(S.SOCIETY_FIELDS_TEXT), `the three fields, in the statute's order: ${text.slice(0, 60)}`);
  }
  assert.match(S.SOCIETY_WHAT, /including trade ideas/);
  assert.match(S.SOCIETY_HOW_IT_WORKS, /The divisions come together in Society-wide investment meetings/);
  assert.match(W.ABOUT.whatWeDo.blocks[1].body, /The Society holds investment meetings that bring all its divisions together/);
  // No superlative and no comparison with anybody in the description every machine is given.
  for (const text of [S.SOCIETY_LINE, S.SOCIETY_LINE_NAMED, S.SOCIETY_SHORT, S.SOCIETY_SHORT_IT, S.SOCIETY_HOW_IT_WORKS, S.NETWORK_PRIVATE, ...S.SOCIETY_IS_NOT]) {
    assert.doesNotMatch(text, /\b(leading|best|top|largest|biggest|premier|prestigious|number one|unrivalled|migliore|principale)\b/i, text.slice(0, 60));
  }
  // The homepage's own paragraph keeps the President's sentence word for word
  // ("leading" included: his decision of 12 December 2026), then names the three fields.
  assert.equal(W.HOME.about, "Founded at Bocconi in 2017, Minerva Investment Management Society is the University's leading association dedicated to asset management, organised as an investment management firm, with research divisions and a portfolio management team accountable for the funds. Its members apply what they study in asset management, sales and trading and financial research.");
  // The University is where the students study, never a body the Society belongs to.
  const organisation = /export function organizationSchema\(\): JsonLd \{[\s\S]*?\n\}\n/.exec(code('src/lib/seo/structured-data.ts'))[0];
  assert.doesNotMatch(organisation, /parentOrganization/);

  // Every place that says what the Society is reads those words.
  assert.match(read('src/lib/seo/routes.ts'), /'\/': \{[^}]*description: SOCIETY_LINE,/s);
  assert.match(read('src/lib/seo/structured-data.ts'), /description: SOCIETY_SHORT,\s*foundingDate: String\(SOCIETY_FOUNDED\),/);
  assert.match(read('src/lib/seo/structured-data.ts'), /knowsAbout: SOCIETY_KNOWS_ABOUT,/);
  assert.match(read('src/components/shared/Seo.tsx'), /SOCIETY_LINE_NAMED;/);
  assert.match(read('src/components/home/HomeHero.tsx'), /\{SOCIETY_NAME\}, \{SOCIETY_HEADING_TAIL\}/);

  // index.html cannot import: its copy is held equal here.
  const html = read('index.html');
  const metas = [...html.matchAll(/<meta data-rh="true" (?:name|property)="(description|og:description|twitter:description)" content="([^"]*)">/g)];
  assert.deepEqual(metas.map((m) => m[1]).sort(), ['description', 'og:description', 'twitter:description']);
  for (const m of metas) assert.equal(decode(m[2]), S.SOCIETY_LINE, m[1]);
  const ld = JSON.parse(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/.exec(html)[1]);
  const nodes = ld['@graph'] ?? [ld];
  const org = nodes.find((n) => [].concat(n['@type']).some((t) => /Organization/.test(t)));
  assert.ok(org, 'the organisation node');
  assert.equal(org.description, S.SOCIETY_SHORT);
  assert.equal(String(org.foundingDate), String(S.SOCIETY_FOUNDED));
  assert.deepEqual(org.knowsAbout, S.SOCIETY_KNOWS_ABOUT);
  assert.equal(org.parentOrganization, undefined);
  assert.deepEqual(S.SOCIETY_KNOWS_ABOUT.slice(0, 3), ['Asset management', 'Sales and trading', 'Financial research']);

  // The narrow wordings do not come back, in the app, the page or the files machines read.
  const old = /(society|association)[^.\n]{0,40}(for|dedicated to) investment research and portfolio management|buy side[^.\n]{0,60}rather than/i;
  for (const f of [...walk('src').filter((f) => !/society-description\.ts$|static\/llms\.ts$/.test(f)), 'index.html', 'public/llms.txt']) {
    assert.doesNotMatch(read(f), old, f);
  }
});

test('the alumni network is said to exist, how large it is, and that its directory is not public', () => {
  assert.equal(S.networkCount(NETWORK, "Minerva's"), "Minerva's alumni network counts 1,234 former members, working at 567 firms and institutions in 89 countries (figures as of 12 December 2026).");
  // Without the registry there is no number at all, never a typed one.
  assert.equal(S.networkCount(S.networkFigures(null)), 'Its alumni network spans firms and institutions in several countries.');
  assert.doesNotMatch(S.networkCount(S.networkFigures(null)), /\d/);
  assert.match(S.NETWORK_PRIVATE, /^The full alumni directory is not public: it is kept in the Minerva Workspace for members and alumni\./);
  assert.match(S.NETWORK_PRIVATE, /The career areas and the firms where alumni work are published, as totals, on the Track Record\.$/);
  assert.equal(S.networkSentence(NETWORK), `${S.networkCount(NETWORK)} ${S.NETWORK_PRIVATE}`);
  assert.match(S.networkSentenceIt(NETWORK), /^La rete degli alumni conta 1,234 ex membri, in 567 società e istituzioni di 89 paesi \(dati al 12 dicembre 2026\)\. L'elenco completo degli alumni non è pubblico/);
  // Said where a reader looks: the band on the homepage and on Join, the Alumni page, About (in Italian), llms.txt.
  const band = read('src/components/shared/AlumniTicker.tsx');
  assert.match(band, /data-alumni-network/);
  assert.match(band, /networkCount\(network, "Minerva's"\)/);
  assert.match(band, /\{NETWORK_PRIVATE\}/);
  assert.match(band, /<Link to=\{CAREERS_LINK\.href\}[^>]*>\{CAREERS_LINK\.label\}<\/Link>/);
  const figures = read('src/components/alumni/AlumniNetworkFigures.tsx');
  assert.match(figures, /data-alumni-figures/);
  assert.match(figures, /\{networkCount\(figures, "Minerva's"\)\}/);
  assert.match(figures, /\{NETWORK_PRIVATE\} \{ALUMNI\.figures\.shown\(shown\)\}/);
  assert.match(figures, /\{ALUMNI\.figures\.recorded\}/, 'recorded destinations, never placement rates');
  assert.match(W.ALUMNI.figures.recorded, /They are not placement rates, and a firm named here is not a partner of the Society\./);
  // On the Alumni page it comes after the fifty names and before the key figures (the President's choice), in the page and in its copy.
  const alumniPage = read('src/pages/Alumni.tsx');
  assert.equal((alumniPage.match(/<AlumniNetworkFigures /g) ?? []).length, 1);
  assert.ok(alumniPage.indexOf('id="alumni-list"') > 0 && alumniPage.indexOf('id="alumni-list"') < alumniPage.indexOf('<AlumniNetworkFigures '), 'after the list of names');
  assert.ok(alumniPage.indexOf('<AlumniNetworkFigures ') < alumniPage.indexOf('<NumbersSection pageKey="alumni"'), 'before the key figures');
  assert.match(figures, /className="bg-background pb-section-sm md:pb-section" data-alumni-figures/, 'the block above closes on the full rhythm; this one adds none above');
  const alumniCopy = textOf(P.alumniBody(SNAP, null, { total: 1234, shown: 50 }, []));
  assert.ok(alumniCopy.indexOf(W.ALUMNI.list.heading) > 0 && alumniCopy.indexOf(W.ALUMNI.list.heading) < alumniCopy.indexOf(W.ALUMNI.figures.heading), 'the copy follows the page: the list, then the figures');
  assert.ok(alumniCopy.indexOf(W.ALUMNI.figures.heading) < alumniCopy.indexOf(K.STATS_SECTION_TITLES.alumni), 'then the key figures');
  assert.match(read('src/pages/About.tsx'), /lang="it"[^>]*data-society-italian|data-society-italian[^>]*lang="it"/);
  // Every figure on those lines comes through the registry's own formatter.
  assert.match(read('src/lib/society-description.ts'), /formatKeyNumber\(f\.alumni\)\} former members, working at \$\{formatKeyNumber\(f\.firms\)\} firms and institutions in \$\{formatKeyNumber\(f\.countries\)\} countries/);
});

// ---------------------------------------------------------------- 2
const PAGE_WORDS = {
  'src/pages/Index.tsx': ['home'], 'src/components/shared/DivisionScrollStack.tsx': ['home'], 'src/components/shared/WorkspaceSection.tsx': ['home'],
  'src/components/shared/AlumniTicker.tsx': ['home', 'shared'], 'src/pages/About.tsx': ['about'], 'src/pages/Alumni.tsx': ['alumni'],
  'src/components/alumni/AlumniNetworkFigures.tsx': ['alumni', 'shared'], 'src/pages/Team.tsx': ['members'], 'src/pages/Events.tsx': ['events'],
  'src/pages/Contacts.tsx': ['contacts'], 'src/pages/Readings.tsx': ['readings'], 'src/pages/Partnerships.tsx': ['partnerships'],
  'src/pages/CompanyRelations.tsx': ['company-relations'], 'src/pages/DivisionDetail.tsx': ['shared'], 'src/pages/TrackRecord.tsx': ['shared'],
};

test("a page's words are in its own file, which the page reads and the build reads", () => {
  for (const [page, files] of Object.entries(PAGE_WORDS)) {
    const s = read(page);
    for (const f of files) assert.match(s, new RegExp(`from ['"]@/lib/pages-content/${f}['"]`), `${page} reads pages-content/${f}`);
  }
  // The folder's index is for the build alone. A page that imported it would
  // put every page's words into the script every page starts with (the entry
  // grew by 6.4 kB compressed and passed its budget, step129b.test.mjs).
  for (const f of walk('src')) {
    if (/^src\/lib\/(static|pages-content)\//.test(f)) continue;
    assert.doesNotMatch(read(f), /from\s+['"](?:@\/lib|\.{1,2}(?:\/\.\.)*(?:\/lib)?)\/pages-content(?:\/index)?['"]/, `${f} imports its own page's file, never the index`);
  }
  for (const f of ['src/lib/static/pages.ts', 'src/lib/static/render.ts', 'src/lib/static/llms.ts']) assert.match(read(f), /from '\.\.\/pages-content';/, `${f}: the build reads them all`);
  assert.match(read('vite.static-pages.ts'), /import \{ CONTENT_UPDATED \} from '\.\/src\/lib\/pages-content';/);
  const index = code('src/lib/pages-content/index.ts');
  const files = readdirSync(join(ROOT, 'src/lib/pages-content')).filter((f) => f !== 'index.ts').map((f) => f.replace(/\.ts$/, '')).sort();
  assert.deepEqual([...index.matchAll(/export \* from '\.\/([a-z-]+)';/g)].map((m) => m[1]).sort(), files, 'the index gives every file, and nothing of its own');
  assert.doesNotMatch(index, /export const|export function/);
  // Plain data and relative imports only: the build loads these files.
  for (const f of files) assert.doesNotMatch(read(`src/lib/pages-content/${f}.ts`), /from ['"]@\/|from ['"]react|import\.meta|window\.|document\./, `${f}.ts`);
  assert.doesNotMatch(read('src/lib/society-description.ts'), /from ['"]@\/|from ['"]react|import\.meta|window\.|document\./);
});

test('no page keeps a sentence of its own: each is written once, in the words files', () => {
  // Every sentence of the words files (40 characters or more) appears in no
  // page and no component: the page shows the constant, not a second copy.
  const sentencesOf = leaves([W.HOME, W.HOME_DIVISIONS, W.ALUMNI_BAND, W.WORKSPACE_SECTION, W.ABOUT, W.ALUMNI, W.MEMBERS, W.EVENTS, W.CONTACTS, W.READINGS,
    W.PARTNERSHIPS, W.COMPANY_RELATIONS, W.COLLABORATION_FORMATS, W.ENGAGEMENT_FRAMEWORK, S.SOCIETY_LINE, S.SOCIETY_SHORT, S.SOCIETY_SHORT_IT, S.NETWORK_PRIVATE])
    .map((x) => x.trim()).filter((x) => x.length >= 40);
  assert.ok(sentencesOf.length > 60, `${sentencesOf.length} sentences held`);
  const pages = [...walk('src/pages'), ...walk('src/components')].filter((f) => !/\/admin\//.test(f));
  for (const f of pages) {
    const s = read(f);
    for (const x of sentencesOf) assert.ok(!s.includes(x), `${f} repeats "${x.slice(0, 50)}..."`);
  }
  // The chart of roles and its outline in words name the same offices.
  const chart = read('src/components/shared/OrgChart.tsx');
  const offices = W.ORG_OUTLINE.flatMap((o) => [o, ...(o.under ?? [])]);
  for (const o of offices) {
    assert.ok(chart.includes(`>${o.office}<`) || chart.includes(`'${o.office}'`), `the chart draws "${o.office}"`);
    for (const t of o.teams ?? []) assert.ok(chart.includes(`'${t}'`) || chart.includes(`>${t}<`), `the chart draws "${t}" under ${o.office}`);
  }
  assert.deepEqual(offices.map((o) => o.office), ['President', 'Vice President', 'Head of Asset Management', 'Head of Equity Research', 'Head of Investment Research',
    'Head of Macro Research', 'Head of Quantitative Research', 'Head of Portfolio Management', 'Head of Media and Communication', 'Media Analysts', 'Head of Operations']);
});

// ---------------------------------------------------------------- 3
/** Everything the pages may say: the words files, the other words modules, and the registry's own strings. */
const SHARED = bare([
  ...leaves(Object.values(W)), ...leaves(Object.values(S).filter((v) => typeof v !== 'function')), ...leaves(Object.values(J).filter((v) => typeof v !== 'function')),
  ...leaves([ST.STATUTE_ARTICLES, ST.STATUTE_COPY, ST.STATUTE_HERO]), ...leaves([PC.DIVISION_CONTENT, PC.FUND_CONTENT]),
  ...leaves([K.STATS_SECTION_TITLES, K.STATS_SECTION_SUBTITLES]), ...leaves(AC.WHERE_ALUMNI_WORK),
  // What a page builds from its words and a number: the same calls the pages make.
  S.networkCount(NETWORK, "Minerva's"), S.networkCount(S.networkFigures(null), "Minerva's"), S.networkSentenceIt(NETWORK), S.networkSentenceIt(S.networkFigures(null)),
  W.ALUMNI.figures.shown(50), W.ALUMNI.list.showing(50, 1234), AC.WHERE_ALUMNI_WORK.without(7),
  // The homepage's heading, as HomeHero writes it.
  `${S.SOCIETY_NAME}, ${S.SOCIETY_HEADING_TAIL}`,
].join(' | '));
const notShared = (html, also = '') => {
  const corpus = SHARED + bare(also);
  return sentences(html).filter((x) => wordCount(x) >= 4 && !corpus.includes(bare(x)));
};

test('the copies say what the pages say: nothing but the shared words when there are no records', () => {
  const bodies = {
    home: P.homeBody(null, []), about: P.aboutBody(null, null), alumni: P.alumniBody(null, null, null, []), members: P.membersBody(null, null),
    join: P.joinBody(null, null), events: P.eventsBody(null, null), partnerships: P.partnershipsBody(null), companyRelations: P.companyRelationsBody(null),
    readings: P.readingsBody(null, null), statute: P.statuteBody(), contacts: P.contactsBody(null),
  };
  for (const [name, html] of Object.entries(bodies)) {
    assert.deepEqual(notShared(html), [], `${name}: a sentence that is in no words file`);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, `${name}: one main heading`);
    assert.ok(!html.includes('—'), `${name}: no em dash`);
    // Without the registry a copy shows no figure at all, never a typed one or a zero.
    if (name !== 'statute' && name !== 'companyRelations' && name !== 'join') assert.doesNotMatch(textOf(html).replace(/2017|Step \d+/g, ''), /\b\d{2,}\b/, `${name}: no number without the registry`);
  }
  // What each copy must carry.
  const has = (html, text, why) => assert.ok(bare(textOf(html)).includes(bare(text)), why);
  has(bodies.home, `${S.SOCIETY_NAME}, ${S.SOCIETY_HEADING_TAIL}`, 'the homepage heading');
  has(bodies.home, W.HOME.about, 'the homepage paragraph');
  for (const c of W.HOME_DIVISIONS) has(bodies.home, c.description, `the homepage card of ${c.division}`);
  has(bodies.home, S.NETWORK_PRIVATE, 'the homepage says the directory is not public');
  has(bodies.about, W.ABOUT.whatWeDo.lead, 'About: the lead');
  has(bodies.about, S.SOCIETY_WHAT, 'About: what the members do');
  has(bodies.about, S.SOCIETY_SHORT_IT, 'About: in Italian');
  has(bodies.about, W.ABOUT.structure.intro, 'About: how it is organised');
  has(bodies.about, W.ABOUT.structure.former, 'About: the divisions older descriptions name');
  assert.match(bodies.about, /<div lang="it"/, 'the Italian paragraph says its language');
  has(bodies.alumni, W.ALUMNI.intro.body, 'Alumni: the introduction');
  has(bodies.alumni, S.NETWORK_PRIVATE, 'Alumni: the directory is not public');
  has(bodies.join, S.NETWORK_PRIVATE, 'Join: the directory is not public');
  for (const step of J.JOIN_JOURNEY.steps) has(bodies.join, step.body, `Join: ${step.title}`);
  for (const f of W.COLLABORATION_FORMATS) has(bodies.companyRelations, f.description, 'Company relations: a format');
  for (const r of W.ENGAGEMENT_FRAMEWORK) has(bodies.companyRelations, r.terms, 'Company relations: a rule');
  has(bodies.statute, ST.STATUTE_ARTICLES[1].bodyEn.find((b) => typeof b === 'string'), 'the Statute in English');
  has(bodies.statute, ST.STATUTE_ARTICLES[1].bodyIt.find((b) => typeof b === 'string'), 'the Statute in Italian, the binding text');
  assert.match(bodies.statute, /<div lang="en">[\s\S]*<div lang="it">/, 'each language says which it is');
});

test('the copies with records: the registry\'s figures in the page\'s form, the public records only, no alumnus by name', () => {
  // The homepage hero shows a count the way the hero does (the ten below, with a plus), the band its own way.
  const home = P.homeBody(SNAP, [{ slug: 'a-report', title: 'A Synthetic Report Title Here', date: '2026-11-01', updated_at: '2026-11-02' }]);
  for (const h of P.HOME_HERO_STATIC) assert.ok(home.includes(`>${K.formatHeroFigure(SNAP.numbers[h.slug])}</dd>`), `${h.slug} as the hero shows it`);
  assert.equal(K.formatHeroFigure(SNAP.numbers.alumni), '1,230+');
  assert.ok(textOf(home).includes(S.networkCount(NETWORK, "Minerva's")), 'the network, counted exactly');
  assert.ok(home.includes('href="/archive/a-report"') && textOf(home).includes('A Synthetic Report Title Here'));
  assert.ok(home.includes(`href="${W.CAREERS_LINK.href}"`), 'the way to the career figures');
  // The figures band: label, figure, when it is true, and each definition.
  const band = P.numbersBand('alumni', SNAP);
  for (const slug of SNAP.pages.alumni) {
    assert.ok(band.includes(`>${K.formatBandFigure(SNAP.numbers[slug])}</dd>`), slug);
    assert.ok(textOf(band).includes(K.describeKeyNumber(SNAP.numbers[slug])), `${slug}: its definition`);
  }
  assert.match(textOf(band), /Figures as of 12 December 2026\. Definitions/);
  assert.equal(P.numbersBand('alumni', null), '', 'no registry, no band: never a zero or a placeholder');
  // The band's own two sentences are the component's.
  const section = read('src/components/numbers/NumbersSection.tsx');
  assert.match(section, /Computed automatically from the association&apos;s own records\. Every figure, with its definition, is on/);
  assert.match(section, /<>Figures as of \{asOf\}\. <\/>/);

  // Alumni: totals and career areas. The function is given no name and returns none.
  const alumni = P.alumniBody(SNAP, { alumni_areas: [{ area: 'Sales & Trading', alumni: 41 }, { area: 'Asset Management', alumni: 38 }, { area: 'Empty area', alumni: 0 }], alumni_without_area: 7 },
    { total: 1234, shown: 50 }, ['Alumni Call: Synthetic Division']);
  const alumniText = textOf(alumni);
  assert.ok(alumniText.includes(S.networkCount(NETWORK, "Minerva's")));
  assert.ok(alumniText.includes('Sales & Trading 41') && alumniText.includes('Asset Management 38') && !alumniText.includes('Empty area'));
  assert.ok(alumniText.includes(AC.WHERE_ALUMNI_WORK.without(7)) && alumniText.includes(W.ALUMNI.figures.recorded));
  assert.ok(alumniText.includes(W.ALUMNI.figures.shown(50)) && alumniText.includes(W.ALUMNI.list.showing(50, 1234)));
  assert.equal(P.alumniBody.length, 4, 'totals, areas, how many are shown and the calls\' titles: no row of the directory');
  assert.match(read('vite.static-pages.ts'), /alumniDirectory: dir && typeof dir\.total === 'number' && Array\.isArray\(dir\.rows\) \? \{ total: dir\.total, shown: dir\.rows\.length \} : null,/, 'the build keeps two counts of the directory, never a row');

  // Members: the Board of Directors, by office; nobody else.
  const members = textOf(P.membersBody(SNAP, [
    { name: 'Ada', surname: 'Example', position: 'Vice President' }, { name: 'Bo', surname: 'Sample', position: 'President' },
    { name: 'Cy', surname: 'Analyst', position: 'Analyst' }, { name: 'Di', surname: 'Media', position: 'Head of Media' },
  ]));
  assert.ok(members.indexOf('Bo Sample President') > 0 && members.indexOf('Bo Sample President') < members.indexOf('Ada Example Vice President'), 'in the order of the offices');
  assert.ok(members.includes('Di Media Head of Media & Communication'));
  assert.ok(!members.includes('Cy Analyst'), 'a member who is not on the Board is not in the copy');

  // Events: a past event in full; an alumni call without its date, its guests or its moderator.
  const events = textOf(P.eventsBody(SNAP, [
    { id: '1', title: 'A Synthetic Panel On Markets', date: '2026-02-17', is_past: true, place: 'Room T01', moderator: 'Prof. Test Moderator', guest: ['Guest One - Firm A', 'Guest Two - Firm B'], description: 'What the synthetic panel was about, in one sentence.', event_type: 'panel', listing_order: 1 },
    { id: '2', title: 'Alumni Call: Synthetic Division', date: '2026-03-03', is_past: true, place: 'Online', online: true, moderator: 'A Member', guest: ['An Alumnus - Somewhere'], description: 'A call with alumni.', event_type: 'alumni_call', listing_order: 2 },
    { id: '3', title: 'An Event Still To Come', date: '2999-01-01', is_past: false, place: 'Room T02', event_type: 'panel', listing_order: 3 },
  ]));
  assert.ok(events.includes('17 February 2026 | Room T01') && events.includes('Moderator: Prof. Test Moderator') && events.includes('Guest One - Firm A'));
  assert.ok(events.includes('Alumni Call: Synthetic Division') && !events.includes('An Alumnus') && !events.includes('3 March 2026') && !events.includes('A Member'), 'an alumni call keeps its date and its people to the page');
  assert.ok(!events.includes('An Event Still To Come'), 'what can go out of date is left to the page');

  // Join: the questions and answers as published, in their groups.
  const join = textOf(P.joinBody(SNAP, [{ group_label: 'Eligibility', group_order: 1, sort_order: 1, question: 'A synthetic question about joining?', answer: 'The synthetic answer to it.' }]));
  assert.ok(join.includes(`${J.JOIN_FAQ_HEADING} Eligibility A synthetic question about joining? The synthetic answer to it.`));

  // Partnerships: no code can be there (the build reads public_partnerships, which has none).
  const partners = P.partnershipsBody([
    { name: 'Synthetic Tools Ltd', category: 'company', summary: 'A service for students.', url: 'https://example.org', reports: [], events: [] },
    { name: 'Synthetic Student Club', category: 'association', summary: 'A club we work with.', url: null, reports: [{ title: 'A Joint Report', slug: 'a-joint-report', date: '2026-05-01' }], events: [{ title: 'A Joint Event', date: '2026-06-01' }] },
  ]);
  assert.ok(textOf(partners).includes('Synthetic Student Club 1 report written together, 1 event organised together'));
  assert.ok(partners.includes('href="/archive/a-joint-report"'));
  assert.match(read('vite.static-pages.ts'), /rpc\(env, 'public_partnerships'\)/);
  assert.match(read('src/pages/Partnerships.tsx'), /\$\{p\.reports\.length === 1 \? 'report' : 'reports'\} written together/, 'the page counts them in the same words');

  // Readings: the title, the author of the work and the note; never who recommended it.
  const readings = textOf(P.readingsBody(SNAP, [{ title: 'A Synthetic Paper', author: 'An Author', description: 'Why it is worth reading.', reading_type: 'academic_papers', publication_year: 1999, display_order: 1 }]));
  assert.ok(readings.includes('A Synthetic Paper by An Author (1999) Why it is worth reading.'));
  assert.doesNotMatch(read('vite.static-pages.ts').match(/\/rest\/v1\/readings\?select=[^&']+/)[0], /contributor|recommended_by|member/);
  // The build reads what the pages read, with the public key: Board members only, events shown on the website, published questions.
  const plugin = read('vite.static-pages.ts');
  assert.match(plugin, /\/rest\/v1\/team_members\?select=name,surname,position,is_board&is_board=is\.true/);
  assert.match(plugin, /\/rest\/v1\/website_events\?select=[^']*&show_on_website=is\.true/);
  assert.match(plugin, /\/rest\/v1\/join_faqs\?select=[^']*&is_published=is\.true/);
  assert.doesNotMatch(plugin, /SERVICE_ROLE|service_role/, 'never the service key');

  // And with records, nothing but the shared words, the records and the band's own two sentences.
  const synthetic = 'A Synthetic Report Title Here What the synthetic panel was about, in one sentence. A synthetic question about joining? The synthetic answer to it. A service for students. A club we work with. Why it is worth reading. 1 report written together, 1 event organised together Computed automatically from the association\'s own records. Every figure, with its definition, is on'
    + Object.values(SNAP.numbers).map((n) => ` ${K.describeKeyNumber(n)}`).join('');
  for (const [name, html] of Object.entries({ home, alumni, partners, events: P.eventsBody(SNAP, []), contacts: P.contactsBody(SNAP) })) {
    assert.deepEqual(notShared(html, synthetic).filter((x) => !/^Figures as of 12 December 2026\.?$/.test(x)), [], `${name}: a sentence of its own`);
  }
});

// ---------------------------------------------------------------- 4
test('the copy is quiet: a browser shows the loader and then the page; a reader without JavaScript, the copy', () => {
  assert.equal(D.QUIET_STATIC_CSS, 'html[data-route] #mims-static{display:none}html:not([data-route]) #root{display:none}');
  // data-route is written by the head script of index.html before the first paint.
  const html = read('index.html');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.match(head, /root\.setAttribute\('data-route', workspace \? 'workspace' : 'public'\);/);
  const plugin = read('vite.static-pages.ts');
  assert.match(plugin, /`<style id="\$\{STATIC_STYLE_ELEMENT_ID\}">\$\{QUIET_STATIC_CSS\}<\/style>`/);
  assert.match(plugin, /function quietHtml\(base: string, p: PageSpec\): string \{[\s\S]*?html = html\.replace\(\/<noscript>\[\\s\\S\]\*\?<\\\/noscript>\/, ''\);\s*return html\.replace\('<div id="root">', `\$\{frame\(p\.body, p\.breadcrumbs, true\)\}\\n    <div id="root">`\);/);
  // The app removes the copy once it has drawn, as it does for the Step 93 pages.
  assert.match(read('src/components/shared/Seo.tsx'), /releaseStaticPage\(\)/);
  // Ten pages and the homepage, each under its own switch of Website > Pages.
  for (const [path, key] of [['/about', 'about'], ['/people/alumni', 'alumni'], ['/people/members', 'team'], ['/join', 'join'], ['/events', 'events'],
    ['/partnerships', 'partners'], ['/company-relations', 'partnerships'], ['/readings', 'readings'], ['/statute', 'statute'], ['/contacts', 'contacts']]) {
    assert.match(plugin, new RegExp(`quiet\\('${path}', '${key}', pageDataKey\\.`), `${path} is written, unless ${key} is hidden`);
  }
  assert.match(plugin, /if \(!meta \|\| meta\.noindex \|\| \(hideKey && d\.hidden\.has\(hideKey\)\)\) return;/, 'a hidden page gets no copy');
  // The fallback menu of index.html names no address that only sends the reader on.
  const menu = /<noscript>([\s\S]*?)<\/noscript>/.exec(html)[1];
  assert.doesNotMatch(menu, /href="\/(numbers|people|members)"/);
  assert.match(menu, /href="\/track-record"/);
  assert.ok(wordCount(textOf(menu)) < 90, 'a menu, not a second description of the Society');
});

test('a build: every public page has its own words in its HTML, and the app still starts as it did', { skip: NO_BUILD }, () => {
  const page = (p) => readFileSync(join(DIST, p === '/' ? 'index.html' : `${p.slice(1)}/index.html`), 'utf8');
  // The copy ends where the homepage's first screen (a template no reader is shown as text) or the app's root begins.
  const block = (html) => html.slice(html.indexOf('<div id="mims-static"'), html.indexOf('<div id="root">')).replace(/<template id="mims-home">[\s\S]*?<\/template>/, '');
  assert.deepEqual(built.quiet_pages, ['/about', '/people/alumni', '/people/members', '/join', '/events', '/partnerships', '/company-relations', '/readings', '/statute', '/contacts']
    .filter((p) => !built.hidden.includes(p.slice(1))));
  assert.equal(built.home_page, true);
  const numbers = JSON.parse(/<script type="application\/json" id="mims-key-numbers">([\s\S]*?)<\/script>/.exec(page('/'))[1]);
  const network = S.networkFigures(numbers);
  const seen = new Map();
  for (const p of ['/', ...built.quiet_pages]) {
    const html = page(p);
    assert.equal((html.match(/<div id="mims-static"/g) ?? []).length, 1, `${p}: one copy`);
    assert.ok(html.includes(`<style id="mims-static-style">${D.QUIET_STATIC_CSS}</style>`), `${p}: quiet while the app draws`);
    assert.ok(html.indexOf('<div id="mims-static"') < html.indexOf('<div id="root">'), `${p}: before the app's root`);
    assert.ok(html.includes('<div id="root"><div id="initial-loader"'), `${p}: the loader, as everywhere`);
    assert.match(html, p === '/' ? /s\.type='module';s\.crossOrigin='';s\.src="\/assets\/index-[^"]+\.js"/ : /<script type="module" crossorigin src="\/assets\/index-[^"]+\.js"><\/script>/, `${p}: the app starts as it always did`);
    assert.doesNotMatch(html, /<noscript>/, `${p}: no menu beside a page that can be read`);
    const copy = block(html);
    assert.equal((copy.match(/<h1\b/g) ?? []).length, 1, `${p}: one main heading`);
    assert.ok(!copy.includes('—'), `${p}: no em dash`);
    assert.doesNotMatch(copy, /class="[^"]*\b(sr-only|hidden|invisible|opacity-0)\b|style="[^"]*(display:\s*none|visibility:\s*hidden|font-size:\s*0)/, `${p}: nothing in the copy is hidden from people`);
    assert.ok(wordCount(textOf(copy)) >= 150, `${p}: ${wordCount(textOf(copy))} words of its own`);
    const title = /<title>([^<]*)<\/title>/.exec(html)[1];
    assert.ok(!seen.has(title), `${p} and ${seen.get(title)} share a title`);
    seen.set(title, p);
    assert.match(html, new RegExp(`<link data-rh="true" rel="canonical" href="https://minervaims\\.org${p === '/' ? '/?' : p}"`), `${p}: its own address as canonical`);
  }
  // Two pages no longer look alike to a reader without JavaScript.
  const texts = ['/', ...built.quiet_pages].map((p) => bare(textOf(block(page(p)))));
  assert.equal(new Set(texts).size, texts.length);
  // The alumni network, counted from the registry, on the homepage, Join and Alumni.
  for (const p of ['/', '/join', '/people/alumni'].filter((x) => x === '/' || built.quiet_pages.includes(x))) {
    const text = textOf(block(page(p)));
    assert.ok(text.includes(S.networkCount(network, "Minerva's")), `${p}: how large the network is`);
    assert.ok(text.includes(S.NETWORK_PRIVATE), `${p}: and that its directory is not public`);
  }
  // The homepage's first screen is still the app's own, drawn from the template.
  assert.match(page('/'), /<template id="mims-home">/);
  // The About page says what the members do and says it in Italian.
  if (built.quiet_pages.includes('/about')) {
    const about = block(page('/about'));
    assert.ok(textOf(about).includes(S.SOCIETY_WHAT) && textOf(about).includes(S.SOCIETY_SHORT_IT));
    assert.ok(textOf(about).includes(W.ABOUT.structure.former));
  }
  // Join carries its questions as structured data too.
  if (built.quiet_pages.includes('/join')) assert.match(page('/join'), /"@type":"FAQPage"/);
});

test('a build: a retired address sends the reader on, and the sitemap lists pages that exist', { skip: NO_BUILD }, async () => {
  const cards = await load('src/lib/seo/share-cards.ts', 'share-cards').catch(() => null);
  const aliases = cards?.SHARE_ALIASES ?? { '/numbers': '/track-record', '/people': '/people/members', '/members': '/people/members', '/members/team': '/people/members', '/members/alumni': '/people/alumni' };
  assert.equal(built.retired_addresses, Object.keys(aliases).length);
  const xml = readFileSync(join(DIST, 'sitemap.xml'), 'utf8');
  const listed = new Map([...xml.matchAll(/<loc>https:\/\/minervaims\.org([^<]*)<\/loc>\s*<lastmod>([^<]*)<\/lastmod>/g)].map((m) => [m[1] || '/', m[2]]));
  for (const [from, to] of Object.entries(aliases)) {
    const html = readFileSync(join(DIST, from.slice(1), 'index.html'), 'utf8');
    assert.ok(html.includes(`<meta http-equiv="refresh" content="0; url=${to}" />`), `${from}: without JavaScript`);
    assert.ok(html.includes(`location.replace(${JSON.stringify(to)}+location.search+location.hash)`), `${from}: with it, keeping the query and the anchor`);
    assert.ok(html.includes(`<link rel="canonical" href="https://minervaims.org${to}" />`), `${from}: the page it opens is the canonical one`);
    assert.match(html, new RegExp(`<a href="${to}"`), `${from}: a link a person can follow`);
    assert.doesNotMatch(html, /<script type="module"|id="root"|id="mims-static"|id="mims-home"/, `${from}: no page of its own`);
    assert.ok(html.length < 6000, `${from}: a small page`);
    assert.ok(!listed.has(from), `${from} is not in the sitemap`);
  }
  for (const p of ['/', ...built.quiet_pages]) {
    assert.ok(listed.has(p), `${p} is in the sitemap`);
    assert.ok(listed.get(p) >= W.CONTENT_UPDATED, `${p}: changed on ${listed.get(p)}, not before its words did`);
  }
  for (const key of built.hidden) assert.ok(![...listed.keys()].some((p) => p === `/${key}`), `the hidden page /${key} is not in the sitemap`);
  // The pages do not all carry one date (the build's): each has its own.
  const pages = [...listed.entries()].filter(([p]) => !/^\/archive\/[^/]+$/.test(p));
  assert.ok(new Set(pages.map(([, d]) => d)).size >= 3, 'the pages give their own dates');
});

// ---------------------------------------------------------------- 5
test('llms.txt is written from the same words, and the stored file is that function\'s own output', { skip: false }, () => {
  assert.equal(read('public/llms.txt'), L.llmsText(null, '', null), 'public/llms.txt: regenerate it from llmsText(null, "", null)');
  const withFigures = L.llmsText(SNAP, '2026-12-12T09:00:00Z', [{ group_label: 'Eligibility', group_order: 1, sort_order: 1, question: 'A synthetic question about joining?', answer: 'The synthetic answer to it.' }]);
  assert.ok(withFigures.startsWith(`# ${S.SOCIETY_NAME}\n\n> ${S.SOCIETY_SHORT} `));
  for (const line of [...S.societyLong(SNAP), ...S.societyLongIt(SNAP), ...S.SOCIETY_IS_NOT, W.ABOUT.structure.former, W.ALUMNI.figures.recorded]) assert.ok(withFigures.includes(line), line.slice(0, 60));
  assert.ok(withFigures.includes('A synthetic question about joining?') && withFigures.includes('The synthetic answer to it.'));
  assert.ok(withFigures.includes(`](https://minervaims.org${W.CAREERS_LINK.href})`));
  assert.match(withFigures, /on 2026-12-12: nothing here is said only to machines\./);
  for (const text of [withFigures, read('public/llms.txt')]) {
    assert.ok(!text.includes('—'), 'no em dash');
    assert.doesNotMatch(text, /buy side|rather than transaction|investment research and portfolio management/i);
    assert.match(text, /The alumni directory is private by design\./);
    assert.doesNotMatch(text, /\/numbers\b|\/members\/alumni/, 'no retired address');
  }
  // The stored file carries no figure of the network: it cannot know the registry.
  assert.ok(read('public/llms.txt').includes(S.networkCount(S.networkFigures(null))));
  assert.match(read('vite.static-pages.ts'), /emit\('llms\.txt', llmsText\(numbers, builtAt, d\.faqs\)\);/);
});

test('a build: llms.txt carries the registry\'s figures and the published questions', { skip: NO_BUILD }, () => {
  const text = readFileSync(join(DIST, 'llms.txt'), 'utf8');
  const numbers = JSON.parse(/<script type="application\/json" id="mims-key-numbers">([\s\S]*?)<\/script>/.exec(readFileSync(join(DIST, 'index.html'), 'utf8'))[1]);
  assert.ok(text.includes(S.networkSentence(S.networkFigures(numbers))), 'the network, with the figures the pages show');
  assert.ok(text.includes(S.SOCIETY_SHORT) && text.includes(S.SOCIETY_SHORT_IT));
  assert.match(text, new RegExp(`on ${built.built_at.slice(0, 10)}: nothing here is said only to machines\\.`));
});

// ---------------------------------------------------------------- 6
test('Trade Ideas is a report type of its own, in the code, its mirror and the database', () => {
  assert.equal(read('src/lib/report-meta.ts'), read('supabase/functions/_shared/report-meta.ts'), 'one file, mirrored for the edge functions');
  assert.deepEqual(RM.REPORT_TYPES, ['equity_report', 'investment_outlook', 'trade_ideas', 'macro_report', 'fund_update', 'quant_paper']);
  assert.equal(RM.REPORT_TYPE_LABELS.trade_ideas, 'Trade Ideas');
  assert.equal(RM.DEFAULT_REPORT_TYPE.investment, 'investment_outlook', 'the division keeps its default; trade ideas are chosen');
  const sql = read('supabase/migrations/20270402090000_step133_trade_ideas.sql');
  const bare_sql = sql.replace(/^\s*--.*$/gm, '');
  assert.match(bare_sql, /DROP CONSTRAINT IF EXISTS archive_files_report_type_check;\s*ALTER TABLE public\.archive_files ADD CONSTRAINT archive_files_report_type_check\s+CHECK \(report_type IS NULL OR report_type IN\s+\('equity_report', 'investment_outlook', 'trade_ideas', 'macro_report', 'fund_update', 'quant_paper'\)\);/);
  // A copy first, once; then only the division's default type, only titles that begin "Trade Ideas".
  assert.ok(bare_sql.indexOf('INSERT INTO public.data_backup') < bare_sql.indexOf('UPDATE public.archive_files'), 'the copy before the change');
  assert.match(bare_sql, /AND NOT EXISTS \(SELECT 1 FROM public\.data_backup b\s+WHERE b\.source = 'archive_files' AND b\.row_id = f\.id::text\s+AND b\.reason = 'step133: trade ideas type'\);/);
  assert.equal((bare_sql.match(/f\.report_type = 'investment_outlook'\s+AND f\.title ~\* '\^\\s\*trade ideas\\M'/g) ?? []).length, 2, 'the same rows copied and changed');
  assert.doesNotMatch(bare_sql, /\b(DELETE FROM|TRUNCATE|DROP TABLE)\b/);
  assert.match(bare_sql, /UPDATE public\.archive_files f\s+SET report_type = 'trade_ideas'\s+WHERE/, 'the type is the one thing changed: a report keeps its address');
  assert.equal((bare_sql.match(/UPDATE public\.archive_files/g) ?? []).length, 1);
  assert.match(bare_sql, /UPDATE public\.key_numbers\s+SET label = 'Reports published'\s+WHERE slug = 'investment_outlooks'\s+AND label = 'Global Outlooks published';/);
  // The type is offered wherever a report's type is chosen: the lists come from REPORT_TYPES.
  for (const f of walk('src/components/admin').filter((f) => /report|archive|upload/i.test(f))) {
    assert.doesNotMatch(code(f), /\['equity_report', 'investment_outlook', 'macro_report'/, `${f}: no list of types typed by hand`);
  }
});

test('the migration on a database: only the right reports change, a copy is kept, and a second run changes nothing', { skip: !PG && 'MIMS_PG not set' }, () => {
  const out = psql(`
BEGIN;
INSERT INTO public.archive_files (id, title, file_url, date, division, status, slug, report_type) VALUES
  ('cccc1330-0000-4000-8000-000000000001', 'Trade Ideas - Test 2030', 'x.pdf', '2030-01-01', 'investment', 'published', 'trade-ideas-test-2030-t133', 'investment_outlook'),
  ('cccc1330-0000-4000-8000-000000000002', 'Global Outlook Test 2030', 'x.pdf', '2030-01-02', 'investment', 'published', 'global-outlook-test-2030-t133', 'investment_outlook'),
  ('cccc1330-0000-4000-8000-000000000003', 'Trade Ideas in Equities Test', 'x.pdf', '2030-01-03', 'equity', 'published', 'trade-ideas-equities-t133', 'equity_report'),
  ('cccc1330-0000-4000-8000-000000000004', 'Trade Ideas - Kept As Typed', 'x.pdf', '2030-01-04', 'investment', 'published', 'trade-ideas-kept-t133', 'macro_report'),
  ('cccc1330-0000-4000-8000-000000000005', 'A Tradeideas Lookalike', 'x.pdf', '2030-01-05', 'investment', 'published', 'tradeideas-lookalike-t133', 'investment_outlook');
SELECT 'before=' || string_agg(slug, ',' ORDER BY id) FROM public.archive_files WHERE id::text LIKE 'cccc1330-%';
\\i ${join(ROOT, 'supabase/migrations/20270402090000_step133_trade_ideas.sql')}
\\i ${join(ROOT, 'supabase/migrations/20270402090000_step133_trade_ideas.sql')}
SELECT 'types=' || string_agg(report_type, ',' ORDER BY id) FROM public.archive_files WHERE id::text LIKE 'cccc1330-%';
SELECT 'after=' || string_agg(slug, ',' ORDER BY id) FROM public.archive_files WHERE id::text LIKE 'cccc1330-%';
SELECT 'copies=' || count(*) || ':' || coalesce(max(row_data->>'report_type'), '') FROM public.data_backup WHERE reason = 'step133: trade ideas type' AND row_id LIKE 'cccc1330-%';
SELECT 'check=' || pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'archive_files_report_type_check';
SELECT 'label=' || label FROM public.key_numbers WHERE slug = 'investment_outlooks';
ROLLBACK;
`);
  assert.match(out, /^types=trade_ideas,investment_outlook,equity_report,macro_report,investment_outlook$/m, 'only an Investment Research report titled Trade Ideas that still had the default type');
  const before = /^before=(.+)$/m.exec(out)[1];
  assert.equal(before.split(',').length, 5);
  assert.equal(/^after=(.+)$/m.exec(out)[1], before, 'no address moved');
  assert.match(out, /^copies=1:investment_outlook$/m, 'one copy of the one row changed, taken once');
  assert.match(out, /^check=CHECK .*'trade_ideas'/m);
  assert.match(out, /^label=Reports published$/m);
});

// ---------------------------------------------------------------- 7
test("the scene's own elements are made by a call, so no development server can mark them", () => {
  const beams = code('src/components/shared/Beams.tsx');
  assert.match(beams, /function three\(type: string, props: Record<string, unknown>, \.\.\.children: ReactNode\[\]\) \{\s*return createElement\(type, props, \.\.\.children\);\s*\}/);
  // No tag of the renderer's own is written in the source (a lower-case tag that is not HTML).
  assert.doesNotMatch(beams, /<\/?(group|mesh|ambientLight|directionalLight|pointLight|primitive|planeGeometry|shaderMaterial|meshStandardMaterial|bufferGeometry)\b/);
  for (const el of ['group', 'ambientLight', 'mesh', 'directionalLight']) assert.match(beams, new RegExp(`three\\('${el}', \\{`), el);
  // What is drawn is what the tags drew.
  assert.match(beams, /three\('group', \{ rotation: \[0, 0, THREE\.MathUtils\.degToRad\(rotation\)\] \},/);
  assert.match(beams, /three\('ambientLight', \{ intensity: 1 \}\)/);
  assert.match(beams, /return three\('mesh', \{ ref: mesh, geometry, material \}\);/);
  assert.match(beams, /return three\('directionalLight', \{ ref: dir, color, position, intensity: 1 \}\);/);
});

// ---------------------------------------------------------------- 8
test('the career figures have an address of their own, and a link to an anchor waits for the page', () => {
  assert.deepEqual({ ...W.CAREERS_LINK }, { href: '/track-record#alumni-careers', label: 'Alumni career areas and employers', lead: "Where the Society's alumni work:" });
  assert.equal(W.CAREERS_LINK.href, `/track-record#${W.CAREERS_ANCHOR}`);
  const page = read('src/pages/TrackRecord.tsx');
  assert.match(page, /<h3 id=\{CAREERS_ANCHOR\} className="[^"]*\bscroll-mt-\[120px\]/);
  assert.match(page, /<h3 id=\{FIRMS_ANCHOR\} className="[^"]*\bscroll-mt-\[120px\]/);
  const copy = read('src/lib/static/render.ts');
  assert.match(copy, /\$\{h3\(WHERE_ALUMNI_WORK\.heading, CAREERS_ANCHOR\)\}/);
  assert.match(copy, /\$\{h3\(ALUMNI_FIRMS\.heading, FIRMS_ANCHOR\)\}/);
  // Each division's page leads to them, in the page and in its copy.
  assert.match(read('src/pages/DivisionDetail.tsx'), /data-careers-link[\s\S]{0,200}\{CAREERS_LINK\.lead\}[\s\S]{0,200}<Link to=\{CAREERS_LINK\.href\}/);
  assert.match(copy, /\$\{esc\(CAREERS_LINK\.lead\)\} \$\{link\(CAREERS_LINK\.href, CAREERS_LINK\.label\)\}/);
  // A page that reads its records first has not drawn the anchor when the address arrives.
  const scroll = read('src/components/shared/ScrollToTop.tsx');
  assert.match(scroll, /const ANCHOR_TRIES = 40;/);
  assert.match(scroll, /const ANCHOR_EVERY_MS = 100;/);
  for (const event of ['wheel', 'touchstart', 'keydown', 'mousedown']) assert.ok(scroll.includes(`'${event}'`), `a reader who moves (${event}) is left alone`);
});

test('the page the career links lead to says how many career areas there are once, from the list', async () => {
  // Its note on the tables still said twelve after Step 112 made the areas fourteen.
  const TR = await load('src/lib/track-record-page.ts', 'track-record-page');
  assert.equal(AC.ALUMNI_CAREERS.length, 14);
  assert.equal(AC.ALUMNI_CAREER_COUNT_WORD, 'fourteen');
  const note = TR.TRACK_TABLE_NOTES.find((n) => n.term === AC.WHERE_ALUMNI_WORK.heading);
  assert.ok(note, 'the note on the tables is named as the section is');
  for (const sentence of [AC.WHERE_ALUMNI_WORK.intro, note.text]) {
    const said = [...sentence.matchAll(/in one of (\w+) career areas/g)].map((m) => m[1]);
    assert.deepEqual(said, [AC.ALUMNI_CAREER_COUNT_WORD], sentence);
  }
  for (const file of ['src/lib/alumni-careers.ts', 'src/lib/track-record-page.ts']) {
    assert.doesNotMatch(code(file), /in one of (?!\$\{ALUMNI_CAREER_COUNT_WORD\})\S+ career areas/, `${file} reads the count from the list`);
  }
});

test('a build: the anchors are in the Track Record\'s HTML and every division leads to them', { skip: NO_BUILD }, () => {
  const track = readFileSync(join(DIST, 'track-record/index.html'), 'utf8');
  assert.ok(track.includes(`<h3 id="${W.CAREERS_ANCHOR}"`) && track.includes(`<h3 id="${W.FIRMS_ANCHOR}"`));
  assert.equal((textOf(track).match(/in one of fourteen career areas/g) ?? []).length, 2, 'the section and its note agree');
  assert.doesNotMatch(textOf(track), /in one of twelve career areas/);
  for (const d of ['equity', 'investment', 'macro', 'portfolio', 'quant'].filter((d) => !built.hidden.includes(`division-${d}`))) {
    assert.ok(readFileSync(join(DIST, `divisions/${d}/index.html`), 'utf8').includes(`href="${W.CAREERS_LINK.href}"`), d);
  }
});

// ---------------------------------------------------------------- 9
test('the check of the live site is run by hand, reads as a visitor reads, and keeps nothing', () => {
  const check = read('scripts/discoverability-check.mjs');
  assert.ok(!/\.test\.mjs$/.test('discoverability-check.mjs'), 'never part of the test run');
  for (const f of readdirSync(join(ROOT, 'scripts')).filter((f) => f.endsWith('.test.mjs'))) {
    if (f === 'step133.test.mjs') continue;
    assert.ok(!read(`scripts/${f}`).includes('discoverability-check'), `${f} does not run it`);
  }
  assert.doesNotMatch(check, /method:\s*['"](POST|PUT|PATCH|DELETE)['"]/i, 'it only reads');
  assert.doesNotMatch(check, /apikey|Authorization|service_role|SUPABASE|password/i, 'it signs in nowhere and carries no key');
  assert.match(check, /const ORIGIN = value\('origin', 'https:\/\/minervaims\.org'\)/);
  for (const flag of ['origin', 'rendered', 'out', 'md', 'compare', 'strict']) assert.ok(check.includes(`'${flag}'`), `--${flag}`);
  // The addresses it holds are the pages this step wrote, the retired ones and the files machines read.
  for (const p of ['/', '/about', '/people/alumni', '/people/members', '/join', '/events', '/statute', '/partnerships', '/company-relations', '/readings', '/contacts']) assert.ok(check.includes(`'${p}'`), p);
  assert.ok(!check.includes('—'));
});

test('no em dash in anything this step wrote, and the rules are written down', () => {
  const files = ['src/lib/society-description.ts', 'src/lib/static/pages.ts', 'src/lib/static/llms.ts', 'src/components/alumni/AlumniNetworkFigures.tsx',
    'supabase/migrations/20270402090000_step133_trade_ideas.sql', 'scripts/discoverability-check.mjs', 'public/llms.txt',
    ...readdirSync(join(ROOT, 'src/lib/pages-content')).map((f) => `src/lib/pages-content/${f}`)];
  for (const f of files) assert.ok(!read(f).includes('—'), f);
  const rules = read('AGENTS.md');
  for (const piece of ['src/lib/society-description.ts', 'src/lib/pages-content', 'QUIET_STATIC_CSS', 'scripts/discoverability-check.mjs', 'scripts/step133.test.mjs', 'trade_ideas', 'retiredPage']) {
    assert.ok(rules.includes(piece), `AGENTS.md names ${piece}`);
  }
  assert.match(read('src/components/admin/HowToUse.tsx'), /Step 133/);
});
