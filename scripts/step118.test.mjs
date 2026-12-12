// =====================================================================
// STEP 118.
// ---------------------------------------------------------------------
// 1. The Division Fit test as an app inside the forms' card: one progress
//    bar across all the questions (never the engine's two parts), answers
//    as cards, a warm word on each screen, replies asked for early and
//    shown on Continue, motion with transform and opacity only.
// 2. The security check: the Activity Log and the newsletter cannot be
//    flooded (migration 20261222090000), report files get an unguessable
//    name.
// 3. Smoothness: no stuck hover on a touch screen, a lighter beams
//    background, the help tour measured once a frame.
//
//   node --test scripts/step118.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step118.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step118-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({ entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', logLevel: 'silent' });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const PG = process.env.MIMS_PG;
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);
const MIGRATION = (() => {
  for (const dir of ['supabase/migrations', 'drizzle/migrations']) {
    let files = [];
    try { files = readdirSync(join(ROOT, dir)); } catch { continue; }
    const f = files.find((x) => x.endsWith('_step118_security.sql'));
    if (f) return `${dir}/${f}`;
  }
  throw new Error('migration step118_security not found');
})();

// ── 1. Division Fit ─────────────────────────────────────────────────

test('Division Fit sits in the forms\' layout: the header kept, the full logo, one card on its own black background, no footer, no photograph', () => {
  const page = read('src/pages/DivisionFit.tsx');
  assert.match(page, /<Seo page="\/join\/division-fit" \/>/);
  assert.match(page, /useHideSiteFooter\(\);/);
  // Step 119: no pause button, so the shell takes no pause.
  assert.match(page, /<FitShell>/);
  assert.doesNotMatch(page, /data-page-hero|PageIntroduction/, 'no website page hero');
  assert.doesNotMatch(page, /MIMS_Milan_Background/, 'no photograph in the card');
  assert.match(page, /import fullLogoAsset from '@\/assets\/mims-full-logo-color\.png\.asset\.json';/, 'the full Minerva logo');
  // Step 129: asked for at the width it is drawn.
  assert.match(page, /<img src=\{sizedAsset\(fullLogoAsset\.url, \d+\)\} width=\{\d+\} height=\{\d+\} alt="Minerva Investment Management Society" className="card-lockup"/);
  // Only the time it takes on the welcome screen (Step 120: less than 3 minutes).
  assert.match(page, /Less than 3 minutes/);
  assert.doesNotMatch(page, /No finance knowledge needed|Nothing stored/);
  const shell = read('src/components/division-fit/FitShell.tsx');
  // Step 120: held still and full screen in the card pages' wallpaper layer.
  assert.match(shell, /<WallpaperLayer base=\{FIT_BACKDROP_BASE\[FIT_BACKDROP_LOOK\]\}>\s*<FitBackdrop \/>/);
  assert.doesNotMatch(shell, /Beams/, 'its own background, not the forms\' beams');
  assert.match(shell, /overflow-x-clip/, 'clipped, not a scroll container, so Continue can stay sticky');
  // The header stays (not a chromeless route), clear over the stage as on a form.
  assert.doesNotMatch(read('src/components/layout/Layout.tsx'), /'\/join\/division-fit'/);
  const header = read('src/components/layout/Header.tsx');
  // Step 129: the card pages are one list, src/lib/card-routes.ts.
  const cards = read('src/lib/card-routes.ts').match(/export const CARD_ROUTES_EXACT: readonly string\[\] = \[([\s\S]*?)\];/)[1].replace(/'/g, '"');
  const heroes = header.match(/const HERO_ROUTES_EXACT = new Set\(\[([^\]]*)\]\);/)[1];
  assert.ok(cards.includes('"/join/division-fit"'), 'a card route');
  assert.ok(!heroes.includes('"/join/division-fit"'), 'no longer a picture hero');
  assert.match(read('src/components/shared/RouteChrome.tsx'), /if \(isCardRoute\(path\)\) return \{ theme: AUTH_DARK/, 'the browser bars of the dark stage');
  // The link preview keeps the Milan photograph of the Join family.
  assert.match(read('src/lib/seo/share-cards.ts'), /card\('division-fit', 'Division Fit', 'MIMS_Milan_Background-v2\.webp\.asset\.json'\)/);
});

test('the background: pure black with purple details, still under reduced motion', () => {
  const bd = read('src/components/division-fit/FitBackdrop.tsx');
  for (const layer of ['fitbg__glow--a', 'fitbg__glow--b', 'fitbg__stars--far', 'fitbg__stars--near', 'fitbg__horizon']) assert.ok(bd.includes(layer), layer);
  // Step 119: the colour under each look comes from FIT_BACKDROP_BASE (black for the look in use); no pause button.
  assert.match(bd, /root\.style\.backgroundColor = FIT_BACKDROP_BASE\[look\];/);
  assert.doesNotMatch(bd, /aria-pressed|pausedThisVisit/, 'no pause button since Step 119');
  const css = read('src/index.css');
  const block = css.slice(css.indexOf('THE DIVISION FIT BACKGROUND (Step 118'), css.indexOf('THE LION ON EVERY PAGE (Step 118'));
  assert.match(block, /\.fitbg \{ position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; background-color: #000; \}/);
  // Only the accent's hue (252) or its soft tint for colour; nothing brighter than a third of the way up.
  // (Step 119 keeps the Abstract look for later after the card's rule, with its soft tint: checked in step119.test.mjs.)
  const black = block.slice(0, block.indexOf('KEPT FOR LATER (Step 119)'));
  for (const m of black.matchAll(/hsl\((\d+) (\d+)% (\d+)%/g)) {
    assert.equal(m[1], '252', `the accent's hue: ${m[0]}`);
    assert.ok(Number(m[3]) <= 42, `dark: ${m[0]}`);
  }
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{\s*\.fitbg > span \{ animation: none !important; \}/);
});

test('the lion on every public page: opens the test, waits for the cookie answer, stays out of the way', async () => {
  const L = await load('src/lib/division-fit-launcher.ts', 'launcher');
  for (const path of ['/', '/about', '/join', '/archive', '/archive/some-report', '/events', '/people/members', '/funds/long-short', '/privacy-policy']) {
    assert.equal(L.fitLauncherShown(path), true, path);
  }
  for (const path of ['/join/division-fit', '/join/division-fit/', '/workspace', '/workspace/dashboard', '/admin', '/lab', '/apply', '/auth', '/forms/abc',
    '/events/x/register', '/events/x/cancel', '/verify/abc', '/e/K7F2QX', '/f/9DMW4T', '/unsubscribe']) {
    assert.equal(L.fitLauncherShown(path), false, path);
  }
  for (const line of L.FIT_LAUNCHER_LINES) {
    assert.ok(line.length <= 40, `one short line: ${line}`);
    assert.match(line, /division/, `clear about what it offers: ${line}`);
    assert.doesNotMatch(line, /\bfit\b|\d/i, 'no "fit" on its own, numbers in words');
  }
  // Step 121: once a visit by itself (was twice a page, six times a visit).
  assert.equal(L.FIT_LAUNCHER_TIMING.perPage, 1);
  assert.equal(L.FIT_LAUNCHER_TIMING.perVisit, 1);
  const fab = read('src/components/division-fit/FitLauncher.tsx');
  assert.match(fab, /to="\/join\/division-fit"/);
  assert.match(fab, /aria-label=\{FIT_LAUNCHER_NAME\}/);
  assert.match(fab, /window\.addEventListener\('cookie-consent', done\);/, 'never over the cookie banner');
  assert.match(fab, /!isHidden\('join'\)/, 'not when the Join pages are hidden');
  assert.match(fab, /window\.addEventListener\('scroll', onScroll, \{ passive: true \}\);/, 'closed while the reader scrolls');
  // Step 120: under reduced motion it opens and closes without moving, rather than not at all.
  assert.doesNotMatch(fab, /!reducedMotion\(\)/);
  assert.match(read('src/index.css'), /\.fit-launcher, \.fit-launcher__pill, \.fit-launcher__text, \.fit-launcher__lion \{ transition: none !important; \}/);
  assert.match(read('src/components/layout/Layout.tsx'), /\{!isChromeless && <FitLauncher \/>\}/);
  // Counted in memory only: nothing joins the Cookie Policy's list of stored items.
  for (const f of ['src/components/division-fit/FitLauncher.tsx', 'src/components/division-fit/FitBackdrop.tsx', 'src/lib/division-fit-launcher.ts', 'src/pages/DivisionFit.tsx']) {
    assert.doesNotMatch(read(f), /(localStorage|sessionStorage)\.setItem/, `${f} stores nothing`);
  }
  L.markFitTaken();
  assert.equal(L.fitTaken(), true);
  assert.equal(L.noteFitLauncherOpened(), L.fitLauncherOpened());
  // The help button's purple halo and shadow, without the white rim; under the header and the menus.
  // Step 119: a third larger (sizes checked in step119.test.mjs).
  const css = read('src/index.css');
  const block = css.slice(css.indexOf('THE LION ON EVERY PAGE (Step 118'));
  const lion = block.match(/\.fit-launcher__lion \{[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(lion, /hsl\(0 0% 100%/, 'no white rim');
  assert.match(block, /z-index: 45;/);
  assert.ok(readFileSync(join(ROOT, 'src/assets/division-fit-lion.webp')).length < 12000, 'a small picture');
});

test('one progress bar across all the questions, never the two parts', async () => {
  const page = read('src/pages/DivisionFit.tsx');
  assert.doesNotMatch(page, /FIT_PARTS|Part \$\{|Part 1|milestone/i, 'the parts are not shown');
  assert.match(page, /<FitProgress index=\{progress\.index\} total=\{progress\.total\} \/>/);
  const bar = read('src/components/division-fit/FitProgress.tsx');
  assert.match(bar, /role="progressbar"/);
  assert.match(bar, /`Question \$\{index\} of \$\{total\}`/);
  // Step 119: one continuous bar, moved with transform (checked in step119.test.mjs).
  assert.match(bar, /translate3d\(/, 'filled with transform');

  const { fitProgress, FIT_MOST_QUESTIONS } = await load('src/lib/division-fit-progress.ts', 'progress');
  assert.equal(FIT_MOST_QUESTIONS, 7);
  assert.deepEqual(fitProgress('year', 0), { index: 1, total: 7 });
  assert.deepEqual(fitProgress('music', 0), { index: 2, total: 7 });
  assert.deepEqual(fitProgress('espresso', 2), { index: 4, total: 7 });
  assert.deepEqual(fitProgress('hike', 3), { index: 5, total: 7 });
  assert.deepEqual(fitProgress('topic', 3), { index: 5, total: 6 }, 'one question fewer without the fourth situation');
  assert.deepEqual(fitProgress('classes', 3), { index: 6, total: 6 });
  assert.deepEqual(fitProgress('topic', 4), { index: 6, total: 7 });
  assert.deepEqual(fitProgress('classes', 4), { index: 7, total: 7 });

  // Every path the engine can take: one more question each time, the total
  // never grows, and the last question is the last.
  const sandbox = {}; sandbox.globalThis = sandbox;
  vm.runInNewContext(read('supabase/functions/division-fit/engine.js'), sandbox);
  const E = sandbox.MinervaFitEngine;
  let paths = 0;
  const walk = (answers) => {
    const order = ['music', 'f1', 'espresso'];
    const next = order.find((q) => !answers[q]) ?? (E.needsFourth(answers) && !answers.hike ? 'hike' : null);
    if (next) {
      for (const o of E.adaptiveOptions(next, answers)) walk({ ...answers, [next]: o.id });
      return;
    }
    paths += 1;
    const n = Object.keys(answers).length;
    const seq = [fitProgress('year', 0)];
    for (let i = 0; i < n; i += 1) seq.push(fitProgress(['music', 'f1', 'espresso', 'hike'][i], i));
    seq.push(fitProgress('topic', n), fitProgress('classes', n));
    seq.forEach((s, i) => {
      assert.equal(s.index, i + 1);
      if (i) assert.ok(s.total <= seq[i - 1].total, 'the count never grows');
    });
    assert.equal(seq.at(-1).index, seq.at(-1).total, 'the last question is the last');
  };
  walk({});
  assert.ok(paths > 20, `walked ${paths} paths`);
});

test('the replies of a sitting: asked once per answer, a failure forgotten, cleared on Start again', async () => {
  const { createFitReplyCache, fitStepKey } = await load('src/lib/division-fit-progress.ts', 'cache');
  let calls = 0; let fail = true;
  const cache = createFitReplyCache(async () => { calls += 1; if (fail) throw new Error('offline'); return { step: 'question', key: 'f1', part: 1, options: [] }; });
  await assert.rejects(cache.get('first', { music: 'a' }));
  assert.equal(cache.size, 0, 'a failed request is forgotten, so Continue asks again');
  fail = false;
  const one = cache.get('first', { music: 'a' });
  assert.equal(cache.get('first', { music: 'a' }), one, 'the same answers, the same reply');
  await one;
  assert.equal(calls, 2);
  cache.clear();
  assert.equal(cache.size, 0);
  assert.notEqual(fitStepKey('first', { music: 'a' }), fitStepKey('second', { music: 'a' }));
  // The page asks early and shows the reply only on Continue; a reply for an
  // abandoned sitting is dropped.
  const page = read('src/pages/DivisionFit.tsx');
  assert.match(page, /replies\.get\(\.\.\.args\)\.catch\(\(\) => undefined\)/);
  assert.match(page, /if \(mine !== sitting\.current\) return;/);
  assert.match(page, /sitting\.current \+= 1;/);
});

test('the answers are cards, tapped or chosen with a number key, Enter continues', () => {
  const opts = read('src/components/division-fit/FitOptions.tsx');
  assert.match(opts, /RadioGroupPrimitive\.Item/);
  assert.match(opts, /df-option df-rise/);
  const page = read('src/pages/DivisionFit.tsx');
  assert.match(page, /if \(\/\^\[1-9\]\$\/\.test\(e\.key\)/);
  assert.match(page, /if \(e\.key !== 'Enter'\) return;/);
  assert.match(page, /sticky bottom-0/, 'Continue stays in reach');
  assert.match(page, /disabled=\{!selected \|\| busy\}/, 'nothing chosen, nothing to continue');
});

test('the voice is personal: welcomed, thanked, invited', () => {
  const page = read('src/pages/DivisionFit.tsx');
  // Step 120: the welcome is the President's question (FIT_INTRO_TITLE) and line.
  // Step 127: the new question, and the second sentence always on its own line.
  assert.match(read('src/lib/division-fit-progress.ts'), /export const FIT_INTRO_TITLE = 'What division in Minerva suits you best\?';/);
  for (const words of ['{FIT_INTRO_TITLE}', '<span className="block">Your talent has a place at Minerva.</span>', '<span className="block">Find the division that fits the way you think.</span>', 'Let’s begin', 'Thank you. Now, picture this:', 'Good news: one question fewer than we thought.', 'Last one. You’re nearly there!', 'Thank you. Finding your match']) {
    assert.ok(page.includes(words), words);
  }
  const result = read('src/components/division-fit/FitResultView.tsx');
  // Step 119: less is more; no "What led us here", and the closing line is plain.
  for (const words of ['Here’s where we think you’d feel at home', 'We’d love to meet you.', 'Apply with this choice']) {
    assert.ok(result.includes(words), words);
  }
  // Guidance, not selection, said at the start and at the end (Step 120: formally).
  // Step 127: the clause on the application form's preference is gone.
  assert.match(page, /This test aims to improve guidance throughout the application process\. Its answers are not a selection\s+criterion\. Media &amp; Communication and Operations are not part of the test:/);
  assert.doesNotMatch(page, /only the preference stated in the application form is/);
  assert.match(result, /not a selection criterion: it is purely guidance for prospective applicants/);
});

test('motion with transform and opacity only, none under reduced motion', () => {
  const css = read('src/index.css');
  const block = css.slice(css.indexOf('THE DIVISION FIT TEST AS AN APP (Step 118)'));
  assert.ok(block.length > 100);
  for (const m of block.matchAll(/@keyframes\s+((?:df|fitbg)-[\w-]+)\s*\{([\s\S]*?\})\s*\}/g)) {
    const props = new Set([...m[2].matchAll(/([a-z-]+)\s*:/g)].map((x) => x[1]));
    for (const p of props) assert.ok(['opacity', 'transform', 'stroke-dashoffset'].includes(p), `${m[1]} moves ${p}`);
  }
  assert.match(block, /\.df-rise \{ animation: df-rise [^;]*backwards; \}/, 'a card keeps its own hover once in');
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.df-screen, \.df-rise, \.df-pop, \.df-tick, \.df-draw, \.df-burst i \{ animation: none !important; \}/);
  assert.match(read('src/pages/DivisionFit.tsx'), /if \(final && !reducedMotion\(\)\)/, 'no matching pause under reduced motion');
  // The card morphs between screens where the browser can, clipped, never stretched.
  assert.match(block, /\.fit-card \{ view-transition-name: fit-card; \}/);
  assert.match(block, /::view-transition-old\(fit-card\), ::view-transition-new\(fit-card\) \{ height: 100%; object-fit: none; object-position: top; overflow: clip; \}/);
  assert.match(read('src/pages/DivisionFit.tsx'), /if \(!canMorph\(\) \|\| reducedMotion\(\)\) \{ update\(\); return; \}/);
});

// ── 2. Security ─────────────────────────────────────────────────────

test('the security migration: limits in the database, nothing deleted, safe twice', () => {
  const sql = read(MIGRATION);
  assert.doesNotMatch(sql, /\bDELETE\b|\bUPDATE\s+public\.|\bTRUNCATE\b|DROP\s+TABLE/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS activity_logs_user_created_idx/);
  assert.match(sql, /v_burst := CASE WHEN v_low THEN 120 ELSE 3000 END;/);
  assert.match(sql, /role::text NOT IN \('member', 'pending', 'candidate', 'alumni'\)/);
  assert.match(sql, /coalesce\(auth\.role\(\), ''\) = 'service_role'/);
  assert.match(sql, /DROP TRIGGER IF EXISTS throttle_newsletter_signup ON public\.newsletter_subscribers;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.newsletter_signup_guard\(\) FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.activity_logs_stamp_identity\(\) FROM PUBLIC, anon, authenticated;/);
  // The guard runs after the address is put in lower case (triggers fire by name).
  assert.ok('normalize_newsletter_email_trigger' < 'throttle_newsletter_signup');
});

test('the limits on a database: an applicant cannot flood the log, the Board can work, the newsletter holds', { skip: !PG && 'MIMS_PG not set' }, () => {
  const out = psql(['-qAt'], `
BEGIN;
\\i ${join(ROOT, MIGRATION)}
\\i ${join(ROOT, MIGRATION)}
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-00000000118a', 'cand118@example.com'), ('00000000-0000-0000-0000-00000000118b', 'board118@example.com') ON CONFLICT DO NOTHING;
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000118a', 'candidate'), ('00000000-0000-0000-0000-00000000118b', 'president') ON CONFLICT DO NOTHING;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000118a', true);
SELECT count(*) FROM (SELECT public.log_activity('update', 'item', 'spam ' || g) FROM generate_series(1, 200) g) x;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000118b', true);
SELECT count(*) FROM (SELECT public.log_activity('update', 'item', 'work ' || g) FROM generate_series(1, 200) g) x;
RESET ROLE;
SELECT 'applicant=' || count(*) FROM public.activity_logs WHERE user_id = '00000000-0000-0000-0000-00000000118a';
SELECT 'board=' || count(*) FROM public.activity_logs WHERE user_id = '00000000-0000-0000-0000-00000000118b';
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'anon', true);
INSERT INTO public.newsletter_subscribers (email, consent, source) VALUES ('  Reader118@Example.com ', true, 'footer');
INSERT INTO public.newsletter_subscribers (email, consent, source) VALUES ('reader118@example.com', true, 'footer');
DO $$ BEGIN
  BEGIN INSERT INTO public.newsletter_subscribers (email, consent, source) VALUES ('not-an-address', true, 'footer');
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'refused'; END;
  FOR i IN 1..140 LOOP
    BEGIN INSERT INTO public.newsletter_subscribers (email, consent, source) VALUES ('flood118-' || i || '@example.com', true, 'footer');
    EXCEPTION WHEN OTHERS THEN NULL; END;
  END LOOP;
END $$;
RESET ROLE;
SELECT 'reader=' || count(*) FROM public.newsletter_subscribers WHERE email = 'reader118@example.com';
SELECT 'bad=' || count(*) FROM public.newsletter_subscribers WHERE email = 'not-an-address';
SELECT 'recent=' || count(*) FROM public.newsletter_subscribers WHERE created_at > now() - interval '10 minutes';
SELECT set_config('request.jwt.claim.role', 'service_role', true);
INSERT INTO public.newsletter_subscribers (email, consent, source) VALUES ('import118@example.com', true, 'import');
SELECT 'service=' || count(*) FROM public.newsletter_subscribers WHERE email = 'import118@example.com';
ROLLBACK;
`);
  const got = Object.fromEntries(out.trim().split('\n').filter((l) => /^[a-z]+=/.test(l)).map((l) => l.split('=')));
  assert.equal(got.applicant, '120', 'an applicant stops at 120 in ten minutes');
  assert.equal(got.board, '200', 'the Board keeps every entry');
  assert.equal(got.reader, '1', 'a repeated address is taken once, without an error');
  assert.equal(got.bad, '0', 'an address that is not one is refused');
  assert.equal(got.recent, '120', 'at most 120 sign-ups in ten minutes');
  assert.equal(got.service, '1', 'the Society\'s own functions are not limited');
});

test('a new report file gets an unguessable name', () => {
  const fn = read('supabase/functions/admin-files/index.ts');
  assert.match(fn, /const fileName = `\$\{Date\.now\(\)\}-\$\{crypto\.randomUUID\(\)\.replace\(\/-\/g, ''\)\.slice\(0, 16\)\}-\$\{originalName\}`/);
});

// ── 3. Smoothness ───────────────────────────────────────────────────

test('no stuck hover on a touch screen, a lighter background, the tour measured once a frame', () => {
  const css = read('src/index.css');
  assert.match(css, /@media \(hover: none\) \{\s*\.cta-link:hover \{ @apply bg-background text-accent shadow-none; \}\s*\.cta-link-invert:hover \{ @apply bg-accent text-background shadow-none; \}\s*\}/);
  const beams = read('src/components/shared/Beams.tsx');
  assert.match(beams, /dpr=\{\[1, 1\.5\]\}/);
  assert.match(beams, /gl=\{\{ antialias: false, powerPreference: 'low-power' \}\}/);
  const tour = read('src/components/admin/help/WorkspaceTour.tsx');
  assert.match(tour, /frame = window\.requestAnimationFrame\(\(\) => \{ frame = 0; measure\(\); \}\);/);
  assert.match(tour, /if \(frame\) window\.cancelAnimationFrame\(frame\);/);
});

// ── Docs ────────────────────────────────────────────────────────────

test('the help, the manual, How To Use and the rules say what changed', () => {
  const guide = read('src/lib/workspace-guide.ts');
  assert.match(guide, /\{ id: 'limits', title: 'Why nobody can flood the log'/);
  assert.match(guide, /\{ id: 'sign-up-limits', title: 'How the website form is protected'/);
  assert.match(read('src/lib/workspace-manual.ts'), /Since Step 118 it is one white card with the full Minerva logo, on its own dark animated background/);
  assert.match(guide, /\{ id: 'fit-lion', title: 'The lion in the corner of every page'/);
  const how = read('src/components/admin/HowToUse.tsx');
  const recent = how.slice(how.indexOf('const RECENT_IMPROVEMENTS = ['));
  assert.ok(recent.indexOf('Division Fit test on the website is new (Step 118)') > 0);
  assert.ok(recent.indexOf('(Step 118)') < recent.indexOf('Diversified Passive Selection Fund'), 'Step 118 first');
  const agents = read('AGENTS.md');
  assert.ok(agents.includes('Draw the Division Fit test (`/join/division-fit`) as one white card opening on the full Minerva logo'));
  assert.ok(agents.includes('Offer the Division Fit test from every public page only through `FitLauncher`'));
  assert.ok(agents.includes('newsletter_signup_guard'));
});

test('no em dash in anything Step 118 added or changed', () => {
  for (const f of [
    'src/pages/DivisionFit.tsx', 'src/components/division-fit/FitShell.tsx', 'src/components/division-fit/FitProgress.tsx',
    'src/components/division-fit/FitOptions.tsx', 'src/components/division-fit/FitResultView.tsx', 'src/lib/division-fit.ts',
    'src/lib/division-fit-progress.ts', 'src/lib/division-fit-launcher.ts', 'src/components/division-fit/FitBackdrop.tsx',
    'src/components/division-fit/FitLauncher.tsx', MIGRATION, 'scripts/step118.test.mjs', 'src/lib/workspace-guide.ts',
    'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx', 'AGENTS.md',
  ]) {
    assert.ok(!read(f).includes(EM_DASH), `${f} has an em dash`);
  }
});
