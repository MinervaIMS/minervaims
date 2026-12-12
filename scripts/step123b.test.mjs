// =====================================================================
// STEP 123b: your semester, in review. When each story opens, who sees
// what, the true sky over Milan, the pictures, the Society's figures read
// for the caller's own semester only, and the email that says a story is
// open, once a member and a semester, with an unsubscribe of its own.
//
//   node --test scripts/step123b.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step123b.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step123b-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node',
    alias: { '@': join(ROOT, 'src') }, define: { 'import.meta.env': '{"DEV":false,"PROD":true,"VITE_SUPABASE_URL":"https://example.supabase.co"}' },
    logLevel: 'silent',
  });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const PG = process.env.MIMS_PG;
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);
const REVIEW_MIGRATION = 'supabase/migrations/20270115090000_step123b_semester_review.sql';
const EMAIL_MIGRATION = 'supabase/migrations/20270115090100_step123b_semester_story_email.sql';

// ── When ─────────────────────────────────────────────────────────────

test('a story opens at midnight in Rome on the penultimate full weekend of January or June, until the next', async () => {
  const R = await load('src/lib/semester-review.ts', 'review');
  const opens = (k) => new Date(R.storyOpensAt(k)).toISOString();
  assert.equal(opens('2026-fall'), '2027-01-22T23:00:00.000Z', 'Saturday 23 January 2027, 00:00 in Rome');
  assert.equal(opens('2027-spring'), '2027-06-18T22:00:00.000Z', 'Saturday 19 June 2027, 00:00 in Rome');
  assert.equal(opens('2027-fall'), '2028-01-21T23:00:00.000Z');
  assert.equal(opens('2028-spring'), '2028-06-16T22:00:00.000Z');
  // A weekend split across two months is not a full weekend.
  assert.equal(R.penultimateWeekendSaturday(2026, 1), 17, 'January 2026 ends on a Saturday: 24-25 is the last full weekend');
  assert.equal(R.storyDate(R.storyOpensAt('2026-fall')), 'Saturday 23 January 2027');
  assert.equal(R.REVIEW_FIRST_SEMESTER, '2026-fall');
  assert.equal(R.openStory(Date.parse('2026-12-07T12:00:00Z')), null, 'nothing before the first');
  assert.equal(R.openStory(Date.parse('2027-01-22T22:59:59Z')), null);
  const first = R.openStory(Date.parse('2027-01-22T23:00:00Z'));
  assert.equal(first.key, '2026-fall');
  assert.equal(first.closesAt, R.storyOpensAt('2027-spring'), 'until the next one opens');
  assert.equal(R.openStory(Date.parse('2027-06-18T21:59:00Z')).key, '2026-fall');
  assert.equal(R.openStory(Date.parse('2027-06-18T22:00:00Z')).key, '2027-spring');
  assert.equal(R.previewStoryKey(Date.parse('2026-12-07T12:00:00Z')), '2026-fall', 'the Board previews the current semester');
  // The database's twin, written for the email.
  const sql = read(EMAIL_MIGRATION);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.semester_story_opens\(p_semester text\)/);
  assert.match(sql, /RETURN \(v_sat - 7\)::timestamp AT TIME ZONE 'Europe\/Rome';/);
});

// ── Who sees what ────────────────────────────────────────────────────

test('told for the role: the Presidency, Operations, Media, a Head of division, everyone else', async () => {
  const R = await load('src/lib/semester-review.ts', 'review-scopes');
  const S = (role, division) => R.storyScopes([{ role, division }]);
  assert.deepEqual(S('President', 'board'), { events: 'society', reports: 'society', division: null, head: false });
  assert.deepEqual(S('Vice President - External Relations Manager', 'board'), { events: 'society', reports: 'society', division: null, head: false });
  assert.deepEqual(S('Head of Operations', 'operations'), { events: 'operations', reports: 'own', division: null, head: false });
  assert.deepEqual(S('Operations Analyst', 'operations'), { events: 'operations', reports: 'own', division: null, head: false });
  assert.deepEqual(S('Head of Media & Communication', 'media'), { events: 'media', reports: 'media', division: null, head: false });
  assert.deepEqual(S('Media Analyst', 'media'), { events: 'media', reports: 'media', division: null, head: false });
  assert.deepEqual(S('Head of Equity Research', 'equity'), { events: 'own', reports: 'division', division: 'equity', head: true });
  assert.deepEqual(S('Co-Head of Macro Research', 'macro'), { events: 'own', reports: 'division', division: 'macro', head: true });
  assert.deepEqual(S('Equity Research Analyst', 'equity'), { events: 'own', reports: 'own', division: 'equity', head: false });

  const stats = {
    semester: '2026-fall', label: 'Fall 2026', events_held: 3, registrations: 140, reports_published: 5, pages_published: 120, pages_measured: 5, alumni: 300,
    events: [{ title: 'A', date: '2026-10-01', event_type: 'guest', online: false }, { title: 'B', date: '2026-11-01', event_type: 'aperitivo', online: false }, { title: 'C', date: '2026-12-01', event_type: 'company_visit', online: false }],
    reports: [{ title: 'E1', division: 'equity', date: '2026-10-02' }, { title: 'E2', division: 'equity', date: '2026-11-02' }, { title: 'M1', division: 'macro', date: '2026-11-03' }],
    divisions: [{ division: 'equity', reports: 2, pages: 60, people: 20 }, { division: 'macro', reports: 1, pages: 30, people: 12 }],
  };
  const tell = (role, division, extra = {}) => R.storyScenes({
    label: 'Fall 2026', firstName: 'Anna', roles: [{ role, division }], previousRoles: null,
    attended: [{ title: 'Pitch night', date: '2026-12-03', kind: 'division_event' }], mine: [{ title: 'E1', role: 'Equity Research Analyst' }], stats, ...extra,
  });
  const kinds = (scenes) => scenes.map((s) => s.kind).join(' ');
  const analyst = tell('Equity Research Analyst', 'equity');
  assert.equal(kinds(analyst), 'open role events reports division society close');
  assert.equal(analyst[0].thanks, 'Thanks Anna for your contributions.');
  assert.equal(analyst[2].kicker, 'You were there');
  assert.equal(analyst[3].kicker, 'Your name on the cover');
  assert.deepEqual(analyst[4].figures.map((f) => f.value), [2, 60, 20]);
  assert.deepEqual(analyst[5].figures.map((f) => f.label), ['registrations to our events', 'pages of research published']);
  assert.equal(analyst[5].alumni, 300);
  const president = tell('President', 'board');
  assert.equal(kinds(president), 'open role events reports society close', 'the whole Society, no division screen');
  assert.equal(president[2].headline, '3 events held');
  assert.equal(president[3].headline, '5 reports published');
  const media = tell('Media Analyst', 'media');
  assert.equal(media[2].headline, '3 events covered');
  assert.equal(media[3].headline, '5 reports shared');
  assert.equal(tell('Operations Analyst', 'operations')[2].headline, '3 events organised');
  const head = tell('Head of Equity Research', 'equity');
  assert.equal(head[3].headline, '2 reports in Equity Research');
  assert.equal(kinds(head), 'open role events reports society close');
  // A part with nothing to show is left out.
  assert.equal(kinds(tell('Equity Research Analyst', 'equity', { attended: [], mine: [] })), 'open role division society close');
  assert.equal(kinds(tell('Equity Research Analyst', 'equity', { stats: null, attended: [], mine: [] })), 'open role close');
  assert.equal(R.storyScenes({ label: 'Fall 2026', firstName: null, roles: [], previousRoles: null, attended: [], mine: [], stats: null })[0].thanks, 'Thanks for your contributions.');
});

// ── The sky ──────────────────────────────────────────────────────────

test('the true sky over Milan: positions as astropy gives them, a moonless December night, real colours', async () => {
  const S = await load('src/lib/milan-sky.ts', 'sky');
  const { SKY_DATA } = await load('src/lib/milan-sky-data.ts', 'sky-data');
  const when = S.skyNight('2026-fall');
  assert.equal(new Date(when).toISOString(), '2026-12-09T22:00:00.000Z', 'the December 2026 new moon, 23:00 in Rome');
  assert.equal(S.skyNight('2027-spring'), when, 'a Spring story shows the December of its academic year');
  const nm = S.decemberNewMoon(2030);
  assert.equal(nm.getUTCMonth(), 11);
  const jd = S.julianDate(when);
  const lst = (S.siderealDegrees(jd) + S.MILAN.lon) % 360;
  // Checked against astropy (ICRS to AltAz, no refraction) for Milan at that instant.
  for (const [ra, dec, alt, az] of [[88.7929, 7.4071, 43.32, 134.89], [101.2872, -16.7161, 16.25, 136.39], [79.1723, 45.998, 74.8, 80.04]]) {
    const [r2, d2] = S.precess(ra, dec, jd);
    const [a, z] = S.altAz(r2, d2, lst);
    assert.ok(Math.abs(a - alt) < 0.05 && Math.abs(z - az) < 0.05, `${ra}: ${a.toFixed(2)} ${z.toFixed(2)}`);
  }
  const jup = S.planetPosition('jupiter', jd);
  const [jr, jd2] = S.precess(jup.ra, jup.dec, jd);
  const [ja, jz] = S.altAz(jr, jd2, lst);
  assert.ok(Math.abs(ja - 8.3) < 0.3 && Math.abs(jz - 79.4) < 0.3, 'Jupiter rising in the east-north-east');
  assert.ok(jup.mag < -2 && jup.mag > -2.8);
  // Colours from the colour index: Betelgeuse warm, Rigel cool.
  const betelgeuse = S.starColour(1.85);
  const rigel = S.starColour(-0.03);
  assert.ok(betelgeuse[0] > betelgeuse[2] && rigel[2] > rigel[0]);
  // A map: stars in the frame, the planets steady, the horizon straight.
  const map = S.buildSky(SKY_DATA, { width: 1080, height: 1920, when });
  assert.ok(map.stars.length > 120 && map.stars.every((s) => s.x > -13 && s.x < 1093 && s.alt >= 0.5));
  const left = map.look(0, 1900);
  const right = map.look(1080, 1900);
  assert.ok(Math.abs(left.alt - right.alt) < 1e-6, 'one altitude across the picture');
  const layer = S.skyLayer(SKY_DATA, map, 54, 96);
  assert.equal(layer[(95 * 54) * 4 + 3], 255, 'the ground below the horizon');
  // The header, read as one line however its comment wraps.
  const data = read('src/lib/milan-sky-data.ts').replace(/\n\/\/\s*/g, ' ');
  assert.match(data, /XHIP, an extended Hipparcos compilation/);
  assert.match(data, /Milky Way Outline Catalog/);
  assert.match(data, /Copyright \(c\) 2015, Olaf Frohn/);
  assert.match(data, /BSD 3-Clause/);
});

// ── The story on the screen, the pictures and the card ──────────────

test('the story: full logo, softer purple, still under reduced motion, the pictures, the card on Commitment', () => {
  const view = read('src/components/admin/motion/SemesterReview.tsx');
  assert.match(view, /import fullLogoWhite from '@\/assets\/full_logo_white\.svg\.asset\.json';/);
  assert.match(view, /map\.stars\.filter\(\(s\) => !s\.planet && s\.mag < 1\.9\)/, 'a planet does not twinkle');
  // Step 130: and not while the reader has paused it.
  assert.match(view, /if \(still \|\| last \|\| !ready \|\| paused\) return undefined;/);
  assert.match(view, /<NightAlumniGlobe still=\{prefersLessMotion\(\)\} \/>/);
  const css = read('src/index.css');
  const block = css.slice(css.indexOf('YOUR SEMESTER, IN REVIEW (Step 123b)'));
  assert.match(block, /\.semester-review \.fitbg__glow--a \{ background: radial-gradient\(circle, hsl\(252 40% 38%/, 'the purple a little softer than the 68% of Division Fit');
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{\s*\.sr-twinkle \{ display: none; \}/);
  for (const m of block.matchAll(/@keyframes [\w-]+ \{[^@]*?\}\s*\}/g)) assert.doesNotMatch(m[0], /clip-path|width|height|top:|left:/, 'transform and opacity only');
  const pics = read('src/components/admin/motion/semester-story.ts');
  assert.match(pics, /const W = 1080;\nconst H = 1920;/);
  assert.match(pics, /paintSky\(ctx, SKY_DATA, buildSky\(SKY_DATA, \{ width: W, height: H, when \}\)\);/, 'the same sky as the screen');
  assert.match(pics, /createZip\(entries\)/);
  assert.match(pics, /rpc\('semester_review', \{ p_semester: semesterKey \}\)/);
  const card = read('src/components/admin/profile/SemesterStoryCard.tsx');
  assert.match(card, /params\.get\('story'\) !== '1'/);
  assert.match(card, /if \(canPreview\) \{/);
  // Step 124: the story moved to Membership; the old address forwards there.
  assert.match(read('src/components/admin/profile/MembershipPage.tsx'), /<SemesterStoryCard history=\{history\} projects=\{projects\} firstName=\{firstName\} canPreview=\{canPreview\} \/>/);
  assert.doesNotMatch(read('src/components/admin/profile/CommitmentPage.tsx'), /<SemesterStoryCard/);
  assert.match(read('src/components/admin/MyProfile.tsx'), /canPreview=\{primaryRole === 'president' \|\| primaryRole === 'vice_president'\}/);
  for (const f of ['src/components/admin/motion/SemesterReview.tsx', 'src/components/admin/motion/semester-story.ts', 'src/components/admin/profile/SemesterStoryCard.tsx', 'src/lib/semester-review.ts', 'src/lib/milan-sky.ts', 'src/components/admin/motion/sky-draw.ts']) {
    assert.doesNotMatch(read(f), /localStorage|sessionStorage/, `${f}: nothing stored in the browser`);
  }
});

// ── The data ─────────────────────────────────────────────────────────

test('semester_review answers the caller on that register only, with counts and public titles', () => {
  const sql = read(REVIEW_MIGRATION);
  assert.match(sql, /RAISE EXCEPTION 'This story is for the members of that semester\.' USING ERRCODE = '42501';/);
  assert.match(sql, /AND e\.event_type NOT IN \('meeting', 'association_on_display'\);/, 'events held as the key numbers count them');
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.semester_review\(text\) FROM PUBLIC, anon;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.semester_review\(text\) TO authenticated, service_role;/);
  assert.doesNotMatch(sql, /'name'|'email'|first_name|surname/, 'never a name or an address');
});

test('on a database: the review refuses others, and the email goes once a member, never to who stopped it', { skip: !PG && 'MIMS_PG not set' }, () => {
  for (const f of [REVIEW_MIGRATION, EMAIL_MIGRATION]) { psql(['-q', '-f', join(ROOT, f)]); psql(['-q', '-f', join(ROOT, f)]); }
  const res = psql(['-qAt'], `
    BEGIN;
    INSERT INTO auth.users (id, email) VALUES ('11111111-1111-4111-8111-123b00000001', 'reviewer.s123b@example.org'),
                                              ('11111111-1111-4111-8111-123b00000002', 'outsider.s123b@example.org');
    UPDATE public.members SET user_id = '11111111-1111-4111-8111-123b00000001', email = 'reviewer.s123b@example.org'
     WHERE id = (SELECT l.member_id FROM public.roster_live() l WHERE l.person_id IS NOT NULL ORDER BY l.member_id LIMIT 1);
    SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-123b00000001', true);
    SELECT 'own=' || (public.semester_review(public.current_semester_key()) ->> 'semester' = public.current_semester_key());
    DO $$ BEGIN PERFORM public.semester_review('2999-fall'); RAISE EXCEPTION 'x'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END $$;
    SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-123b00000002', true);
    DO $$ BEGIN PERFORM public.semester_review(public.current_semester_key()); RAISE EXCEPTION 'outsider allowed'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'refused'; END $$;
    SELECT set_config('request.jwt.claim.sub', '', true);
    DO $$ BEGIN PERFORM public.semester_review(public.current_semester_key()); RAISE EXCEPTION 'visitor allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
    -- The story opened an hour ago (for this test only).
    CREATE OR REPLACE FUNCTION public.semester_story_opens(p_semester text) RETURNS timestamptz LANGUAGE sql STABLE AS $f$
      SELECT CASE WHEN p_semester = public.current_semester_key() THEN now() - interval '1 hour' ELSE now() + interval '150 days' END $f$;
    INSERT INTO public.members (id, first_name, surname, email, role, division, membership_status)
    VALUES ('00000000-0000-4000-8000-123b0000c0de', 'Optout', 'Test', 'optout.s123b@example.org', 'analyst', 'equity', 'active');
    INSERT INTO public.email_optouts (email, topic) VALUES ('optout.s123b@example.org', 'stories');
    SELECT 'first=' || (public.process_semester_story_emails() > 0);
    SELECT 'second=' || public.process_semester_story_emails();
    SELECT 'reviewer=' || string_agg(template_name || ':' || status, ',') FROM public.email_send_log WHERE recipient_email = 'reviewer.s123b@example.org';
    SELECT 'optout=' || string_agg(template_name || ':' || status, ',') FROM public.email_send_log WHERE recipient_email = 'optout.s123b@example.org';
    ROLLBACK;
  `);
  const has = (s) => assert.ok(res.includes(s), `${s} in:\n${res}`);
  has('own=true');
  has('second=0');
  has('reviewer=ws_semester_story:');
  has('optout=ws_semester_story:suppressed');
});

// ── The email ────────────────────────────────────────────────────────

test('the email: from the source, stored as rendered, optional with its own topic, in working hours', async () => {
  const M = await load('supabase/functions/_shared/transactional-emails.ts', 'emails');
  const { withResponsiveShell } = await load('supabase/functions/_shared/email-responsive.ts', 'responsive');
  const { normalizeEmailLinks } = await load('supabase/functions/_shared/email-links.ts', 'links');
  const t = M.TRANSACTIONAL_TEMPLATES.find((x) => x.key === 'ws_semester_story');
  assert.ok(t, 'in transactional-emails.ts');
  assert.equal(t.subject, 'Your {{semester_label}} at Minerva, in review | Minerva IMS');
  // Step 124: the story is on Membership.
  assert.match(t.body, /membership\?story=1/);
  assert.match(t.body, /\{\{unsubscribe_url\}\}&amp;topic=stories/);
  assert.match(t.body, /until \{\{story_until\}\}/);
  const sql = read(EMAIL_MIGRATION);
  // Step 124 synchronised the stored copy again, after its new link.
  assert.ok(read('supabase/migrations/20270122090100_step124_commitment_status_story.sql').includes(`$s124$${withResponsiveShell(normalizeEmailLinks(t.body))}$s124$`), 'the stored copy is the source, rendered');
  assert.match(sql, /, true, 'stories', /);
  assert.match(sql, /'working_hours'\)\nON CONFLICT \(key\) DO NOTHING;/);
  assert.match(sql, /CHECK \(topic IN \('events', 'stories'\)\)/);
  assert.match(sql, /INSERT INTO public\.semester_story_notices \(semester_key, member_id\) VALUES \(v_key, r\.id\)\n    ON CONFLICT \(semester_key, member_id\) DO NOTHING;\n    IF FOUND THEN\n      PERFORM public\.enqueue_app_email\('ws_semester_story'/, 'the marker before the email');
  assert.match(sql, /now\(\) > v_opens \+ interval '14 days'/);
  assert.match(sql, /cron\.schedule\('process_semester_story_emails', '7 \* \* \* \*'/);
  assert.match(read('supabase/functions/handle-email-unsubscribe/index.ts'), /const OPT_OUT_TOPICS = new Set\(\['events', 'stories'\]\)/);
  const page = read('src/pages/Unsubscribe.tsx');
  assert.match(page, /asked === 'events' \|\| asked === 'stories' \? asked : null/);
  assert.match(page, /title: 'Stop the semester stories'/);
});

// ── Words ────────────────────────────────────────────────────────────

test('Step 123b: help, manual, How To Use, rules, and no em dash in anything it added', () => {
  assert.match(read('src/components/admin/HowToUse.tsx'), /'Your semester, in review \(Step 123b\):/);
  assert.match(read('src/lib/workspace-guide.ts'), /id: 'semester-story', title: 'Your semester, in review'/);
  assert.match(read('src/lib/workspace-manual.ts'), /Step 123b: twice a year your semester in review opens here/);
  const agents = read('AGENTS.md');
  for (const w of ['SemesterStoryCard', 'milan-sky-data.ts', 'process_semester_story_emails']) assert.ok(agents.includes(w), w);
  for (const f of [
    'src/lib/semester-review.ts', 'src/lib/milan-sky.ts', 'src/lib/milan-sky-data.ts', 'src/components/admin/motion/sky-draw.ts',
    'src/components/admin/motion/semester-story.ts', 'src/components/admin/motion/SemesterReview.tsx', 'src/components/admin/profile/SemesterStoryCard.tsx',
    'src/pages/Unsubscribe.tsx', REVIEW_MIGRATION, EMAIL_MIGRATION, 'scripts/step123b.test.mjs',
  ]) assert.ok(!read(f).includes(EM_DASH), f);
});
