// Step 129: the site feels solid. Each test fails if its fix is undone.
//
//   1. The card pages (sign in, the password pages, applying, an event's
//      registration, a form): one list, read by the head script of
//      index.html, RouteChrome, the Header and the page loader, so the
//      first ground is the wallpaper's and never turns purple, white, dark.
//   2. The sign-in card: the seal travels inside the page's code (16 kB,
//      not a 630 kB file) and the beams arrive after the card, never
//      holding it back (three.js stays out of the card's code).
//   3. The eleven public pages that wait for their photograph ask for it
//      at the width it is drawn (heroImage), not the stored 1 to 3 MB file.
//   4. Lists that can outgrow the data API's 1,000 rows are read whole
//      (read-all.ts, one file for the pages and the functions).
//   5. No web font is requested from Google.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step129-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node',
    alias: { '@': join(ROOT, 'src') }, logLevel: 'silent',
  });
  return import(pathToFileURL(out).href + `?t=${Date.now()}`);
};
const DIST = process.env.DIST ? join(ROOT, process.env.DIST) : null;

// ---------------------------------------------------------------- 1
test('one list of card pages, and the head script carries the same one', async () => {
  const cards = await load('src/lib/card-routes.ts', 'card-routes');
  const html = read('index.html');
  const exact = JSON.parse(html.match(/var cardExact = (\[[^\]]*\]);/)[1].replace(/'/g, '"'));
  assert.deepEqual(exact, [...cards.CARD_ROUTES_EXACT], 'index.html keeps the same exact list');
  const patterns = html.match(/var cardPatterns = \[(.*)\];/)[1];
  for (const re of cards.CARD_ROUTE_PATTERNS) assert.ok(patterns.includes(String(re)), `index.html has ${re}`);
  assert.equal((patterns.match(/\/\^/g) || []).length, cards.CARD_ROUTE_PATTERNS.length, 'and no other pattern');
  for (const p of ['/auth', '/auth/', '/apply', '/events/x/register', '/events/x/cancel', '/forms/abc', '/verify/c0de', '/e/ab', '/f/cd', '/join/division-fit']) {
    assert.ok(cards.isCardRoute(p), `${p} is a card page`);
  }
  for (const p of ['/', '/join', '/events', '/workspace', '/archive/x', '/forms']) assert.ok(!cards.isCardRoute(p), `${p} is not`);
  assert.equal(cards.CARD_GROUND, '#05030F');
});

test('the first ground of a card page is the wallpaper colour, from the head', () => {
  const html = read('index.html');
  assert.match(html, /if \(card\) root\.setAttribute\('data-card-route', ''\)/);
  assert.match(html, /html\[data-card-route\]\{background-color:#05030F;\}/);
  assert.match(html, /html\[data-card-route\] #initial-loader\{background:#05030F;\}/, 'the phone loader waits on the same colour');
  assert.match(html, /card \? '#05030F'/, 'and the browser bar is coloured to match');
});

test('the phone intro never plays before a card page', () => {
  assert.match(read('src/App.tsx'), /if \(isCardRoute\(window\.location\.pathname\)\) return false;\s*return !sessionStorage\.getItem\(PRELOADER_KEY\);/);
});

test('RouteChrome, the Header and the page loader read the shared list', () => {
  const chrome = read('src/components/shared/RouteChrome.tsx');
  assert.match(chrome, /from '@\/lib\/card-routes'/);
  assert.match(chrome, /toggleAttribute\('data-card-route', isCardRoute\(pathname\)\)/);
  assert.doesNotMatch(chrome, /AUTH_LIKE/, 'no list of its own');
  const header = read('src/components/layout/Header.tsx');
  assert.match(header, /from "@\/lib\/card-routes"/);
  assert.doesNotMatch(header, /CARD_ROUTES_EXACT = new Set/, 'no list of its own');
  const loader = read('src/components/shared/PageLoader.tsx');
  assert.match(loader, /isCardRoute\(window\.location\.pathname\)/, 'decided from the address being opened');
  assert.match(loader, /onCard \? CARD_GROUND : '#FFFFFF'/);
  assert.match(loader, /onCard \? logoWhiteAsset : logoColorAsset/);
});

// ---------------------------------------------------------------- 2
test('the seal on the white cards is small and carried in the code', () => {
  const size = statSync(join(ROOT, 'src/assets/card-lockup.webp')).size;
  assert.ok(size < 20 * 1024, `card-lockup.webp is ${size} bytes`);
  assert.match(read('vite.config.ts'), /assetsInlineLimit: \(file: string\) => \(\/\[\\\\\/\]card-lockup\\\.webp\$\/\.test\(file\) \? true : undefined\)/);
  assert.match(read('src/lib/card-lockup.ts'), /import lockup from '@\/assets\/card-lockup\.webp';/);
  for (const f of ['src/components/shared/AuthLayout.tsx', 'src/components/shared/LegalLayout.tsx', 'src/pages/Apply.tsx']) {
    const s = read(f);
    assert.match(s, /CARD_LOCKUP_SIZE/, `${f} draws the seal with its size`);
    assert.doesNotMatch(s, /legal-hero-logo/, `${f} no longer loads the 630 kB file`);
  }
  for (const f of ['src/pages/Apply.tsx', 'src/components/shared/EventPosterPlaceholder.tsx']) {
    assert.doesNotMatch(read(f), /full_logo_color\.svg/, `${f} no longer loads the 630 kB hosted SVG`);
  }
  for (const f of ['src/components/events/EventCardShell.tsx', 'src/pages/DivisionFit.tsx', 'src/pages/NotFound.tsx']) {
    assert.match(read(f), /sizedAsset\(fullLogoAsset\.url, \d+\)/, `${f} asks for the seal at its drawn width`);
  }
});

test('the beams never hold the card back', () => {
  for (const f of ['src/components/shared/AuthLayout.tsx', 'src/components/events/EventCardShell.tsx']) {
    const s = read(f);
    assert.doesNotMatch(s, /import Beams from/, `${f} does not import three.js`);
    assert.match(s, /<BeamsBackground/, `${f} draws the deferred beams`);
  }
  const bg = read('src/components/shared/BeamsBackground.tsx');
  assert.match(bg, /lazy\(\(\) => import\('\.\/Beams'\)\)/);
  // Step 132: the still picture stands in where the beams cannot run, never under them.
  assert.match(bg, /<AmbientGround kind="beams" \/>/, 'the still picture is kept for where the beams cannot run');
  assert.match(bg, /opacity: painted \? 1 : 0/, 'the canvas fades in on its first drawn frame');
  assert.match(bg, /perfMode\(\) === 'lite'/);
  assert.match(read('src/components/shared/Beams.tsx'), /<FirstFrame onReady=\{onReady\} \/>/);
});

test('in the build, the card pages load no three.js and carry the seal', { skip: !DIST && 'set DIST to check a build' }, () => {
  const assets = join(DIST, 'assets');
  const files = readdirSync(assets);
  const auth = files.find((f) => /^AuthLayout-.*\.js$/.test(f));
  assert.ok(auth, 'AuthLayout chunk');
  const imports = readFileSync(join(assets, auth), 'utf8').match(/from"\.\/[^"]+"/g) || [];
  assert.ok(!imports.some((i) => /\/Beams-/.test(i)), 'AuthLayout does not import the Beams chunk');
  const lockup = files.find((f) => /^card-lockup-.*\.js$/.test(f));
  assert.ok(lockup, 'the seal module');
  assert.match(readFileSync(join(assets, lockup), 'utf8'), /data:image\/webp;base64,/);
});

// ---------------------------------------------------------------- 3
test('every page that waits for its photograph asks for it at its drawn width', () => {
  const pages = readdirSync(join(ROOT, 'src/pages')).filter((f) => /\.tsx$/.test(f));
  let gated = 0;
  for (const f of pages) {
    const s = read(`src/pages/${f}`);
    if (!/useImagePreload\(/.test(s) || !/BgAsset/.test(s)) continue;
    gated += 1;
    const raw = s.match(/= [a-zA-Z]+BgAsset\.url;/g) || [];
    assert.equal(raw.length, 0, `${f} passes a stored photograph without a width`);
    assert.ok(/heroImage\(|sizedAsset\(/.test(s), `${f} goes through asset-image.ts`);
  }
  assert.ok(gated >= 11, `${gated} gated pages`);
  const img = read('src/lib/asset-image.ts');
  assert.match(img, /HERO_IMAGE_WIDTH = 1920/);
  assert.match(img, /HERO_IMAGE_WIDTH_PHONE = 1200/);
});

test('heroImage asks the image host for a width', async () => {
  const m = await load('src/lib/asset-image.ts', 'asset-image');
  assert.equal(m.heroImage('/__l5e/assets-v1/x/a.webp'), '/__l5e/assets-v1/x/a.webp?w=1920');
  assert.equal(m.heroImage('/local.webp'), '/local.webp', 'a local file is left alone');
});

// ---------------------------------------------------------------- 4
test('read-all: one file for the pages and the functions, reading every page', async () => {
  assert.equal(read('src/lib/read-all.ts'), read('supabase/functions/_shared/read-all.ts'));
  const { readAll, API_ROW_CAP } = await load('src/lib/read-all.ts', 'read-all');
  assert.equal(API_ROW_CAP, 1000);
  const rows = Array.from({ length: 2345 }, (_, i) => i);
  const asked = [];
  const out = await readAll(async (from, to) => { asked.push([from, to]); return { data: rows.slice(from, to + 1), error: null }; });
  assert.equal(out.data.length, 2345);
  assert.deepEqual(asked, [[0, 999], [1000, 1999], [2000, 2999]]);
  const exact = await readAll(async (from, to) => ({ data: rows.slice(0, 2000).slice(from, to + 1), error: null }));
  assert.equal(exact.data.length, 2000, 'a last empty page ends it');
  const failed = await readAll(async (from) => (from ? { data: null, error: { message: 'x' } } : { data: rows.slice(0, 1000), error: null }));
  assert.deepEqual(failed.error, { message: 'x' }, 'an error is returned, never swallowed');
});

test('the lists that can outgrow 1,000 rows are read whole', () => {
  const uses = {
    'supabase/functions/admin-users/index.ts': ["from('profiles').select('id, email, full_name, created_at')", "from('user_roles').select('id, user_id, role, division')", "from('applications').select('user_id').order('id')", "from('members').select('id, user_id, email, photo_url"],
    'supabase/functions/admin-applications/index.ts': ["from('applications').select('*')", "from('applications')\n          .select('id, email"],
    'supabase/functions/admin-fees/index.ts': ["from('semester_members')"],
    'supabase/functions/internal-forms/index.ts': ["from('internal_form_responses').select('form_id, paid')"],
    'supabase/functions/admin-treasury/index.ts': ["from('treasury_entries')"],
    'supabase/functions/membership-certificate/index.ts': ["from('semester_members')"],
    'src/components/admin/NewsletterManagement.tsx': ["\n      .from('newsletter_subscribers')"],
    'src/components/admin/AlumniManagement.tsx': ["\n        .from('alumni')"],
    'src/components/admin/MembershipFee.tsx': ["from('semester_members')"],
  };
  for (const [f, needles] of Object.entries(uses)) {
    const s = read(f);
    for (const n of needles) {
      const at = s.indexOf(n);
      assert.ok(at > 0, `${f}: ${n}`);
      const lineStart = s.lastIndexOf('\n', at - 1) + 1;
      const prevLine = s.lastIndexOf('\n', lineStart - 2) + 1;
      const before = s.slice(prevLine, at);
      assert.match(before, /readAll\(\(from, to\) =>/, `${f}: ${n.trim()} is read through readAll`);
      const after = s.slice(at, at + 400);
      assert.match(after, /\.range\(from, to\)/, `${f}: ${n.trim()} pages with range`);
    }
  }
});

// ---------------------------------------------------------------- 5
test('no web font is requested from Google', () => {
  for (const f of ['src/index.css', 'index.html']) assert.doesNotMatch(read(f), /fonts\.googleapis|fonts\.gstatic/, f);
});

test('Step 129 adds no em dash and keeps its AGENTS rules', () => {
  const files = ['src/lib/card-routes.ts', 'src/lib/card-lockup.ts', 'src/lib/read-all.ts', 'src/components/shared/BeamsBackground.tsx', 'scripts/step129.test.mjs'];
  for (const f of files) assert.ok(!read(f).includes(String.fromCharCode(0x2014)), `${f} has no em dash`);
  const agents = read('AGENTS.md');
  assert.match(agents, /src\/lib\/card-routes\.ts/);
  assert.match(agents, /BeamsBackground/);
  assert.match(agents, /heroImage/);
  assert.match(agents, /read-all\.ts/);
  assert.ok(existsSync(join(ROOT, 'src/assets/seal-clear.webp')));
});
