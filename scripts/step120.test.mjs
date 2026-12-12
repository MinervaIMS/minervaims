// =====================================================================
// STEP 120.
// ---------------------------------------------------------------------
// 1. The lion: smaller on a phone, larger on a computer, a shadow Safari
//    never cuts, a line that always names the division, at pauses.
// 2. Card pages: the wallpaper stays still behind the card (sign-in,
//    applying, an event's registration, a form, the Division Fit test).
// 3. Division Fit: the welcome's question, its line, its formal note.
// 4. Workspace: People's order, the Time Machine without its rail, the
//    report emails signed by the Operations Team, the advert's platform,
//    every payer in Past collections, the certificate shown as itself,
//    the pack that reads as a button and opens again.
// 5. Career: the trainer's layout and the Tradermath button.
// 6. The public Alumni page: fifty alumni, the access notice, the globe's
//    city figures; alumni accounts read the directory (matrix, database,
//    Privacy Policy).
// 7. Documentation, the rules, no em dash.
//
//   node --test scripts/step120.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step120.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step120-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node',
    alias: { '@': join(ROOT, 'src') }, define: { 'import.meta.env': '{"DEV":false,"PROD":true}' }, logLevel: 'silent',
  });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const PG = process.env.MIMS_PG;
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);
const migration = (suffix) => {
  for (const dir of ['supabase/migrations', 'drizzle/migrations']) {
    let files = [];
    try { files = readdirSync(join(ROOT, dir)); } catch { continue; }
    const f = files.find((x) => x.endsWith(suffix));
    if (f) return `${dir}/${f}`;
  }
  throw new Error(`migration ${suffix} not found`);
};
const MIGRATION = migration('_step120_alumni_and_report_emails.sql');
const css = read('src/index.css');
/** The CSS from a marker to the next top-level block marker. */
const block = (marker) => { const i = css.indexOf(marker); assert.ok(i >= 0, marker); return css.slice(i, i + 9000); };

// ── 1. The lion ─────────────────────────────────────────────────────

test('the lion: a quarter smaller on a phone, a tenth larger on a computer', () => {
  const lion = block('.fit-launcher {');
  assert.match(lion, /--lion: 3\.5625rem;/, 'phone: 4.75rem less a quarter');
  assert.match(css, /--lion: 4\.7919rem;/, 'computer: Step 120\'s 5.6375rem less 15% (Step 121)');
  // A shadow that ends inside the gap Safari's bar leaves (0.75rem = 12px):
  // on a phone the deepest shadow is 6px down with a 14px blur less 4px spread.
  assert.match(lion, /0 6px 14px -4px hsl\(var\(--accent\) \/ 0\.36\)/);
  const launcher = read('src/components/division-fit/FitLauncher.tsx');
  assert.match(launcher, /width=\{90\}/);
});

test('the lion: every line names a Minerva division, and it opens at a pause', async () => {
  const L = await load('src/lib/division-fit-launcher.ts', 'launcher');
  assert.deepEqual([...L.FIT_LAUNCHER_LINES], ['Which division in Minerva is yours?', 'Find your Minerva division', 'Which division suits you best?']);
  for (const line of L.FIT_LAUNCHER_LINES) {
    assert.match(line, /division/, line);
    // Step 127: the President's line is 35 characters; measured in a browser at 360px
    // (EB Garamond 16px), it needs 319.2px of the 320px the pill has (scripts/step119.test.mjs).
    assert.ok(line.length <= 35, `${line} fits a phone`);
  }
  assert.ok(L.FIT_LAUNCHER_TIMING.stillMs > 0 && L.FIT_LAUNCHER_TIMING.minOpenMs >= 2000);
  // Step 121: once a visit by itself, then only when pointed at.
  assert.equal(L.FIT_LAUNCHER_TIMING.perPage, 1);
  assert.equal(L.FIT_LAUNCHER_TIMING.perVisit, 1);
  const launcher = read('src/components/division-fit/FitLauncher.tsx');
  assert.match(launcher, /T\.stillMs/, 'waits for the reader to stop scrolling');
  assert.match(launcher, /T\.minOpenMs/, 'stays long enough to be read');
  assert.doesNotMatch(launcher, /!reducedMotion\(\)/, 'reduced motion shows it without movement rather than never');
  // Nothing written to the browser's storage (the Cookie Policy's list):
  // it only reads whether the cookie banner was answered.
  assert.doesNotMatch(launcher, /(localStorage|sessionStorage)\.setItem/);
});

// ── 2. The still wallpaper ──────────────────────────────────────────

test('card pages: the wallpaper is one still layer, fixed to the screen', () => {
  const layer = read('src/components/shared/WallpaperLayer.tsx');
  assert.match(layer, /className="wall-clip"/);
  assert.match(layer, /wall-pin/);
  for (const f of ['src/components/shared/AuthLayout.tsx', 'src/components/events/EventCardShell.tsx', 'src/components/division-fit/FitShell.tsx']) {
    assert.match(read(f), /<WallpaperLayer base=/, f);
  }
  assert.equal((read('src/pages/Apply.tsx').match(/<WallpaperLayer base=/g) || []).length, 2, 'both screens of applying');
  assert.match(css, /\.wall-pin \{[^}]*position: fixed;/);
  assert.match(css, /html\[data-ios\] \.site-header--card \{ position: absolute; \}/);
  assert.match(css, /html\[data-card-route\] body::after \{ display: none; \}/);
  assert.match(read('index.html'), /if \(ios\) root\.setAttribute\('data-ios', ''\);/);
  const header = read('src/components/layout/Header.tsx');
  assert.match(header, /root\.setAttribute\('data-card-route', ''\);/);
  assert.match(header, /root\.removeAttribute\('data-card-route'\)/, 'taken off when the page is left');
  // Step 121: no scroll-driven pin any more (a bounce showed it moving).
  assert.doesNotMatch(css, /@keyframes wall-pin/);
});

// ── 3. Division Fit ─────────────────────────────────────────────────

test('Division Fit: the question, the line, less than 3 minutes, the formal note', () => {
  // Step 127: the President's new question; the second sentence on its own line; the clause
  // on the application form's preference gone.
  assert.match(read('src/lib/division-fit-progress.ts'), /export const FIT_INTRO_TITLE = 'What division in Minerva suits you best\?';/);
  const page = read('src/pages/DivisionFit.tsx');
  assert.match(page, /\{FIT_INTRO_TITLE\}/);
  assert.ok(page.includes('<span className="block">Your talent has a place at Minerva.</span>'));
  assert.ok(page.includes('<span className="block">Find the division that fits the way you think.</span>'));
  assert.ok(page.includes('Less than 3 minutes'));
  assert.ok(page.includes('This test aims to improve guidance throughout the application process.'));
  assert.ok(!page.includes('only the preference stated in the application form is'));
  assert.doesNotMatch(page, /We’re glad you’re here|We're glad you're here|About three minutes|friendly guide/);
  assert.ok(read('src/components/join/DivisionFitInvite.tsx').includes('Less than 3 minutes'));
  assert.ok(read('src/pages/Apply.tsx').includes('(less than 3 minutes)'));
});

// ── 4. Workspace ────────────────────────────────────────────────────

test('People: Members, Alumni, Time Machine, Network, in every list', async () => {
  const nav = await load('src/lib/workspace-nav.ts', 'nav');
  const people = nav.NAV.find((s) => s.key === 'people');
  const shown = nav.menuItems(people).map((s) => s.label);
  // Step 127: Network Analysis.
  assert.deepEqual(shown, ['Members', 'Alumni', 'Time Machine', 'Network Analysis']);
});

test('Time Machine: no rail of every semester; season, year and Travel stay', () => {
  const tm = read('src/components/admin/TimeMachineConsole.tsx');
  assert.doesNotMatch(tm, /function Rail\(|<Rail\b|tm-rail/);
  assert.doesNotMatch(css, /\.tm-rail/);
  assert.match(tm, /Choose a season and a year, then travel\./);
});

test('report emails: both signed by the Operations Team, stored copies brought in line with a backup', () => {
  const src = read('supabase/functions/_shared/transactional-emails.ts');
  for (const key of ['ws_report_upload_thanks', 'ws_report_media_coverage']) {
    const at = src.indexOf(`${key}:`) >= 0 ? src.indexOf(`${key}:`) : src.indexOf(`'${key}'`);
    assert.ok(at >= 0, key);
    assert.match(src.slice(at, at + 4000), /signature: \[OPERATIONS\]/, key);
  }
  const sql = read(MIGRATION);
  assert.match(sql, /INSERT INTO public\.auto_email_templates_backup[\s\S]*'step120'/);
  assert.match(sql, /\('ws_report_media_coverage', \$s120b0\$/);
  assert.match(sql, /\('ws_report_upload_thanks', \$s120b1\$/);
  assert.match(sql, /WHERE t\.key = v\.key\s+AND t\.body IS DISTINCT FROM v\.body;/, 'only where it differs');
  assert.match(sql, /Operations Team/);
});

test('Ads & spending: the platform is chosen from Instagram, LinkedIn or Other', async () => {
  const A = await load('src/lib/ad-platforms.ts', 'ads');
  assert.deepEqual([...A.AD_PLATFORMS], ['Instagram', 'LinkedIn', 'Other']);
  assert.deepEqual(A.platformChoice('instagram'), { choice: 'Instagram', other: '' });
  assert.deepEqual(A.platformChoice('University newsletter'), { choice: 'Other', other: 'University newsletter' });
  assert.deepEqual(A.platformChoice(''), { choice: '', other: '' });
  assert.equal(A.savedPlatform('  Uni   radio  '), 'Uni radio');
  assert.equal(A.platformValue('Other', '   '), 'Other');
  assert.equal(A.platformValue('', 'x'), null);
  assert.equal(A.platformValue('Other', 'x'.repeat(80)).length, 60);
  const page = read('src/components/admin/AdsRegister.tsx');
  assert.match(page, /data-ad-platform/);
  assert.match(page, /savedPlatform\(form\.platform\)/);
});

test('fees: Past collections list every payer, an advisor marked Outside the register', () => {
  const fn = read('supabase/functions/admin-fees/index.ts');
  assert.match(fn, /outside_register/);
  assert.doesNotMatch(fn.slice(fn.indexOf('outside_register') - 4000, fn.indexOf('outside_register') + 4000), /from\('semester_members'\)\s*\.(insert|upsert|update|delete)/, 'the frozen register is never written');
  assert.match(read('src/lib/ops-api.ts'), /export async function outsideRegisterPayers\(/);
  const page = read('src/components/admin/MembershipFee.tsx');
  assert.match(page, /data-outside-register/);
  assert.match(page, />Outside the register</);
});

test('certificate: shown as itself, from a read that issues nothing', () => {
  const fn = read('supabase/functions/membership-certificate/index.ts');
  assert.match(fn, /'own-preview'/);
  assert.match(fn, /PREVIEW_CODE = 'PREVIEW'/);
  const registry = read('supabase/functions/_shared/activity-registry.ts');
  const reads = registry.slice(registry.indexOf('READS'), registry.indexOf('READS') + 20000);
  assert.match(reads, /'membership-certificate'[^\n]*'own-preview'|own-preview/);
  assert.match(read('src/lib/certificate-api.ts'), /export async function ownCertificatePreview\(/);
  const preview = read('src/components/admin/profile/CertificatePreview.tsx');
  assert.match(preview, /loadPdfJs/);
  assert.match(preview, /data-certificate-preview=\{state\}/);
  assert.doesNotMatch(preview, /localStorage|sessionStorage|indexedDB/, 'kept in memory only');
  const page = read('src/components/admin/profile/MembershipPage.tsx');
  assert.match(page, /<CertificatePreview/);
  assert.doesNotMatch(page, /Certifies your role as/);
  assert.equal((page.match(/xl:flex-1 xl:basis-0/g) || []).length >= 2, true, 'fee and certificate share the row');
});

test('the pack: reads as a button, opens a little more slowly, opens again', async () => {
  const sc = read('src/components/admin/profile/ScratchCode.tsx');
  assert.match(sc, /export const PACK_TIMING = \{ charge: 1140, burst: 460, settle: 840 \}/);
  assert.match(sc, /data-pack-replay/);
  assert.match(sc, />Open again</);
  assert.match(sc, /Reveal code/);
  assert.match(sc, /if \(remembered\.current\) return;/, 'only the first opening is remembered');
  assert.match(css, /@keyframes mpack-tile-sheen/);
  const sheen = css.slice(css.indexOf('@keyframes mpack-tile-sheen'), css.indexOf('@keyframes mpack-tile-sheen') + 240);
  assert.match(sheen, /transform/);
  assert.doesNotMatch(sheen, /\bleft:|\bwidth:/);
});

// ── 5. Career ───────────────────────────────────────────────────────

test('Brainteasers and IB Questions: the trainer, with every record kept', () => {
  const t = read('src/components/admin/career/brainteasers/trainer.tsx');
  for (const name of ['export function TrainerTabs', 'export function ProgressStrip', 'export function TrainerCard']) assert.ok(t.includes(name), name);
  assert.match(t, /data-trainer-continue/);
  const bt = read('src/components/admin/career/brainteasers/Brainteasers.tsx');
  const ib = read('src/components/admin/career/ib/IbQuestions.tsx');
  for (const [name, f] of [['Brainteasers', bt], ['IB', ib]]) {
    assert.match(f, /<ProgressStrip /, name);
    assert.match(f, /<TrainerTabs</, name);
    assert.match(f, /lg:grid-cols-\[minmax\(0,1fr\)_minmax\(300px,380px\)\]/, name);
  }
  const panel = read('src/components/admin/career/brainteasers/ProblemPanel.tsx');
  const qpanel = read('src/components/admin/career/ib/QuestionPanel.tsx');
  for (const f of [panel, qpanel]) {
    assert.match(f, /<TrainerCard/);
    assert.match(f, /<NoteSection pid=/);
    assert.match(f, /data-next-question/);
  }
  assert.match(read('src/components/admin/career/brainteasers/ProblemList.tsx'), /data-question-list/);
});

test('Tradermath: on Brainteasers alone, for those with the code, leading to it', async () => {
  const T = await load('src/lib/tradermath.ts', 'tradermath');
  assert.deepEqual([...T.TRADERMATH_LINES], ['Need more training? Discounted Tradermath is here.', 'Want to level up? Try the full Tradermath.']);
  assert.equal(T.isTradermath({ name: 'TraderMath' }), true);
  assert.equal(T.isTradermath({ name: 'Other', url: 'https://www.tradermath.org' }), true);
  assert.equal(T.isTradermath({ name: 'Bloomberg' }), false);
  assert.ok(T.TRADERMATH_TIMING.everyMs > 40000, 'less often than the lion');
  const launcher = read('src/components/admin/career/brainteasers/TradermathLauncher.tsx');
  assert.match(launcher, /listMemberBenefits/);
  assert.match(launcher, /\?benefit=\$\{/);
  assert.doesNotMatch(launcher, /\{[a-z]+\.code\}/, 'the code itself is never drawn here');
  assert.ok(existsSync(join(ROOT, 'src/assets/tradermath-mark.webp')));
  // Mounted on Brainteasers and nowhere else.
  const users = ['src/components/admin/career/brainteasers/Brainteasers.tsx'];
  const all = execFileSync('grep', ['-rl', '<TradermathLauncher', join(ROOT, 'src')], { encoding: 'utf8' }).trim().split('\n').map((p) => p.replace(`${ROOT}/`, ''));
  assert.deepEqual(all.sort(), users);
  const trm = block('THE TRADERMATH BUTTON (Step 120');
  assert.match(trm, /rgba\(239, ?47, ?5/, 'a shadow in Tradermath\'s colour');
  // The code page lights the sought partner once.
  const benefits = read('src/components/admin/profile/MemberBenefits.tsx');
  assert.match(benefits, /searchParams\.get\('benefit'\)|get\('benefit'\)/);
  assert.match(benefits, /benefit-sought/);
});

// ── 6. The public Alumni page and the directory ─────────────────────

test('the Alumni page: fifty alumni and a notice nobody can miss', () => {
  const page = read('src/pages/Alumni.tsx');
  assert.match(page, /const PUBLIC_ALUMNI_SHOWN = 50;/);
  assert.match(page, /function AlumniAccessCallout\(/);
  // Step 121: once, above the Alumni List, with the line on asking for access.
  assert.equal((page.match(/<AlumniAccessCallout/g) || []).length, 1, 'once on the page');
  // Step 133: the notice's words are in pages-content/alumni.ts, read by the page and its HTML copy.
  assert.match(page, /\{ALUMNI\.access\.after\}/);
  assert.ok(read('src/lib/pages-content/alumni.ts').includes("after: 'with your name, surname, email, year of graduation.',"));
  // Signing in comes back to the directory (return-path.ts accepts the workspace).
  assert.match(page, /<Link to="\/auth" state=\{\{ from: WORKSPACE_ALUMNI \}\}/);
  // A signed-in reader is never sent to a page their role does not open.
  assert.match(page, /const opens = !!user && canView\('people-alumni'\);/);
  assert.match(read(MIGRATION), /ORDER BY graduation_year DESC, surname ASC, name ASC\s+LIMIT 50/);
});

test('the globe: cities from two alumni, figures without a name', async () => {
  const C = await load('src/lib/alumni-cities.ts', 'cities');
  assert.equal(C.ORIGIN_CITY, 'Milan, Italy');
  assert.equal(C.MIN_ALUMNI_FOR_A_CITY, 2);
  for (const city of C.STEP120_DESTINATIONS) assert.ok(C.CITY_COORDS[city], `${city} is on the map`);
  const merged = C.mergeCityStats([
    { city: 'London, United Kingdom', alumni: 3, first_class: 2019, last_class: 2024, companies: [{ name: 'A', alumni: 2 }, { name: 'B', alumni: 1 }], areas: [{ key: 'consulting', alumni: 3 }] },
    { city: 'london', alumni: 1, first_class: 2017, last_class: 2017, companies: [{ name: 'A', alumni: 1 }], areas: [] },
    { city: 'Tokyo, Japan', alumni: 1, first_class: 2022, last_class: 2022, companies: [], areas: [] },
  ]);
  const london = merged.find((c) => c.key === 'London, United Kingdom');
  assert.equal(london.alumni, 4, 'two spellings of one city are one city');
  assert.equal(london.firstClass, 2017);
  assert.deepEqual(london.companies[0], { name: 'A', alumni: 3 });
  const drawn = C.globeDestinations(merged).map((c) => c.key);
  assert.deepEqual(drawn, ['London, United Kingdom'], 'a city with one alumnus is not drawn');
  const sql = read(MIGRATION);
  const fn = sql.slice(sql.indexOf('FUNCTION public.public_alumni_city_stats()'));
  assert.doesNotMatch(fn.slice(0, fn.indexOf('$$;')), /\b(name|surname|linkedin_url|email)\b\s*(,|\))/, 'never a name or a profile');
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.public_alumni_city_stats\(\) TO anon, authenticated;/);
  assert.match(read('src/components/AlumniGlobe.tsx'), /\.rpc\(["']public_alumni_city_stats["']\)/);
});

test('alumni accounts read the directory: matrix, functions, database and Privacy Policy agree', async () => {
  const matrix = await load('src/lib/access/matrix.ts', 'matrix');
  assert.equal(matrix.resolveLevel(['alumni'], 'people-alumni'), 'view');
  assert.ok(!matrix.atLeast(matrix.resolveLevel(['alumni'], 'people-alumni'), 'edit'), 'read-only');
  assert.equal(matrix.atLeast(matrix.resolveLevel(['alumni'], 'events-alumni-calls'), 'view'), false, 'never the alumni calls');
  // Step 128: the alumni's grants are one list, ALUMNI_GRANTS, in both matrices.
  assert.match(read('supabase/functions/_shared/access.ts'), /const ALUMNI_GRANTS: Record<string, Level> = \{[^}]*'people-alumni': 'view'/);
  assert.match(read('supabase/functions/_shared/access.ts'), /\n  alumni: ALUMNI_GRANTS,/);
  const sql = read(MIGRATION);
  assert.match(sql, /WHEN 'people-alumni' THEN ARRAY\[[^\]]*'alumni'\]/);
  assert.match(sql, /'step120 read follows the matrix, not alumni'/);
  assert.match(sql, /NOT \(SELECT public\.has_role\(auth\.uid\(\), %L::public\.app_role\)\)/);
  const policy = read('src/pages/PrivacyPolicy.tsx');
  assert.ok(policy.replace(/\s+/g, ' ').includes('Members with access to the alumni section of the Workspace, and alumni who have asked for a Workspace account, can consult the complete directory.'));
  // Updated again since (Step 125: applications kept four years).
  assert.match(policy, /lastUpdated="December (6th|8th|10th|11th|12th), 2026"/);
});

test('database: fifty alumni, city figures, and the directory without the calls for alumni', { skip: !PG && 'MIMS_PG not set' }, () => {
  const out = psql(['-At'], `
BEGIN;
INSERT INTO public.alumni (name, surname, graduation_year, company, city, career_area)
SELECT 'Test' || g, 'Step120', 2000 + (g % 20), CASE WHEN g % 2 = 0 THEN 'Alpha' ELSE 'Beta' END,
       CASE WHEN g % 3 = 0 THEN 'Lugano, Switzerland' ELSE 'Milan, Italy' END, NULL
  FROM generate_series(1, 70) g;
SELECT 'rows=' || jsonb_array_length(public.public_alumni_directory()->'rows');
SELECT 'lugano=' || (e->>'alumni') FROM jsonb_array_elements(public.public_alumni_city_stats()) e WHERE e->>'city' = 'Lugano, Switzerland';
SELECT 'names=' || count(*) FROM jsonb_array_elements(public.public_alumni_city_stats()) e WHERE e::text ILIKE '%Step120%';
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-00000000a120', 'alumnus.step120@example.org');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000a120', 'alumni');
INSERT INTO public.alumni_calls (alumnus_name) VALUES ('Step120 call');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a120","role":"authenticated"}', true);
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a120', true);
SELECT 'directory=' || (count(*) > 0) FROM public.alumni;
SELECT 'calls=' || count(*) FROM public.alumni_calls;
ROLLBACK;`);
  assert.match(out, /^rows=50$/m);
  assert.match(out, /^lugano=\d+$/m);
  assert.ok(Number(/^lugano=(\d+)$/m.exec(out)[1]) >= 23, 'the test rows are counted in their city');
  assert.match(out, /^names=0$/m, 'no name in the city figures');
  assert.match(out, /^directory=true$/m, 'an alumni account reads the directory');
  assert.match(out, /^calls=0$/m, 'and never the old alumni calls');
});

// ── 7. Documentation, the rules, no em dash ─────────────────────────

test('documentation: help, manual, How To Use and the rules say what changed', () => {
  const guide = read('src/lib/workspace-guide.ts');
  for (const id of ["id: 'layout', title: 'How the page is laid out'", "id: 'tradermath', title: 'The Tradermath button'", "id: 'platform', title: 'The platform'"]) assert.ok(guide.includes(id), id);
  assert.ok(guide.includes('Outside the register'));
  assert.ok(guide.includes('Open again, beside Copy'));
  assert.ok(guide.includes('Since Step 120 alumni with a Workspace account read the directory too'));
  assert.doesNotMatch(guide, /press a semester on the rail/);
  const manual = read('src/lib/workspace-manual.ts');
  assert.doesNotMatch(manual, /press a semester on the rail/);
  assert.ok(manual.includes('fifty most recent alumni'));
  assert.ok(manual.includes('People, Alumni is the complete alumni directory, to read (Step 120)'));
  const how = read('src/components/admin/HowToUse.tsx');
  const recent = how.slice(how.indexOf('const RECENT_IMPROVEMENTS = ['));
  assert.ok(recent.indexOf('(Step 120)') > 0 && recent.indexOf('(Step 120)') < recent.indexOf('(Step 119)'), 'Step 120 first');
  const agents = read('AGENTS.md');
  for (const w of ['WallpaperLayer', 'public_alumni_city_stats', 'TradermathLauncher', 'outside_register', 'own-preview', 'src/lib/ad-platforms.ts', 'FIT_INTRO_TITLE']) assert.ok(agents.includes(w), w);
});

test('no em dash in anything Step 120 wrote', () => {
  for (const f of [
    'src/components/shared/WallpaperLayer.tsx', 'src/lib/ad-platforms.ts', 'src/lib/alumni-cities.ts', 'src/lib/tradermath.ts',
    'src/components/admin/career/brainteasers/TradermathLauncher.tsx', 'src/components/admin/career/brainteasers/trainer.tsx',
    'src/components/admin/profile/CertificatePreview.tsx', 'src/pages/Alumni.tsx',
    'src/components/division-fit/FitLauncher.tsx', 'src/lib/division-fit-launcher.ts', 'src/pages/DivisionFit.tsx',
    'src/components/admin/profile/ScratchCode.tsx', 'src/components/admin/TimeMachineConsole.tsx', 'src/components/admin/AdsRegister.tsx',
    'src/components/admin/MembershipFee.tsx', 'supabase/functions/membership-certificate/index.ts',
    MIGRATION, 'scripts/step120.test.mjs', 'AGENTS.md',
  ]) assert.ok(!read(f).includes(EM_DASH), f);
  // The globe's header has two of its own from before Step 120; nothing more.
  assert.ok((read('src/components/AlumniGlobe.tsx').match(new RegExp(EM_DASH, 'g')) || []).length <= 2, 'AlumniGlobe.tsx');
  // The fee function has two of its own from before too.
  assert.ok((read('supabase/functions/admin-fees/index.ts').match(new RegExp(EM_DASH, 'g')) || []).length <= 2, 'admin-fees');
  // What Step 120 added to the long files.
  const guide = read('src/lib/workspace-guide.ts');
  for (const id of ["id: 'layout', title: 'How the page is laid out'", "id: 'tradermath'", "id: 'platform'"]) {
    const at = guide.indexOf(id);
    assert.ok(!guide.slice(at, guide.indexOf('},', at)).includes(EM_DASH), id);
  }
  const how = read('src/components/admin/HowToUse.tsx');
  for (const line of how.split('\n').filter((l) => l.includes('(Step 120)'))) assert.ok(!line.includes(EM_DASH), line.slice(0, 60));
});
