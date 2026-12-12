// =====================================================================
// STEP 114.
// ---------------------------------------------------------------------
// Partner companies and student associations on /partnerships, the
// members' codes (never on the website), the joint reports and events,
// Application Setup on one page, the Applicant Preview's devices filling
// their screens, Flagship work removed, Contacts ending with its numbers,
// the phone's dock on the left beside the help button with shadows that
// are never cut, the Society's name on the phone's Dashboard, and the
// stylesheets travelling with Microsoft Clarity's recordings.
//
//   node --test scripts/step114.test.mjs
//   DIST=<built site> MIMS_PG=<psql connection> node --test scripts/step114.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const code = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const PG = process.env.MIMS_PG;
const DIST = process.env.DIST;
const migrationPath = (name) => {
  for (const dir of ['supabase/migrations', 'drizzle/migrations']) {
    let files = [];
    try { files = readdirSync(join(ROOT, dir)); } catch { continue; }
    const f = files.find((x) => x.endsWith(`_${name}.sql`));
    if (f) return `${dir}/${f}`;
  }
  throw new Error(`migration ${name} not found`);
};
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step114-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({ entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', alias: { '@': join(ROOT, 'src') }, logLevel: 'silent' });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);

// ── Partnerships ────────────────────────────────────────────────────

test('the partnerships migration: two kinds, the codes and the joint work closed to the browser, two readers', () => {
  const sql = read(migrationPath('step114_partnerships'));
  assert.match(sql, /ALTER TABLE public\.partnerships ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'company';/, 'the two partners already there are companies');
  assert.match(sql, /CHECK \(category IN \('company', 'association'\)\)/);
  for (const t of ['partnership_benefits', 'partnership_links']) {
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY;`), t);
    assert.match(sql, new RegExp(`REVOKE ALL ON public\\.${t} FROM PUBLIC, anon, authenticated;`), t);
  }
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.public_partnerships\(\) FROM PUBLIC, anon, authenticated;\s*GRANT EXECUTE ON FUNCTION public\.public_partnerships\(\) TO anon, authenticated, service_role;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.member_benefits\(\) FROM PUBLIC, anon, authenticated;\s*GRANT EXECUTE ON FUNCTION public\.member_benefits\(\) TO authenticated, service_role;/);
  const pub = sql.slice(sql.indexOf('FUNCTION public.public_partnerships()'), sql.indexOf('REVOKE ALL ON FUNCTION public.public_partnerships()'));
  assert.doesNotMatch(pub, /partnership_benefits|'code'/, 'the public reader carries no code');
  assert.match(pub, /f\.status = 'published' AND f\.deleted_at IS NULL/, 'a report only once published');
  assert.match(pub, /e\.show_on_website AND e\.event_type <> 'alumni_call'/, 'an event only if the website shows it');
  assert.match(pub, /WHERE p\.published/);
  const mem = sql.slice(sql.indexOf('FUNCTION public.member_benefits()'));
  assert.match(mem, /m\.membership_status IN \('active', 'on_exchange', 'one_semester_pause'\)/, 'members on the register');
  assert.match(mem, /r\.role = 'admin'/, 'and the association\'s own account');
  assert.doesNotMatch(sql, /\bDELETE FROM\b|\bTRUNCATE\b|\bDROP TABLE\b|\bUPDATE public\./, 'nothing deleted or rewritten');
});

test('the partnerships on a database: visitors read no code, members read them, alumni and candidates nothing', { skip: !PG && 'MIMS_PG not set' }, () => {
  for (let i = 0; i < 2; i++) psql(['-q', '-f', join(ROOT, migrationPath('step114_partnerships'))]);
  const out = psql(['-qAt'], `
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('11111111-1111-4111-8111-111111111111', 'member.t@example.com'), ('22222222-2222-4222-8222-222222222222', 'alum.t@example.com'), ('33333333-3333-4333-8333-333333333333', 'cand.t@example.com');
INSERT INTO public.members (user_id, first_name, surname, email, division, role, membership_status) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Tessa', 'Member', 'member.t@example.com', 'equity', 'analyst', 'active'),
  ('22222222-2222-4222-8222-222222222222', 'Albus', 'Alumnus', 'alum.t@example.com', 'equity', 'analyst', 'alumni');
INSERT INTO public.user_roles (user_id, role) VALUES ('33333333-3333-4333-8333-333333333333', 'candidate');
INSERT INTO public.partnerships (id, name, summary, url, published, category) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Tracker Co', 'Applications tracked.', 'https://example.com', true, 'company'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Hidden Co', null, null, false, 'company'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'Students Club', 'We write together.', null, true, 'association');
INSERT INTO public.partnership_benefits (partner_id, code, details) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'MINERVA20', '20% off.'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'HIDDEN10', null);
SELECT id AS rep FROM public.archive_files WHERE status = 'published' AND deleted_at IS NULL AND slug IS NOT NULL LIMIT 1 \\gset
INSERT INTO public.archive_files (id, title, file_url, date, division, status, slug) VALUES ('bbbbbbbb-0000-4000-8000-000000000001', 'Draft joint', 'x.pdf', '2026-01-01', 'equity', 'draft', 'draft-joint-t');
INSERT INTO public.events (id, title, date, place, show_on_website, event_type) VALUES
  ('cccccccc-0000-4000-8000-000000000001', 'Joint Panel T', '2026-03-01', 'Milan', true, 'guest'),
  ('cccccccc-0000-4000-8000-000000000002', 'Internal T', '2026-03-02', 'Milan', false, 'guest');
INSERT INTO public.partnership_links (partner_id, kind, target_id, position) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000003', 'report', :'rep', 0),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'report', 'bbbbbbbb-0000-4000-8000-000000000001', 1),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'event', 'cccccccc-0000-4000-8000-000000000001', 0),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'event', 'cccccccc-0000-4000-8000-000000000002', 1);
SET LOCAL ROLE anon;
SELECT 'public=' || public.public_partnerships()::text;
SELECT 'anon_benefits=' || has_function_privilege('anon', 'public.member_benefits()', 'execute');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
SELECT 'member=' || public.member_benefits()::text;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
SELECT 'alumnus=' || public.member_benefits()::text;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
SELECT 'candidate=' || public.member_benefits()::text;
RESET ROLE;
SELECT 'anon_table=' || has_table_privilege('anon', 'public.partnership_benefits', 'select') || ',' || has_table_privilege('authenticated', 'public.partnership_benefits', 'select') || ',' || has_table_privilege('authenticated', 'public.partnership_links', 'select');
ROLLBACK;
`);
  const got = Object.fromEntries(out.trim().split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  const pub = JSON.parse(got.public);
  assert.deepEqual(pub.map((p) => p.name).sort(), ['Students Club', 'Tracker Co'], 'a hidden partner is not on the website');
  assert.ok(!got.public.includes('MINERVA20') && !got.public.includes('HIDDEN10'), 'no code on the website');
  const club = pub.find((p) => p.name === 'Students Club');
  assert.equal(club.category, 'association');
  assert.equal(club.reports.length, 1, 'the draft report is left out');
  assert.deepEqual(club.events.map((e) => e.title), ['Joint Panel T'], 'the internal event is left out');
  assert.deepEqual(pub.find((p) => p.name === 'Tracker Co').reports, [], 'a company carries no joint work');
  assert.equal(got.anon_benefits, 'false', 'a visitor cannot ask for the codes');
  const member = JSON.parse(got.member);
  assert.deepEqual(member.map((b) => b.code).sort(), ['HIDDEN10', 'MINERVA20'], 'a member reads every code, the hidden company\'s too');
  assert.equal(got.alumnus, '[]');
  assert.equal(got.candidate, '[]');
  assert.equal(got.anon_table, 'false,false,false', 'the tables are closed to the browser');
});

test('admin-partnerships: the kind, the code and the joint work, each left alone when not sent', () => {
  const fn = read('supabase/functions/admin-partnerships/index.ts');
  assert.match(fn, /category: z\.enum\(\['company', 'association'\]\)\.optional\(\),/);
  assert.match(fn, /benefit: z\.object\(\{/);
  assert.match(fn, /links: z\.object\(\{\s*reports: z\.array\(z\.string\(\)\.uuid\(\)\)\.max\(40\)\.default\(\[\]\),\s*events: z\.array\(z\.string\(\)\.uuid\(\)\)\.max\(40\)\.default\(\[\]\),/);
  assert.match(fn, /if \(p\.benefit !== undefined\) \{/, 'the code is touched only when sent');
  assert.match(fn, /if \(p\.links\) \{\s*const \{ error: delErr \}/, 'the links only when sent');
  assert.match(fn, /return json\(\{ error: 'A joint report must be a published report of the archive\.' \}, 400\);/);
  assert.match(fn, /return json\(\{ error: 'A joint event must be one the website shows\.' \}, 400\);/);
  assert.match(fn, /\.insert\(\{ category: 'company', \.\.\.payload,/);
  assert.match(fn, /return json\(\{ partnerships: rows, choices \}\);/);
  assert.match(fn, /const RESOURCE = 'website-partnerships';/);
  // Hiding or showing sends no kind, code or links, so nothing else moves.
  const editor = read('src/components/admin/PartnershipsManagement.tsx');
  assert.match(editor, /await savePartner\(session, \{ id: p\.id, name: p\.name, summary: p\.summary, url: p\.url, logo_url: p\.logo_url, published: !p\.published \}\);/);
  assert.match(editor, /\.\.\.\(form\.category === 'company'\s*\? \{ benefit: \{ code: form\.code\.trim\(\) \|\| null, details: form\.details\.trim\(\) \|\| null \} \}\s*: \{ links: \{ reports: form\.reports, events: form\.events \} \}\),/);
  assert.match(editor, /data-members-only/);
  assert.match(editor, /<PickList label="Joint reports"/);
  assert.match(editor, /<PickList label="Joint events"/);
  assert.match(editor, /\{group\('company'\)\}\s*\{group\('association'\)\}/);
});

test('the Partnerships page: two groups apart, no code, the joint work linked', () => {
  const page = code('src/pages/Partnerships.tsx');
  // Step 133: the two headings are read from pages-content/partnerships.ts.
  assert.ok(page.indexOf('>{PARTNERSHIPS.companies.heading}</h2>') > 0 && page.indexOf('>{PARTNERSHIPS.companies.heading}</h2>') < page.indexOf('>{PARTNERSHIPS.associations.heading}</h2>'));
  const words = read('src/lib/pages-content/partnerships.ts');
  assert.match(words, /companies: \{ heading: 'Partner companies',/);
  assert.match(words, /associations: \{ heading: 'Student associations',/);
  assert.doesNotMatch(words, /\bcode\b|benefit/i, 'nothing about codes in the page\'s words either');
  assert.doesNotMatch(page, /\bcode\b|benefit/i, 'nothing about codes on the website');
  assert.match(page, /<Link to=\{`\/archive\/\$\{r\.slug\}`\}/, 'a joint report opens its page');
  assert.match(page, /<Link to=\{partnerEventPath\(e\.title\)\}/, 'a joint event opens the Events page at it');
  const api = read('src/lib/partnerships-api.ts');
  assert.match(api, /rpc\('public_partnerships'\)/);
  assert.match(api, /rpc\('member_benefits'\)/);
  assert.doesNotMatch(code('src/lib/partnerships-api.ts'), /from\('partnerships'\)/, 'visitors read through the function only');
  assert.match(api, /export const partnerEventPath = \(title: string\) => `\/events\?q=\$\{encodeURIComponent\(title\)\}`;/);
  assert.match(read('src/pages/Events.tsx'), /const qParam = \(searchParams\.get\("q"\) \?\? ""\)\.slice\(0, 200\);/, 'the Events page opens at ?q=');
});

test('My Profile, Membership: Member exclusive benefits, for members only, drawn only when there is something', () => {
  const card = read('src/components/admin/profile/MemberBenefits.tsx');
  assert.match(card, /<ProfileCard title="Member exclusive benefits" headingId="ms-benefits">/);
  assert.match(card, /if \(!benefits \|\| benefits\.length === 0\) return null;/);
  assert.match(card, /listMemberBenefits\(\)/);
  // Step 116: the code is copied from its scratch card, once revealed.
  assert.match(read('src/components/admin/profile/ScratchCode.tsx'), /navigator\.clipboard\.writeText\(code\)/);
  const page = read('src/components/admin/profile/MembershipPage.tsx');
  // Step 116: the certificate sits between the fee and the benefits.
  assert.match(page, /<MyFeeSection \/>[\s\S]{0,700}<MemberBenefits \/>/);
  const matrix = read('src/lib/access/matrix.ts');
  assert.match(matrix, /rule: 'member_benefits',\s*resource: 'my-role',/);
});

// ── Contacts and Flagship work ──────────────────────────────────────

test('Contacts ends with Working with Minerva in numbers; the figures leave the paragraphs', () => {
  const page = code('src/pages/Contacts.tsx');
  assert.match(page, /<NumbersSection pageKey="contacts" \/>\s*<\/>/);
  assert.doesNotMatch(page, /ContactFigures|KeyFigureValue/);
  assert.match(read('src/lib/key-numbers.ts'), /contacts: 'Working with Minerva in numbers',/);
  const sql = read(migrationPath('step114_contacts_numbers'));
  assert.match(sql, /INSERT INTO public\.key_number_pages \(page_key, slug, position\)/);
  assert.match(sql, /ON CONFLICT \(page_key, slug\) DO NOTHING;/);
  assert.doesNotMatch(sql, /\bDELETE\b|\bUPDATE\b/);
});

test('the contacts numbers on a database: six figures in order, twice the same', { skip: !PG && 'MIMS_PG not set' }, () => {
  for (let i = 0; i < 2; i++) psql(['-q', '-f', join(ROOT, migrationPath('step114_contacts_numbers'))]);
  const rows = psql(['-qAt', '-c', "select string_agg(slug, ',' order by position) from public.key_number_pages where page_key = 'contacts'"]).trim();
  assert.equal(rows, 'speakers,company_visits,alumni_firms,events_held,registrations_12m,active_members');
});

test('Flagship work is gone from the website, its static copy and the workspace; the stored picks are kept', () => {
  for (const f of ['src/components/divisions/DivisionWork.tsx', 'src/pages/DivisionDetail.tsx', 'src/lib/static/render.ts', 'vite.static-pages.ts']) {
    assert.doesNotMatch(code(f).replace(/flagship_ids\?: string\[\];/, ''), /Flagship work|flagship=|setFlagship|flagship_ids,|divisionBody\([^)]*flagship/i, f);
  }
  const editor = read('src/components/admin/DivisionPagesEditor.tsx');
  assert.doesNotMatch(code('src/components/admin/DivisionPagesEditor.tsx'), /Flagship work|toggleFlagship/);
  assert.match(editor, /flagship_ids: page\.flagship_ids\.filter\(\(id\) => published\.has\(id\)\)/, 'the picks are sent back, never dropped by hand');
});

test('the built division pages carry no Flagship work', { skip: !DIST && 'DIST not set' }, () => {
  for (const dv of ['equity', 'investment', 'macro', 'portfolio', 'quant']) {
    const f = join(DIST, 'divisions', dv, 'index.html');
    if (!existsSync(f)) continue;
    assert.doesNotMatch(readFileSync(f, 'utf8'), /Flagship work/, dv);
  }
});

// ── Application Setup ───────────────────────────────────────────────

test('Application Setup is one page in four numbered parts, Preview the form inside it', () => {
  const setup = code('src/components/admin/recruiting/ApplicationSetup.tsx');
  assert.doesNotMatch(setup, /Segmented|actions=/, 'no tabs and nothing in the header');
  assert.match(setup, /<ApplicationSettings key="setup" embedded questions=\{canQuestions \? questions : null\} \/>/);
  assert.match(setup, /document\.getElementById\('setup-divisions'\)\?\.scrollIntoView/, 'the old questions tab lands on its part');
  const page = read('src/components/admin/ApplicationSettings.tsx');
  for (const [n, id] of [[1, 'setup-round'], [2, 'setup-divisions'], [3, 'setup-declaration'], [4, 'setup-preview']]) {
    assert.match(page, new RegExp(`<SetupSection\\s+n=\\{${n}\\}\\s+id="${id}"`), id);
  }
  assert.match(page, /<FormPreviewButton \/>/);
  assert.match(page, /window\.open\('\/apply\?preview=1', '_blank', 'noopener'\)/);
  assert.match(page, /questions\.editable\(d\)/, 'each division\'s question under its switch');
  const form = read('src/components/admin/FormSettings.tsx');
  assert.match(form, /export function useDivisionQuestions\(enabled = true\)/);
  assert.match(form, /const canEditQuestions = access\.canManage\('applications-form'\) && !questionsLocked;/, 'the lock stays');
});

// ── The devices ─────────────────────────────────────────────────────

test('Applicant Preview: the page in a device is scaled with a transform and never inside a zoom', () => {
  const stage = code('src/components/shared/DeviceShowcase.tsx');
  assert.match(stage, /style=\{\{ width: spec\.viewport\.width, height: spec\.viewport\.height, transform: `scale\(\$\{scale\}\)` \}\}/);
  assert.doesNotMatch(stage, /zoom/);
  assert.match(stage, /maxWidth: `calc\(\$\{MAX_WIDTH\[device\]\}px \* var\(--ws-scale, 1\)\)`/, 'drawn as large as before');
  assert.match(read('src/index.css'), /html\[data-ws-scale\] \[data-device-showcase\] \{ zoom: calc\(1 \/ var\(--ws-scale\)\); \}/);
  const frame = code('src/pages/ApplicantFrame.tsx');
  assert.doesNotMatch(frame, /style\.setProperty\('zoom'|data-ap-fit/);
  assert.doesNotMatch(read('src/index.css'), /data-ap-fit/);
});

// ── The phone ───────────────────────────────────────────────────────

const shadowExtentBelow = (value) => {
  // The furthest any outer shadow reaches under its box: y + spread + blur.
  return Math.max(0, ...value.split(/,(?![^(]*\))/).map((s) => s.trim()).filter((s) => !/^inset/.test(s)).map((s) => {
    const nums = (s.match(/-?\d*\.?\d+px|\b0\b/g) || []).map((n) => parseFloat(n));
    const [, y = 0, blur = 0, spread = 0] = nums;
    return y + spread + blur;
  }));
};

test('the phone: the dock on the left, the help button on its row, shadows that end before Safari\'s bar', () => {
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.match(shell, /className="ws-dock fixed z-40 flex items-stretch"/);
  // Step 115: centred in the room left of the help button; Step 116: as
  // wide as the screen allows, its edges in index.css (scripts/step116.test.mjs).
  assert.match(shell, /height: '3\.25rem',\s+bottom:/);
  assert.match(shell, /bottom: 'calc\(env\(safe-area-inset-bottom\) \+ 0\.75rem\)',/);
  const css = read('src/index.css');
  const help = css.match(/html\[data-ws-dock\] \.ws-help-fab \{([^}]*)\}/)[1];
  assert.match(help, /bottom: calc\(env\(safe-area-inset-bottom\) \+ 0\.75rem\);/);
  assert.match(help, /width: 3\.25rem;\s*height: 3\.25rem;/);
  const gap = 12; // 0.75rem under the dock and the button
  const dock = css.match(/\.ws-dock \{[^}]*box-shadow:([^;]*);/)[1];
  assert.ok(shadowExtentBelow(dock) <= gap, `the dock's shadow reaches ${shadowExtentBelow(dock)}px`);
  assert.ok(shadowExtentBelow(help.match(/box-shadow:([^;]*);/)[1]) <= gap, 'the help button\'s too');
  const ignite = css.match(/@keyframes help-dot-ignite-dock \{([\s\S]*?)\n\}/)[1];
  for (const frame of ignite.matchAll(/box-shadow:([^;]*);/g)) assert.ok(shadowExtentBelow(frame[1]) <= gap, 'its first glow too');
});

test('the phone\'s Dashboard carries the Society\'s name, sliding with even fades where it does not fit', () => {
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.match(shell, /\{activeSectionKey === 'dashboard' && !activeSub \? \(\s*<MarqueeName text=\{SOCIETY\} fade=\{28\} className="font-serif text-lg leading-tight" \/>/);
  const ident = read('src/components/admin/WorkspaceIdentity.tsx');
  assert.match(ident, /#000 \$\{fade \?\? 10\}px, #000 calc\(100% - \$\{fade \?\? 18\}px\)/, 'the names keep their own edges');
  assert.match(ident, /prefers-reduced-motion: reduce/, 'still under reduced motion');
  assert.match(read('src/lib/report-meta.ts'), /export const SOCIETY = 'Minerva Investment Management Society';/);
});

// ── Clarity ─────────────────────────────────────────────────────────

test('Clarity: the stylesheets travel with the recording, only while Clarity runs', async () => {
  const src = read('src/lib/analytics/clarity.ts');
  const inject = src.slice(src.indexOf('if (!loaded) {'), src.indexOf('// Clarity is on this page already.'));
  assert.match(inject, /if \(consent && allowed\) \{\s*inject\(w, document\);[\s\S]*mirrorStylesheetsForClarity\(document\);/, 'only with consent, on a public page');
  assert.match(src, /style\.className = 'clarity-styles';/);
  assert.doesNotMatch(src, /style\.id\s*=|style\.dataset|setAttribute\('data-/, 'no id and no data-* attribute: Clarity keeps the text');
  assert.match(src, /link\.after\(style\);/, 'in the same place in the cascade');
  const C = await load('src/lib/analytics/clarity.ts', 'clarity');
  const base = 'https://minervaims.org/assets/index-abc.css';
  assert.equal(C.absoluteCssUrls('a{background:url(/assets/x.png)}', base), 'a{background:url(https://minervaims.org/assets/x.png)}');
  assert.equal(C.absoluteCssUrls("@font-face{src:url('font.woff2')}", base), "@font-face{src:url('https://minervaims.org/assets/font.woff2')}");
  assert.equal(C.absoluteCssUrls('a{b:url(data:image/png;base64,AA)}', base), 'a{b:url(data:image/png;base64,AA)}');
  assert.equal(C.absoluteCssUrls('a{b:url(#m)}', base), 'a{b:url(#m)}');
});

// ── The guide and the rules ─────────────────────────────────────────

test('help, manual, How To Use, the matrix and the rules describe Step 114', () => {
  const guide = read('src/lib/workspace-guide.ts');
  assert.match(guide, /\{ id: 'codes', title: 'Codes for members',/);
  assert.match(guide, /\{ id: 'benefits', title: 'Member exclusive benefits',/);
  assert.match(guide, /title: 'One page, in the order of the job'/);
  assert.doesNotMatch(guide, /\{ id: 'flagship'/);
  const manual = read('src/lib/workspace-manual.ts');
  assert.match(manual, /id: 'partner-company'/);
  assert.match(manual, /id: 'partner-association'/);
  assert.doesNotMatch(manual, /Tick up to three published reports for Flagship work/);
  const how = read('src/components/admin/HowToUse.tsx');
  const recent = how.slice(how.indexOf('const RECENT_IMPROVEMENTS = ['), how.indexOf('];', how.indexOf('const RECENT_IMPROVEMENTS = [')));
  for (const s of ['two kinds of partner', 'Application Setup is one page', 'fill each device', 'Flagship work is gone', 'Working with Minerva in numbers', 'help button stands beside it']) {
    assert.ok(recent.indexOf(s) >= 0 && recent.indexOf(s) < recent.indexOf('People, Alumni: every alumnus shows'), `How To Use, first: ${s}`);
  }
  const rules = read('AGENTS.md');
  for (const r of ['partnership_benefits', 'DeviceShowcase', 'html[data-ws-dock] .ws-help-fab', 'mirrorStylesheetsForClarity']) assert.ok(rules.includes(r), r);
  assert.match(read('src/lib/workspace-tours.ts'), /the partner companies whose services support the members/i);
});

test('no em dash in anything Step 114 added or changed', () => {
  for (const f of [
    'src/pages/Partnerships.tsx', 'src/components/admin/PartnershipsManagement.tsx', 'src/lib/partnerships-api.ts',
    'supabase/functions/admin-partnerships/index.ts', 'src/components/admin/profile/MemberBenefits.tsx',
    'src/components/admin/ApplicationSettings.tsx', 'src/components/admin/FormSettings.tsx', 'src/components/admin/recruiting/ApplicationSetup.tsx',
    'src/components/shared/DeviceShowcase.tsx', 'src/pages/ApplicantFrame.tsx', 'src/pages/Contacts.tsx', 'src/lib/analytics/clarity.ts',
    'src/components/admin/MobileWorkspaceShell.tsx', 'src/components/admin/DivisionPagesEditor.tsx', 'src/components/divisions/DivisionWork.tsx',
    migrationPath('step114_partnerships'), migrationPath('step114_contacts_numbers'),
  ]) {
    assert.ok(!read(f).includes(EM_DASH), `${f} has an em dash`);
  }
});
