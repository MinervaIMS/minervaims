// =====================================================================
// STEP 119.
// ---------------------------------------------------------------------
// 1. Division Fit: no pause button and no "Welcome", no situation theme,
//    one continuous progress bar, a lighter result under its new title;
//    the lion a third larger and round on every browser; the background's
//    purple easier to see, the Abstract look kept for later.
// 2. Recruiting: the fund of a Portfolio Management applicant.
// 3. Treasury: PDF receipts, search, filters and order.
// 4. People: the expulsion mark, kept on the person.
// 5. Emails: at once or in working hours; the two report emails.
// 6. My Profile: a partner code opens from a sealed pack.
// 7. Documentation, the access matrix, the rules, no em dash.
//
//   node --test scripts/step119.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step119.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step119-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({ entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', logLevel: 'silent' });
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
const PART1 = migration('_step119_fund_treasury_expulsion.sql');
const PART2 = migration('_step119_email_hours_reports.sql');

// ── 1. Division Fit and the lion ────────────────────────────────────

test('Division Fit: no Welcome, no pause button, no theme label, no year note', () => {
  const page = read('src/pages/DivisionFit.tsx');
  assert.doesNotMatch(page, />Welcome</, 'no Welcome on the first screen');
  assert.doesNotMatch(page, /MotionToggle|useFitMotion|motion\.paused/, 'no pause button anywhere');
  assert.doesNotMatch(page, /phase\.question\.label/, 'the situation\'s theme (MUSIC, FERRARI) is never shown');
  assert.doesNotMatch(page, /It only changes how we word the questions/);
  assert.doesNotMatch(read('src/components/division-fit/FitBackdrop.tsx'), /MotionToggle|aria-pressed|Pause|Play/);
  assert.match(read('src/index.css'), /\.df-cta \{ padding: 0\.8125rem 2rem; font-size: 1\.0625rem; line-height: 1\.4; \}/, 'buttons a size smaller in the test');
});

test('Division Fit: the result under its own title, lighter, with the plain guidance line', async () => {
  const page = read('src/pages/DivisionFit.tsx');
  // Step 120: the question the test opens on heads every other screen; Step 127: not
  // the result's, which keeps it for readers of the page only (sr-only).
  assert.match(page, /\{phase\.kind === 'result' && <h1 className="sr-only" data-fit-title>\{FIT_RESULT_TITLE\}<\/h1>\}/);
  assert.match(page, /\{phase\.kind !== 'result' && <h1 className="font-serif text-lg leading-tight text-accent sm:text-xl" data-fit-title>\{FIT_INTRO_TITLE\}<\/h1>\}/);
  assert.match(page, /\{phase\.kind !== 'result' && <FitProgress index=\{progress\.index\} total=\{progress\.total\} \/>\}/, 'no progress on the result');
  const { FIT_RESULT_TITLE } = await load('src/lib/division-fit-progress.ts', 'progress');
  assert.equal(FIT_RESULT_TITLE, 'What division in Minerva suits you best?');
  const result = read('src/components/division-fit/FitResultView.tsx');
  for (const gone of ['What led us here', 'Supported', 'Your answers support it too', 'The evidence for it is lighter', 'situations', 'Your match', 'Thank you. Here', 'do not support a reliable second suggestion']) {
    assert.ok(!result.includes(gone), `gone: ${gone}`);
  }
  assert.ok(result.includes('Here’s where we think you’d feel at home'));
  assert.match(result, /This result is not a selection criterion: it is purely guidance for prospective applicants\./);
  assert.match(result, /<SecondChoice place=\{result\.second\} \/>/);
});

test('Division Fit: one continuous bar that fills smoothly, with a light passing inside it', async () => {
  const bar = read('src/components/division-fit/FitProgress.tsx');
  assert.match(bar, /className="df-track"/);
  assert.match(bar, /translate3d\(\$\{\(\(fill - 1\) \* 100\)\.toFixed\(2\)\}%, 0, 0\)/);
  assert.match(bar, /df-track__sheen/);
  assert.doesNotMatch(bar, /All done, thank you/);
  const { fitProgressFill } = await load('src/components/division-fit/FitProgress.tsx', 'bar');
  assert.equal(fitProgressFill(1, 7), 0.5 / 7);
  assert.equal(fitProgressFill(7, 7), 6.5 / 7);
  assert.equal(fitProgressFill(8, 7), 1);
  assert.ok(fitProgressFill(5, 6) > fitProgressFill(4, 7), 'one question fewer glides further, never back');
  const css = read('src/index.css');
  assert.match(css, /\.df-track__fill \{ position: absolute; inset: 0; overflow: hidden; background: hsl\(var\(--accent\)\); transition: transform 700ms/);
  assert.match(css, /@keyframes df-sheen \{ 0% \{ transform: translate3d\(-120%, 0, 0\); \} 55%, 100% \{ transform: translate3d\(320%, 0, 0\); \} \}/);
  assert.match(css, /\.df-track__fill, \.df-option \{ transition: none !important; \}\s*\.df-track__sheen \{ animation: none !important; display: none; \}/, 'still under reduced motion');
});

test('the lion: round ends from an exact radius, every line fits a phone', async () => {
  const css = read('src/index.css');
  const block = css.slice(css.indexOf('THE LION ON EVERY PAGE (Step 118'), css.indexOf('THE CARD MORPHS FROM ONE SCREEN TO THE NEXT'));
  // Step 120: a quarter smaller on a phone, a tenth larger on a computer (step120.test.mjs).
  assert.match(block, /--lion: 3\.5625rem;/);
  assert.match(block, /\.fit-launcher \{ --lion: 4\.7919rem;/, 'Step 121: 15% smaller on a computer');
  assert.match(block, /--lion-r: calc\(var\(--lion\) \/ 2 - 0\.5px\);/);
  for (const m of block.matchAll(/clip-path: (inset\([^;]*\));/g)) {
    assert.doesNotMatch(m[1], /9999px/, `never a radius Safari draws square: ${m[0]}`);
    assert.match(m[1], /round var\(--lion-r\)/);
  }
  assert.match(block, /-webkit-clip-path: inset\(0 0 0 calc\(100% - var\(--lion\)\) round var\(--lion-r\)\);/);
  assert.match(read('src/components/division-fit/FitLauncher.tsx'), /width=\{90\} height=\{90\}/);
  const L = await load('src/lib/division-fit-launcher.ts', 'launcher');
  // Step 127: "Which division in Minerva is yours?" (35 characters) needs 319.2px of the 320px
  // a 360px phone leaves the pill, with its left padding 1rem there (measured in a browser).
  for (const line of L.FIT_LAUNCHER_LINES) assert.ok(line.length <= 35, `fits a 360px phone: ${line}`);
  assert.match(block, /@media \(max-width: 389px\) \{\s*\.fit-launcher__text \{ font-size: 1rem; \}[\s\S]*?\.fit-launcher__pill \{ padding-left: 1rem; \}\s*\}/);
  assert.deepEqual(L.FIT_LAUNCHER_LINES, ['Which division in Minerva is yours?', 'Find your Minerva division', 'Which division suits you best?']);
});

test('the background: purple easier to see on black, the Abstract look kept a little less saturated', async () => {
  const L = await load('src/lib/division-fit-launcher.ts', 'looks');
  assert.equal(L.FIT_BACKDROP_LOOK, 'black');
  assert.deepEqual(L.FIT_BACKDROP_LOOKS, ['black', 'abstract']);
  const css = read('src/index.css');
  assert.match(css, /\.fitbg__glow--a \{[^}]*hsl\(252 68% 40% \/ 0\.62\)/);
  assert.match(css, /\.fitbg__horizon \{[^}]*hsl\(252 68% 38% \/ 0\.6\)/);
  const abstract = css.slice(css.indexOf('KEPT FOR LATER (Step 119)'), css.indexOf('@media (prefers-reduced-motion: reduce)', css.indexOf('KEPT FOR LATER (Step 119)')));
  const sats = [...abstract.matchAll(/hsl\(252 (\d+)% /g)].map((m) => Number(m[1]));
  assert.ok(sats.length >= 3);
  for (const s of sats) assert.ok(s < 68, `a little less saturated than the first draw (68%, 55%, 41%): ${s}%`);
  const bd = read('src/components/division-fit/FitBackdrop.tsx');
  assert.match(bd, /look === 'abstract'/);
  assert.match(bd, /fitbg__orb fitbg__orb--a/);
});

// ── 2. The fund of a Portfolio Management applicant ─────────────────

test('the fund: asked after Portfolio Management, checked by the server, shown to the reviewers', async () => {
  const F = await load('src/lib/portfolio-fund.ts', 'fund');
  assert.deepEqual(F.PORTFOLIO_FUNDS, ['long-short', 'multi-asset']);
  assert.equal(F.needsFund('portfolio', ''), true);
  assert.equal(F.needsFund('equity', 'portfolio'), true);
  assert.equal(F.needsFund('equity', 'macro'), false);
  assert.equal(F.FIT_TO_FUND.LS, 'long-short');
  assert.equal(F.FIT_TO_FUND.MA, 'multi-asset');
  assert.equal(F.fundLabel('multi-asset'), 'Multi-Asset Global Opportunities Fund');
  assert.equal(F.fundLabel(null), '-');
  const apply = read('src/pages/Apply.tsx');
  assert.match(apply, /needsFund\(f\.first_choice, f\.second_choice\) && \(/);
  assert.match(apply, /<Field label="Which fund\? \*" id="apply-fund">/);
  assert.match(apply, /portfolio_fund: fund/, 'a fund result fills in the fund');
  const fn = read('supabase/functions/submit-application/index.ts');
  assert.match(fn, /const PORTFOLIO_FUNDS = \['long-short', 'multi-asset'\];/);
  assert.match(fn, /if \(namesPortfolio && !PORTFOLIO_FUNDS\.includes\(fields\.portfolio_fund\)\)/);
  assert.match(fn, /portfolio_fund: portfolioFund,/);
  const screening = read('src/components/admin/CandidatesManagement.tsx');
  assert.match(screening, /<ColumnFilter label="Fund" options=\{fundOptions\} selected=\{fundFilter\} onChange=\{setFundFilter\} \/>/);
  assert.match(screening, /\{ key: 'fund', label: 'Fund', options: fundOptions, selected: fundFilter, onChange: setFundFilter \}/);
  assert.match(read('src/components/admin/recruiting/CandidateProfile.tsx'), /<Info label="Fund" value=\{fundLabel\(app\.portfolio_fund\)\} \/>/);
  const sql = read(PART1);
  assert.match(sql, /ALTER TABLE public\.applications ADD COLUMN IF NOT EXISTS portfolio_fund text;/);
  assert.match(sql, /CHECK \(portfolio_fund IS NULL OR portfolio_fund IN \('long-short', 'multi-asset'\)\)/);
});

// ── 3. Treasury ─────────────────────────────────────────────────────

test('Treasury: search, filters and order', async () => {
  const T = await load('src/lib/treasury-register.ts', 'treasury');
  const rows = [
    { id: 'a', amount: -45, flow: 'out', description: 'Printing', source: 'manual', execution_date: '2026-11-10', academic_semester: 'Sep-Jan 2026', is_auto: false, created_at: '2026-11-10T09:00:00Z', receipt_path: 'receipts/x.pdf', receipt_name: 'print.pdf' },
    { id: 'b', amount: 1200, flow: 'in', description: 'Membership fees', source: 'Membership fees', execution_date: '2026-10-20', academic_semester: 'Sep-Jan 2026', is_auto: true, created_at: '2026-10-20T09:00:00Z' },
    { id: 'c', amount: 500, flow: 'in', description: 'CASA funding', source: 'CASA funding', execution_date: '2026-04-02', academic_semester: 'Feb-Aug 2026', is_auto: false, created_at: '2026-04-02T09:00:00Z' },
  ];
  const none = { flow: [], source: [], semester: [], kind: [], receipt: [] };
  assert.deepEqual(T.treasuryRows(rows, '', none, 'date-desc').map((r) => r.id), ['a', 'b', 'c']);
  assert.deepEqual(T.treasuryRows(rows, '', none, 'date-asc').map((r) => r.id), ['c', 'b', 'a']);
  assert.deepEqual(T.treasuryRows(rows, '', none, 'amount-desc').map((r) => r.id), ['b', 'c', 'a']);
  assert.deepEqual(T.treasuryRows(rows, 'casa', none, 'date-desc').map((r) => r.id), ['c']);
  assert.deepEqual(T.treasuryRows(rows, '45', none, 'date-desc').map((r) => r.id), ['a'], 'an amount without its sign');
  assert.deepEqual(T.treasuryRows(rows, 'print.pdf', none, 'date-desc').map((r) => r.id), ['a'], 'the receipt\'s name');
  assert.deepEqual(T.treasuryRows(rows, '', { ...none, receipt: ['without'] }, 'date-desc').map((r) => r.id), ['b', 'c']);
  assert.deepEqual(T.treasuryRows(rows, '', { ...none, kind: ['auto'] }, 'date-desc').map((r) => r.id), ['b']);
  assert.deepEqual(T.treasuryRows(rows, '', { ...none, flow: ['out'] }, 'date-desc').map((r) => r.id), ['a']);
  const opts = T.treasuryFilterOptions(rows);
  assert.deepEqual(opts.semester.map((o) => o.value), ['Sep-Jan 2026', 'Feb-Aug 2026'], 'newest semester first');
  assert.deepEqual(opts.source.map((o) => o.value), ['CASA funding', 'manual', 'Membership fees']);
  const page = read('src/components/admin/Treasury.tsx');
  assert.match(page, /<FilterSheet groups=\{filterGroups\}/);
  assert.match(page, /<FilterSummary/);
  assert.match(page, /aria-label="Search the treasury register"/);
  for (const label of ['Description', 'Source', 'Semester', 'Receipt', 'Amount']) assert.match(page, new RegExp(`<ColumnFilter label="${label}"`), label);
  assert.match(page, /RegisterFrame/);
});

test('Treasury: a PDF receipt per entry, in a private bucket, through the function only', () => {
  const fn = read('supabase/functions/admin-treasury/index.ts');
  assert.match(fn, /const RECEIPTS = 'treasury-receipts';/);
  assert.match(fn, /if \(action === 'receipt-upload-url'\) \{\s*if \(!canManage\)/);
  assert.match(fn, /if \(action === 'receipt-attach'\) \{\s*if \(!canManage\)/);
  assert.match(fn, /String\.fromCharCode\(\.\.\.head\) === '%PDF-'/, 'the bytes decide, not the name');
  assert.match(fn, /createSignedUrl\(entry\.receipt_path, 5 \* 60\)/, 'a link that lasts five minutes');
  const sql = read(PART1);
  assert.match(sql, /VALUES \('treasury-receipts', 'treasury-receipts', false, 10485760, ARRAY\['application\/pdf'\]\)/);
  assert.doesNotMatch(sql, /storage\.objects/, 'no policy opens the bucket to a browser');
  for (const c of ['receipt_path text', 'receipt_name text', 'receipt_added_at timestamptz']) assert.ok(sql.includes(`ADD COLUMN IF NOT EXISTS ${c}`), c);
  const api = read('src/lib/ops-api.ts');
  assert.match(api, /export const RECEIPT_MAX_BYTES = 10 \* 1024 \* 1024;/);
  assert.match(api, /uploadToSignedUrl\(link\.path, link\.token, file, \{ contentType: 'application\/pdf' \}\)/);
  const page = read('src/components/admin/Treasury.tsx');
  assert.match(page, /accept="application\/pdf,\.pdf"/);
  assert.match(page, /Attach receipt/);
  const reg = read('supabase/functions/_shared/activity-registry.ts');
  assert.match(reg, /'admin-treasury': \['list', 'receipt-upload-url', 'receipt-url'\]/);
  assert.match(reg, /'receipt-attach': 'upload',/);
  assert.match(read('src/lib/activity-sentences.ts'), /'admin-treasury:receipt-attach': \['Attached a receipt to the treasury entry \{n\}'/);
});

// ── 4. The expulsion mark ───────────────────────────────────────────

test('the expulsion mark: kept on the person, shown where their history shows, never on the website', async () => {
  const sql = read(PART1);
  assert.match(sql, /ALTER TABLE public\.people ADD COLUMN IF NOT EXISTS expelled_semester text;/);
  assert.match(sql, /CREATE TRIGGER members_mark_person_expelled\s+AFTER INSERT OR UPDATE OF membership_status ON public\.members/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.person_set_expelled\(uuid, text, uuid\) FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /'linkedin_url', li\.url, 'expelled', p\.expelled_semester\)/, 'Time Machine rows');
  assert.match(sql, /'expelled', CASE WHEN p\.expelled_semester IS NOT NULL THEN jsonb_build_object\('semester'/, 'the person record');
  assert.match(sql, /'expelled', pe\.expelled_semester\) AS o/, 'Members and Alumni');
  assert.match(sql, /WHERE ap\.status = 'open' AND p\.expelled_semester IS NULL\);/, 'never under To complete');
  assert.doesNotMatch(sql, /public_past_boards|public_reports/, 'nothing public changes');
  const fn = read('supabase/functions/admin-rosters/index.ts');
  assert.match(fn, /if \(action === 'set-expelled'\) \{/);
  assert.ok(fn.indexOf("if (action === 'set-expelled')") > fn.indexOf("if (!canEdit) return json({ error: 'Only the President and the Vice-President"), 'behind the President and Vice-President gate');
  for (const f of ['src/components/admin/TimeMachine.tsx', 'src/components/admin/PersonRecord.tsx', 'src/components/admin/AlumniManagement.tsx', 'src/components/admin/MembersManagement.tsx']) {
    assert.match(read(f), /<ExpelledTag semester=\{/, f);
  }
  assert.match(read('src/components/admin/PendingAlumni.tsx'), />Expelled<\/Button>/);
  const E = await load('src/lib/expulsion.ts', 'expulsion');
  assert.equal(E.semesterLabelOf('2025-fall'), 'Fall 2025');
  assert.deepEqual(E.expulsionSemesters([{ semester: '2024-fall' }, { semester: '2025-spring' }, { semester: '2027-fall' }], '2026-fall'), ['2026-fall', '2025-spring', '2024-fall'], 'newest first, never after the current one');
  const policy = read('src/pages/PrivacyPolicy.tsx').replace(/\s+/g, ' ');
  assert.ok(policy.includes("Where it applies, the roster also records that a member was expelled under Article 9 of the Statute, and in which semester; it is visible only to those who can see that person's past semesters."));
  assert.match(policy, /lastUpdated="December (5th|6th|8th|10th|11th|12th), 2026"/);
  for (const f of ['src/lib/site-search-data.ts', 'src/pages/MembersIndex.tsx', 'src/pages/Alumni.tsx']) assert.doesNotMatch(read(f), /expelled/i, `${f} says nothing`);
});

// ── 5. Emails ───────────────────────────────────────────────────────

test('when an email goes out: one classification, mirrored, the right emails at once', async () => {
  assert.equal(read('src/lib/email-send-window.ts'), read('supabase/functions/_shared/email-send-window.ts'), 'mirrored');
  const W = await load('supabase/functions/_shared/email-send-window.ts', 'window');
  for (const k of ['application_received', 'interview_invitation', 'call_invitation', 'offer_to_join', 'interview_booking_reminder_24h', 'acceptance_reminder',
    'event_registration_confirmation', 'ws_event_reminder_24h_attending', 'ws_event_reminder_1w', 'event_waitlist_promoted', 'internal_form_receipt',
    'commitment_recorded', 'declaration_signed', 'company_visit_invited', 'staff_interview_booked', 'call_reminder_30m', 'ws_report_upload_thanks']) {
    assert.equal(W.sendWindowOf(k), 'immediate', k);
  }
  for (const k of ['rejection_pre_interview', 'rejection_post_interview', 'commitment_request', 'ws_fee_collection', 'ws_complete_profile', 'ws_event_thank_you', 'ws_report_media_coverage']) {
    assert.equal(W.sendWindowOf(k), 'working_hours', k);
  }
  const at = (s) => new Date(s);
  assert.equal(W.inWorkingHours(at('2026-12-07T07:30:00Z')), true, 'Monday 08:30 in Rome');
  assert.equal(W.inWorkingHours(at('2026-12-07T19:30:00Z')), false, 'Monday 20:30');
  assert.equal(W.inWorkingHours(at('2026-12-05T15:30:00Z')), true, 'Saturday 16:30');
  assert.equal(W.inWorkingHours(at('2026-12-05T16:30:00Z')), false, 'Saturday 17:30');
  assert.equal(W.inWorkingHours(at('2026-12-06T10:00:00Z')), false, 'never on Sunday');
  assert.equal(W.nextWorkingTime(at('2026-12-05T16:30:00Z')).toISOString(), '2026-12-07T07:00:00.000Z', 'Saturday evening waits for Monday 08:00');
  assert.equal(W.nextWorkingTime(at('2027-03-28T01:00:00Z')).toISOString(), '2027-03-29T06:00:00.000Z', 'across the clock change');
  // The migration starts every email with the window of the file.
  const sql = read(PART2);
  const held = Object.entries(W.EMAIL_SEND_WINDOWS).filter(([, w]) => w === 'working_hours').map(([k]) => k).sort();
  const list = sql.match(/UPDATE public\.auto_email_templates SET send_window = 'working_hours'\s+WHERE key IN \(([^)]*)\);/)[1];
  assert.deepEqual([...list.matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]).sort(), held);
  assert.match(sql, /IF NOT EXISTS \(SELECT 1 FROM information_schema\.columns\s+WHERE table_schema = 'public' AND table_name = 'auto_email_templates' AND column_name = 'send_window'\) THEN/, 'set once: a window changed later is never overwritten');
});

test('the queue holds an email for working hours in one place, and lets it go with a fresh clock', () => {
  const sql = read(PART2);
  const gate = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.enqueue_email'), sql.indexOf('CREATE OR REPLACE FUNCTION public.release_held_emails'));
  assert.match(gate, /IF v_window = 'working_hours' AND NOT public\.email_in_working_hours\(now\(\)\) THEN/);
  assert.match(gate, /coalesce\(current_setting\('mims\.email_send_now', true\), ''\) <> 'on'/, 'a test goes at once');
  assert.match(gate, /RETURN pgmq\.send\(queue_name, payload\);\nEXCEPTION WHEN undefined_table THEN/, 'everything else as before');
  assert.match(sql, /jsonb_set\(r\.payload, '\{queued_at\}'/, 'the queue\'s hour counts from the release');
  assert.match(sql, /cron\.schedule\('release_held_emails', '\*\/5 \* \* \* \*'/);
  assert.match(sql, /REVOKE ALL ON public\.email_held FROM PUBLIC, anon, authenticated;/);
  assert.doesNotMatch(sql, /\bDELETE FROM\b|\bTRUNCATE\b|DROP TABLE/i);
  const fn = read('supabase/functions/admin-auto-emails/index.ts');
  assert.match(fn, /if \(action === 'set-send-window'\) \{/);
  assert.match(fn, /supabase\.rpc\('enqueue_app_email_now', \{ p_key: key, p_to: 'as\.minerva@unibocconi\.it', p_vars: sample \}\)/);
  const ui = read('src/components/admin/AutoEmails.tsx');
  assert.match(ui, /aria-label=\{`When \$\{t\.name\} goes out`\}/);
  assert.match(ui, /Send a test to the Society mailbox/);
});

test('the two report emails: written in the source, stored as rendered, sent once and never for the archive', async () => {
  const src = read('supabase/functions/_shared/transactional-emails.ts');
  assert.match(src, /t\('ws_report_media_coverage', /);
  assert.match(src, /t\('ws_report_upload_thanks', /);
  assert.match(src, /<strong>LinkedIn:<\/strong> on weekdays only, always\.<br \/><strong>Instagram:<\/strong> reports go out on weekdays\./);
  assert.match(src, /within the next 48 hours/);
  assert.match(src, /Share the link with your team/);
  // The stored copy is the source, made responsive, as every email.
  const entry = join(CACHE, 'render.ts');
  writeFileSync(entry, `import { TRANSACTIONAL_TEMPLATES } from '${join(ROOT, 'supabase/functions/_shared/transactional-emails.ts')}';
import { withResponsiveShell } from '${join(ROOT, 'supabase/functions/_shared/email-responsive.ts')}';
import { normalizeEmailLinks } from '${join(ROOT, 'supabase/functions/_shared/email-links.ts')}';
export const OUT = TRANSACTIONAL_TEMPLATES.filter((t) => t.key.startsWith('ws_report_')).map((t) => ({ key: t.key, subject: t.subject, body: withResponsiveShell(normalizeEmailLinks(t.body)) }));
`);
  const rendered = join(CACHE, 'render.mjs');
  buildSync({ entryPoints: [entry], bundle: true, outfile: rendered, format: 'esm', platform: 'node', logLevel: 'silent' });
  const { OUT } = await import(`${pathToFileURL(rendered).href}?${Date.now()}`);
  const sql = read(PART2);
  // Step 120 re-signed both (Operations Team) and stored the new copies.
  const stored = sql + read('supabase/migrations/20261231090000_step120_alumni_and_report_emails.sql');
  assert.equal(OUT.length, 2);
  for (const t of OUT) {
    assert.ok(stored.includes(t.body), `${t.key}: the stored copy is the rendered source`);
    assert.ok(sql.includes(t.subject), `${t.key}: subject`);
    assert.doesNotMatch(t.body, /unsubscribe_url/, `${t.key} is not optional`);
  }
  assert.match(sql, /CREATE TRIGGER report_mark_published\s+AFTER INSERT OR UPDATE OF status ON public\.archive_files/);
  assert.doesNotMatch(sql, /UPDATE public\.archive_files/, 'the report itself is never touched');
  assert.match(sql, /rp\.published_at <= now\(\) - interval '12 hours'/);
  assert.match(sql, /IF public\.email_in_working_hours\(now\(\)\) THEN/);
  assert.match(sql, /mm\.role IN \('head_of_media', 'media_analyst'\) AND mm\.membership_status = 'active'/);
  assert.match(sql, /f\.date >= \(rp\.published_at AT TIME ZONE 'Europe\/Rome'\)::date - 60/, 'never for the archive\'s older reports');
  assert.match(sql, /cron\.schedule\('process_report_emails', '\*\/10 \* \* \* \*'/);
});

test('on a database: held and released, the report emails once, the expulsion marked', { skip: !PG && 'MIMS_PG not set' }, () => {
  // SQL and TypeScript agree on working hours, every hour of a fortnight across the clock change.
  const W = execFileSync(process.execPath, ['-e', `
    require(${JSON.stringify(join(ROOT, 'node_modules', 'esbuild'))}).buildSync({ entryPoints: [${JSON.stringify(join(ROOT, 'supabase/functions/_shared/email-send-window.ts'))}], bundle: true, outfile: ${JSON.stringify(join(CACHE, 'w.cjs'))}, format: 'cjs', platform: 'node', logLevel: 'silent' });
    const W = require(${JSON.stringify(join(CACHE, 'w.cjs'))});
    const out = [];
    for (let h = 0; h < 24 * 14; h += 1) { const d = new Date(Date.UTC(2027, 2, 20, 0, 17) + h * 3600e3); out.push(d.toISOString() + ' ' + W.inWorkingHours(d) + ' ' + W.nextWorkingTime(d).toISOString()); }
    console.log(out.join('\\n'));
  `], { encoding: 'utf8' }).trim().split('\n');
  const values = W.map((l) => `('${l.split(' ')[0]}'::timestamptz)`).join(',');
  const db = psql(['-qAt'], `SELECT to_char(t AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"') || ' ' || public.email_in_working_hours(t) || ' ' || to_char(public.email_next_working_time(t) AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"') FROM (VALUES ${values}) v(t);`)
    .trim().split('\n').map((l) => l.replace(/ t /, ' true ').replace(/ f /, ' false '));
  assert.deepEqual(db, W);

  const out = psql(['-qAt'], `
    BEGIN;
    CREATE OR REPLACE FUNCTION public.email_in_working_hours(p_at timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    SELECT public.enqueue_app_email('rejection_pre_interview', 'held.s119@example.org', '{"first_name":"Test"}');
    SELECT public.enqueue_app_email('application_received', 'now.s119@example.org', '{"first_name":"Test"}');
    SELECT 'held=' || count(*) FROM public.email_held WHERE released_at IS NULL AND payload->>'to' = 'held.s119@example.org';
    SELECT 'note=' || (error_message LIKE 'Held for working hours until %') FROM public.email_send_log WHERE recipient_email = 'held.s119@example.org';
    CREATE OR REPLACE FUNCTION public.email_in_working_hours(p_at timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    UPDATE public.email_held SET release_at = now() - interval '1 minute';
    SELECT 'released=' || public.release_held_emails();
    SELECT 'note_after=' || (error_message IS NULL) FROM public.email_send_log WHERE recipient_email = 'held.s119@example.org';
    INSERT INTO auth.users (id, email) VALUES ('00000000-0000-4000-8000-0000000119b1', 'uploader.s119@example.org');
    INSERT INTO public.members (first_name, surname, division, role, membership_status, email) VALUES
      ('Maria', 'Media', 'media', 'head_of_media', 'active', 'head.s119@example.org'),
      ('Mario', 'Analyst', 'media', 'media_analyst', 'active', 'analyst.s119@example.org'),
      ('Old', 'Analyst', 'media', 'media_analyst', 'expelled', 'gone.s119@example.org');
    INSERT INTO public.archive_files (title, file_url, date, division, status, created_by, slug) VALUES
      ('S119 fresh', 'x', current_date, 'equity', 'published', '00000000-0000-4000-8000-0000000119b1', 's119-fresh'),
      ('S119 archive', 'y', current_date - 400, 'macro', 'published', '00000000-0000-4000-8000-0000000119b1', 's119-archive'),
      ('S119 draft', 'z', current_date, 'quant', 'draft', '00000000-0000-4000-8000-0000000119b1', 's119-draft');
    SELECT 'too_soon=' || public.process_report_emails();
    UPDATE public.report_publications SET published_at = now() - interval '13 hours';
    SELECT 'run=' || public.process_report_emails();
    SELECT 'again=' || public.process_report_emails();
    SELECT 'sent=' || string_agg(template_name || ':' || recipient_email, ',' ORDER BY template_name, recipient_email) FROM public.email_send_log WHERE recipient_email LIKE '%.s119@example.org' AND template_name LIKE 'ws_report_%';
    ROLLBACK;
  `);
  const has = (s) => assert.ok(out.includes(s), `${s}\n${out}`);
  has('held=1'); has('note=true'); has('released=1'); has('note_after=true');
  has('too_soon=0'); has('run=3'); has('again=0');
  has('sent=ws_report_media_coverage:analyst.s119@example.org,ws_report_media_coverage:head.s119@example.org,ws_report_upload_thanks:uploader.s119@example.org');
});

// ── 6. The sealed pack ──────────────────────────────────────────────

test('a partner code opens from a sealed pack on a stage of its own', () => {
  const pack = read('src/components/admin/profile/ScratchCode.tsx');
  // Step 120: a fifth slower (950, 380, 700 in Step 119).
  assert.match(pack, /export const PACK_TIMING = \{ charge: 1140, burst: 460, settle: 840 \} as const;/);
  assert.match(pack, /later\(PACK_TIMING\.charge, \(\) => \{ remember\(\); setPhase\('burst'\); \}\);/, 'remembered at the burst');
  assert.match(pack, /if \(reducedMotion\(\)\) \{ remember\(\); setPhase\('card'\); setRevealed\(true\); return; \}/);
  assert.match(pack, /<DialogContent className="mpack-stage/);
  assert.match(pack, />Skip<\/Button>/);
  assert.match(pack, /navigator\.clipboard\.writeText\(code\)/);
  assert.match(read('src/components/admin/profile/MemberBenefits.tsx'), /logo=\{b\.logo_url\}/);
  const css = read('src/index.css');
  const block = css.slice(css.indexOf("A PARTNER CODE'S PACK (Step 119"));
  for (const m of block.matchAll(/@keyframes\s+(mpack-[\w-]+)\s*\{([\s\S]*?\})\s*\}/g)) {
    const props = new Set([...m[2].matchAll(/([a-z-]+)\s*:/g)].map((x) => x[1]));
    for (const p of props) assert.ok(['opacity', 'transform'].includes(p), `${m[1]} moves ${p}`);
  }
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.mpack \*, \.mpack \{ animation: none !important; transition: none !important; \}/);
  assert.match(css, /html\[data-ws-scale\] \.mpack-stage \{ width: calc\(100vw \/ var\(--ws-scale\)\) !important; height: calc\(100dvh \/ var\(--ws-scale\)\) !important; \}/, 'the screen given back inside the 90% workspace');
});

// ── 7. Documentation, the matrix, the rules ─────────────────────────

test('the help, the manual, How To Use, the matrix and the rules say it', () => {
  const guide = read('src/lib/workspace-guide.ts');
  for (const id of ['fund', 'expelled', 'register', 'receipts', 'send-window', 'report-emails', 'scratch']) assert.match(guide, new RegExp(`\\{ id: '${id}', title: `), id);
  const manual = read('src/lib/workspace-manual.ts');
  assert.match(manual, /Since Step 119 an entry can carry its receipt/);
  assert.match(manual, /Since Step 119 each email goes out at once or in working hours/);
  const how = read('src/components/admin/HowToUse.tsx');
  for (const w of ['Treasury (Step 119)', 'People (Step 119)', 'Emails (Step 119)', 'Recruiting and the website (Step 119)']) assert.ok(how.includes(w), w);
  const matrix = read('src/lib/access/matrix.ts');
  assert.match(matrix, /rule: 'expulsion_mark',\s*resource: 'people-rosters',/);
  assert.match(matrix, /rule: 'treasury_receipts',\s*resource: 'ops-treasury',/);
  const agents = read('AGENTS.md');
  for (const w of ['src/lib/portfolio-fund.ts', 'treasury-receipts', 'people.expelled_semester', 'auto_email_templates.send_window', 'process_report_emails']) assert.ok(agents.includes(w), w);
});

test('no em dash in anything this step wrote', () => {
  for (const f of [
    'src/pages/DivisionFit.tsx', 'src/components/division-fit/FitProgress.tsx', 'src/components/division-fit/FitResultView.tsx', 'src/components/division-fit/FitBackdrop.tsx',
    'src/components/division-fit/FitShell.tsx', 'src/components/division-fit/FitLauncher.tsx', 'src/lib/division-fit-launcher.ts', 'src/lib/portfolio-fund.ts',
    'src/lib/treasury-register.ts', 'src/components/admin/Treasury.tsx', 'src/lib/expulsion.ts', 'src/components/admin/people/ExpelledTag.tsx',
    'src/components/admin/profile/ScratchCode.tsx', 'src/lib/email-send-window.ts', 'supabase/functions/admin-treasury/index.ts', PART1, PART2,
  ]) assert.ok(!read(f).includes(EM_DASH), f);
});
