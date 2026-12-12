// =====================================================================
// STEP 121: the still iPhone wallpaper, the Alumni page's one notice,
// certificates withdrawn at an expulsion, the roll-out lines (once, then
// on pointing), and the workspace's four small motions.
//
//   node --test scripts/step121.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step121.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step121-test');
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
const css = read('src/index.css');
const MIGRATION = 'supabase/migrations/20270104090000_step121_certificates_withdrawn_on_expulsion.sql';

// ── 1. The still wallpaper ──────────────────────────────────────────

test('card pages: the wallpaper is fixed, as tall as the largest viewport, and fades into its base at both edges', () => {
  assert.match(css, /\.wall-pin \{ position: fixed; inset: 0; \}/);
  assert.doesNotMatch(css, /animation-timeline: scroll\(root/, 'no scroll-driven pin: a bounce showed it moving');
  assert.doesNotMatch(css, /@keyframes wall-pin/);
  for (const sel of ['@media (hover: none) and (pointer: coarse) {\n  .wall-pin {', 'html[data-ios] .wall-pin {']) {
    const i = css.indexOf(sel);
    assert.ok(i >= 0, sel);
    assert.match(css.slice(i, i + 200), /bottom: auto; height: 100vh; height: 100lvh; min-height: 100%;/, sel);
  }
  // The picture fades into the colour Safari paints behind its clock and under its tab bar.
  const fade = css.slice(css.indexOf('html[data-ios] .wall-pin::after {'), css.indexOf('html[data-ios] .site-header--card'));
  assert.match(fade, /linear-gradient\(var\(--wall-base\), 45%, transparent\) top/);
  assert.match(fade, /linear-gradient\(transparent, 55%, var\(--wall-base\)\) bottom/);
  // The base is the route's own background (RouteChrome), passed to every card page.
  assert.match(read('src/components/shared/WallpaperLayer.tsx'), /'--wall-base': base, backgroundColor: base/);
  // Step 129: the colour lives in the one list of card pages.
  assert.match(read('src/components/shared/RouteChrome.tsx'), /const AUTH_DARK = CARD_GROUND;/);
  assert.match(read('src/lib/card-routes.ts'), /export const CARD_GROUND = '#05030F';/);
  assert.match(read('src/components/shared/AuthLayout.tsx'), /<WallpaperLayer base="#05030F">/);
});

// ── 2. The Alumni page's one notice ─────────────────────────────────

test('the Alumni page: one notice, under the seal, between the alumni calls and the Alumni List', () => {
  const page = read('src/pages/Alumni.tsx');
  assert.equal((page.match(/<AlumniAccessCallout/g) || []).length, 1);
  const calls = page.indexOf('<AlumniCallsCarousel />');
  const notice = page.indexOf('<AlumniAccessCallout />');
  const list = page.indexOf('id="alumni-list"');
  assert.ok(calls > 0 && calls < notice && notice < list, 'after the calls, before the list');
  assert.match(page, /import footerLogo from '@\/assets\/footer-logo\.svg';/, "the footer's white seal, already on the page");
  assert.match(page, /src=\{footerLogo\}/);
  assert.doesNotMatch(page, /from 'lucide-react';[\s\S]*\bLock\b/);
  // Step 133: the notice's words are in pages-content/alumni.ts, read by the page and its HTML copy.
  const words = read('src/lib/pages-content/alumni.ts');
  assert.match(page, /\{ALUMNI\.access\.before\}\{' '\}/);
  assert.match(page, /\{' '\}\{ALUMNI\.access\.after\}/);
  assert.ok(words.includes("after: 'with your name, surname, email, year of graduation.',"));
  assert.ok(words.includes("before: 'To ask for access, write to',"));
  assert.doesNotMatch(words, /Members, and alumni on request, see the whole/);
  assert.doesNotMatch(page, /Members, and alumni on request, see the whole/);
  // The notice keeps the Society's colour (the coloured logo's purple, the accent token).
  assert.match(page, /className="bg-accent text-accent-foreground px-6 py-7 md:px-10 md:py-9"/);
});

// ── 3. Certificates withdrawn at an expulsion ───────────────────────

test('certificates: the database withdraws them at an expulsion, and they are never restored while it stands', () => {
  const sql = read(MIGRATION);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.certificate_expulsion_backup_step121/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.certificates_withdraw_on_expulsion\(\)/);
  assert.match(sql, /AFTER INSERT OR UPDATE OF membership_status ON public\.members/);
  assert.match(sql, /AFTER UPDATE OF expelled_semester ON public\.people/);
  assert.match(sql, /DROP TRIGGER IF EXISTS members_withdraw_certificates_on_expulsion/);
  assert.match(sql, /ON CONFLICT \(certificate_id\) DO NOTHING/, 'the backup keeps the first copy');
  assert.ok((sql.match(/revoked_at IS NULL/g) || []).length >= 3, 'a withdrawn certificate is never touched again');
  assert.doesNotMatch(sql, /\bDELETE\b|\bDROP TABLE\b/i, 'nothing is deleted');
  // Only the drizzle copy Lovable makes, never a second hand-made one.
  const drizzle = readdirSync(join(ROOT, 'drizzle/migrations')).filter((f) => /step121/.test(f));
  for (const f of drizzle) assert.equal(read(`drizzle/migrations/${f}`), sql, f);

  const fn = read('supabase/functions/membership-certificate/index.ts');
  assert.match(fn, /async function holderExpelled\(/);
  assert.match(fn, /if \(await holderExpelled\(supabase, cert\)\) \{\s*return json\(\{ error: 'The holder was expelled from the Society: this certificate stays withdrawn\.' \}, 409\);/);
  assert.match(fn, /holder_expelled: standing\.get\(r\.id\) === 'expelled'/);
  assert.match(read('src/components/admin/CertificateRegister.tsx'), /r\.status === 'withdrawn' && !r\.holder_expelled \? \[\{ key: 'restore'/);
});

test('database: an expulsion withdraws, the one-off is backed up, and a second run changes nothing', { skip: !PG && 'MIMS_PG not set' }, () => {
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  const out = psql(['-At'], `
    BEGIN;
    INSERT INTO auth.users (id, email) VALUES
      ('12100000-0000-0000-0000-000000000001', 's121a@example.org'),
      ('12100000-0000-0000-0000-000000000002', 's121b@example.org');
    INSERT INTO public.members (id, user_id, first_name, surname, email, membership_status) VALUES
      ('12100000-0000-0000-0000-0000000000a1', '12100000-0000-0000-0000-000000000001', 'Test', 'Expelled', 's121a@example.org', 'active'),
      ('12100000-0000-0000-0000-0000000000a2', '12100000-0000-0000-0000-000000000002', 'Test', 'Active', 's121b@example.org', 'active');
    INSERT INTO public.membership_certificates (code, user_id, member_id, holder_name, role_label, semester_key, semester_label) VALUES
      ('MIMS-26F-T121-0001', '12100000-0000-0000-0000-000000000001', '12100000-0000-0000-0000-0000000000a1', 'Test Expelled', 'Analyst', '2026-fall', 'Fall 2026'),
      ('MIMS-26F-T121-0002', '12100000-0000-0000-0000-000000000001', NULL, 'Test Expelled', 'Senior Analyst', '2026-fall', 'Fall 2026'),
      ('MIMS-26F-T121-0003', '12100000-0000-0000-0000-000000000002', '12100000-0000-0000-0000-0000000000a2', 'Test Active', 'Analyst', '2026-fall', 'Fall 2026');
    UPDATE public.members SET membership_status = 'expelled' WHERE id = '12100000-0000-0000-0000-0000000000a1';
    SELECT string_agg(code || '=' || (revoked_at IS NOT NULL)::text, ',' ORDER BY code) FROM public.membership_certificates WHERE code LIKE 'MIMS-26F-T121-%';
    SELECT count(*) FROM public.membership_certificates WHERE code LIKE 'MIMS-26F-T121-%' AND revoked_reason LIKE 'Withdrawn automatically: the holder was expelled%';
    ROLLBACK;
  `).trim().split('\n').filter((l) => l && !/^(BEGIN|INSERT|UPDATE|ROLLBACK)/.test(l));
  assert.equal(out[0], 'MIMS-26F-T121-0001=true,MIMS-26F-T121-0002=true,MIMS-26F-T121-0003=false', 'by member record and by account; the active member untouched');
  assert.equal(out[1], '2');
});

// ── 4. The roll-out lines: once, then on pointing ───────────────────

test('the lion: once a visit by itself, then on pointing; 15% smaller on a computer', async () => {
  const L = await load('src/lib/division-fit-launcher.ts', 'launcher');
  assert.equal(L.FIT_LAUNCHER_TIMING.perVisit, 1);
  assert.equal(L.FIT_LAUNCHER_TIMING.perPage, 1);
  const i = css.indexOf('Step 121: 15% smaller than Step 120');
  assert.ok(i > 0);
  assert.match(css.slice(i, i + 160), /\.fit-launcher \{ --lion: 4\.7919rem; right: 2rem; bottom: 2rem; \}/);
  assert.ok(Math.abs(5.6375 * 0.85 - 4.7919) < 0.001);
  // Pointing (or the keyboard) still opens it at any time.
  const launcher = read('src/components/division-fit/FitLauncher.tsx');
  assert.match(launcher, /onMouseEnter=\{\(\) => setPointed\(true\)\}/);
  assert.match(launcher, /const open = autoOpen \|\| pointed;/);
});

test('Tradermath: once each time Brainteasers is opened, then on pointing', async () => {
  const T = await load('src/lib/tradermath.ts', 'tradermath');
  assert.equal(T.TRADERMATH_TIMING.perPage, 1);
  const btn = read('src/components/admin/career/brainteasers/TradermathLauncher.tsx');
  assert.match(btn, /onMouseEnter=\{\(\) => setPointed\(true\)\}/);
  assert.match(btn, /if \(opened\.current >= T\.perPage/);
});

test('the help button: its line on a computer only, once a session, then on pointing, nothing stored', async () => {
  const H = await load('src/lib/help-rollout.ts', 'help-rollout');
  assert.equal(H.HELP_ROLLOUT_LINE, 'Guided tours and help for this page');
  assert.equal(H.HELP_ROLLOUT_MEDIA, '(min-width: 1024px) and (hover: hover) and (pointer: fine)');
  // A session is the account and the moment it signed in: a new sign-in is a new session.
  const a = H.helpRolloutKey({ id: 'u1', last_sign_in_at: '2026-12-01T09:00:00Z' });
  const b = H.helpRolloutKey({ id: 'u1', last_sign_in_at: '2026-12-06T09:00:00Z' });
  assert.notEqual(a, b);
  assert.equal(H.helpRolledFor(a), false);
  H.noteHelpRolled(a);
  assert.equal(H.helpRolledFor(a), true);
  assert.equal(H.helpRolledFor(b), false);
  assert.equal(H.helpRolloutKey(null), null);

  const sys = read('src/components/admin/help/HelpSystem.tsx');
  assert.match(sys, /window\.matchMedia\?\.\(HELP_ROLLOUT_MEDIA\)\.matches/);
  assert.match(sys, /className=\{`ws-help-roll\$\{lineOut \? ' is-open' : ''\}`\}/);
  assert.match(sys, /onMouseEnter=\{\(\) => setPointed\(true\)\}/);
  for (const f of ['src/lib/help-rollout.ts', 'src/components/admin/help/HelpSystem.tsx']) {
    assert.doesNotMatch(read(f), /(localStorage|sessionStorage)\.setItem/, f);
  }
  // Hidden by default; drawn only on a computer with a mouse and never beside the phone's dock.
  assert.match(css, /\.ws-help-roll \{ display: none; \}/);
  const block = css.slice(css.indexOf("THE HELP BUTTON'S LINE (Step 121"), css.indexOf("THE WORKSPACE'S SMALL MOTIONS (Step 121"));
  assert.match(block, /@media \(min-width: 1024px\) and \(hover: hover\) and \(pointer: fine\) \{\s*html:not\(\[data-ws-dock\]\) \.ws-help-roll \{/);
  for (const m of block.matchAll(/clip-path: (inset\([^;]*\));/g)) {
    assert.doesNotMatch(m[1], /9999px/, `never a radius Safari draws square: ${m[0]}`);
    assert.match(m[1], /round var\(--r\)/);
  }
});

// ── 5. The workspace's small motions ────────────────────────────────

test('motions: the four, transform and opacity only, off under reduced motion, never cancelled by the hover rule', async () => {
  const M = await load('src/lib/motion.ts', 'motion');
  assert.equal(M.direction('2026-11-01', '2026-12-01'), 1);
  assert.equal(M.direction('2026-12-01', '2026-11-01'), -1);
  assert.equal(M.direction('2026-12-01', '2026-12-01'), 0);
  assert.equal(M.prefersLessMotion(), false, 'no window: the question is answered without browser access');

  const ws = read('src/pages/MinervaWorkspace.tsx');
  assert.match(ws, /const glide = useGlideMarker\(submenuList, submenuOpen \? glideKey : null\);/);
  assert.match(ws, /data-glide=\{si\.key\}/);
  // The hook sits above the page's early returns (React's rules of hooks).
  assert.ok(ws.indexOf('useGlideMarker(submenuList') < ws.indexOf('if (user && !rolesLoaded && !isCandidate) return <PageLoader />;'));
  const marker = read('src/components/admin/motion/useGlideMarker.ts');
  // Step 124: the band is drawn in the page's own item (always on it) and
  // the glide is played from the item left, so a wrong measurement can only
  // move where the glide starts.
  assert.match(marker, /band\.animate\(/);
  assert.match(ws, /\{isActive && glide && \(\s*<span aria-hidden="true" className="ws-glide" data-ws-glide data-motion>/);

  const search = read('src/components/admin/WorkspaceSearch.tsx');
  assert.match(search, /growFrom\(panelRef\.current, triggerRef\.current\?\.getBoundingClientRect\(\) \?\? null, 280\)/);
  assert.match(search, /ref=\{panelRef\}\s*data-motion/);
  assert.match(read('src/components/admin/AlumniManagement.tsx'), /useFlipList\(/);
  const cal = read('src/components/admin/WorkspaceCalendar.tsx');
  assert.match(cal, /<div key=\{cursor\} className=\{monthTravel\} data-motion>/);

  const block = css.slice(css.indexOf("THE WORKSPACE'S SMALL MOTIONS (Step 121"));
  for (const kf of block.matchAll(/@keyframes [\w-]+ \{([^\n]*)\}/g)) {
    assert.doesNotMatch(kf[1], /\b(top|left|width|height|margin)\s*:/, `transform and opacity only: ${kf[0]}`);
  }
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{\s*\.ws-glide \{ transition: none !important; \}\s*\.ws-rise-in, \.ws-dim-in, \.ws-slide-next, \.ws-slide-prev \{ animation: none !important; \}/);
  assert.doesNotMatch(block, /ws-step-in|ws-now/, 'the fifth proposal (the path of roles) is not shipped');
  assert.match(css, /:not\(\[style\*='transform'\]\):not\(\[transform\]\):not\(\[data-motion\]\):not\(\[data-flip\]\):hover \{\s*transform: none !important;/);

  // No motion on Brainteasers or IB Questions (the President asked).
  const dir = 'src/components/admin/career/brainteasers';
  for (const f of readdirSync(join(ROOT, dir))) {
    const s = read(`${dir}/${f}`);
    assert.doesNotMatch(s, /@\/lib\/motion|components\/admin\/motion/, f);
  }
  assert.doesNotMatch(read('src/components/admin/profile/MembershipPage.tsx'), /ws-step-in|data-path-motion/);
});

// ── 6. Words, rules and the manual ──────────────────────────────────

test('Step 121: docs, rules, and no em dash in anything it added', () => {
  const how = read('src/components/admin/HowToUse.tsx');
  for (const w of ['Moving around (Step 121)', 'Help (Step 121)', 'Certificates (Step 121)', 'The website (Step 121)']) assert.ok(how.includes(w), w);
  assert.ok(read('src/lib/workspace-manual.ts').includes('Since Step 121 an expulsion withdraws the holder'));
  assert.ok(read('src/lib/workspace-guide.ts').includes('since Step 121 an expulsion withdraws the holder'));
  const agents = read('AGENTS.md');
  for (const w of ['HELP_ROLLOUT_LINE', 'certificates_withdraw_on_expulsion', 'useGlideMarker', '100lvh', '4.7919rem']) assert.ok(agents.includes(w), w);
  for (const f of [
    'src/lib/motion.ts', 'src/lib/help-rollout.ts', 'src/components/admin/motion/useGlideMarker.ts',
    'src/components/admin/motion/useFlipList.ts', 'src/components/admin/motion/useTravel.ts',
    'src/components/shared/WallpaperLayer.tsx', 'src/pages/Alumni.tsx', 'scripts/step121.test.mjs', MIGRATION,
  ]) assert.ok(!read(f).includes(EM_DASH), f);
});
