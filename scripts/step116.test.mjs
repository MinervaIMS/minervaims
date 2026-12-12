// =====================================================================
// STEP 116.
// ---------------------------------------------------------------------
// The navigation reorganised (Option A: renamed and moved pages, pages
// reached from a button, Settings > Emails in three tabs, every old
// address still working), People > Network read by Operations Analysts,
// the picture that opens Personal Information, the phone's dock as wide
// as the screen allows (an applicant's starting with Menu), the Applicant
// Preview no longer zooming under the pointer, no white column beside
// the computer workspace, the Dashboard's report covers kept, the
// Partnerships page's logos and folded descriptions, a testimonial's role
// from the alumnus's last role, Application Setup at a glance, and My
// Profile > Membership's scratch cards, certificate, publications and
// path.
//
//   node --test scripts/step116.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step116.test.mjs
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
const PG = process.env.MIMS_PG;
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
const CACHE = join(ROOT, 'node_modules', '.cache', 'step116-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node',
    alias: { '@': join(ROOT, 'src') }, external: ['lucide-react', 'react'], define: { 'import.meta.env.DEV': 'false' }, logLevel: 'silent',
  });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);
const LAST_ROLE = 'step116_alumni_last_role';
const REVEALS = 'step116_benefit_reveals';

const nav = await load('src/lib/workspace-nav.ts', 'nav');
const matrix = await load('src/lib/access/matrix.ts', 'matrix');
const everything = nav.filterNav({ can: () => true });
const menu = (key) => nav.menuItems(everything.find((s) => s.key === key)).map((s) => s.label);

// ── The navigation ──────────────────────────────────────────────────

test('Option A: the menus, with Technical and Phone Interviews, Invites in Settings and Division Pages in Website', () => {
  assert.deepEqual(menu('reports'), ['Report Archive', 'Templates & Repositories', 'Fund Performances']);
  // Step 125b: Past Rounds, last.
  assert.deepEqual(menu('applications'), ['Candidates Screening', 'Technical Interviews', 'Phone Interviews', 'Offers', 'Application Setup', 'Applicant Preview', 'Past Rounds']);
  assert.deepEqual(menu('events'), ['My Events', 'Registration Forms', 'Attendance', 'Event Archive', 'Association On Display']);
  // Step 120: Members, Alumni, Time Machine, Network (Network Analysis since Step 127).
  assert.deepEqual(menu('people'), ['Members', 'Alumni', 'Time Machine', 'Network Analysis']);
  assert.deepEqual(menu('website'), ['Pages', 'Division Pages', 'Readings', 'Testimonials', 'Partnerships', 'History', 'FAQs']);
  // Step 131: System health, last.
  assert.deepEqual(menu('settings'), ['Users', 'Invites', 'Role Permissions', 'Activity Log', 'Emails', 'Certificates', 'Declarations', 'System health']);
  // The two pages reached from a button stay pages: their address, their permission, their case.
  const reports = everything.find((s) => s.key === 'reports');
  const upload = reports.subItems.find((s) => s.key === 'reports-upload');
  assert.ok(upload.hidden && upload.parent === 'reports-archive');
  assert.ok(nav.isMenuItemActive(reports, reports.subItems.find((s) => s.key === 'reports-archive'), 'reports-upload'), 'the archive stays lit while Upload report is open');
  const events = everything.find((s) => s.key === 'events');
  const create = events.subItems.find((s) => s.key === 'events-create');
  assert.ok(create.hidden && create.parent === 'events-archive');
  const ws = read('src/pages/MinervaWorkspace.tsx');
  for (const k of ['reports-upload', 'events-create', 'settings-emails', 'people-invites', 'reports-divisions']) assert.match(ws, new RegExp(`case '${k}':`), k);
  // Every menu, on a computer and on a phone, is drawn through menuItems.
  assert.match(ws, /menuItems\(/);
  assert.match(read('src/components/admin/MobileWorkspaceShell.tsx'), /menuItems\(/);
});

test('every old address opens the page, or the tab, where it is now', () => {
  const at = (a, b) => {
    const r = nav.resolveWorkspaceTarget(everything, a, b);
    assert.equal(r.status, 'ok', `${a}/${b}`);
    return nav.workspacePath(r.sectionKey, r.subKey) + (r.tab ? `?tab=${r.tab}` : '');
  };
  assert.equal(at('applications', 'interview-calendar'), '/workspace/applications/technical-interviews');
  assert.equal(at('applications', 'phone-calls'), '/workspace/applications/phone-interviews');
  assert.equal(at('people', 'invites'), '/workspace/settings/invites');
  assert.equal(at('reports', 'division-pages'), '/workspace/website/division-pages');
  assert.equal(at('website', 'newsletter'), '/workspace/settings/emails?tab=subscribers');
  assert.equal(at('settings', 'automatic-emails'), '/workspace/settings/emails?tab=automatic');
  assert.equal(at('settings', 'sent-emails'), '/workspace/settings/emails?tab=sent');
  assert.equal(at('website', 'automatic-emails'), '/workspace/settings/emails?tab=automatic');
  assert.equal(at('reports', 'upload'), '/workspace/reports/upload');
  assert.equal(at('events', 'create'), '/workspace/events/create');
  // A caller naming the old section is sent where the page is now.
  assert.equal(nav.workspacePath('people', 'people-invites'), '/workspace/settings/invites');
  assert.equal(nav.workspacePath('reports', 'reports-divisions'), '/workspace/website/division-pages');
  // The link previews keep the old addresses (the build cannot import the navigation).
  const cards = read('src/lib/seo/share-cards.ts');
  assert.match(cards, /WORKSPACE_SHARE_MOVED/);
  for (const p of ['applications/interview-calendar', 'applications/phone-calls', 'website/newsletter', 'people/invites', 'reports/division-pages']) assert.ok(cards.includes(`'/workspace/${p}'`), p);
  // The Activity Log names a moved page where it is now, without rewriting an entry.
  const log = read('src/components/admin/ActivityManagement.tsx');
  assert.match(log, /'recruiting\|interview calendar': \{ section: 'Recruiting', subsection: 'Technical Interviews' \}/);
  assert.match(log, /'website\|newsletter': \{ section: 'Settings', subsection: 'Emails' \}/);
});

test('Settings > Emails: three tabs, each with its own permission, on both sides', () => {
  assert.deepEqual(matrix.COMBINED_RESOURCES['settings-emails'], ['ops-auto-emails', 'settings-sent-emails', 'ops-newsletter']);
  assert.match(read('supabase/functions/_shared/access.ts'), /'settings-emails': \['ops-auto-emails', 'settings-sent-emails', 'ops-newsletter'\]/);
  for (const [k, tab] of [['ops-auto-emails', 'automatic'], ['settings-sent-emails', 'sent'], ['ops-newsletter', 'subscribers']]) {
    assert.equal(nav.MERGED_SUBSECTIONS[k].key, 'settings-emails', k);
    assert.equal(nav.MERGED_SUBSECTIONS[k].tab, tab, k);
  }
  const page = read('src/components/admin/settings/EmailsPage.tsx');
  assert.match(page, /<AutoEmails key="automatic" \/>/);
  assert.match(page, /<AutoEmails key="sent" view="register" \/>/);
  assert.match(page, /<NewsletterManagement key="subscribers" \/>/);
  assert.match(page, /role="tablist"/);
  // A role with one tab sees that tab alone: Head of Operations reads the
  // templates and the subscribers, not more.
  const hoo = matrix.resolveLevel(['head_of_operations'], 'settings-emails');
  assert.equal(hoo, 'view');
  assert.match(read('src/lib/mobile-policy.ts'), /'settings-emails'/);
  assert.match(read('src/components/admin/NewsletterManagement.tsx'), /Newsletter Subscribers/);
});

test('People > Network: Operations Analysts read it, and change nothing', () => {
  assert.equal(matrix.resolveLevel(['operations_analyst'], 'people-network'), 'view');
  assert.match(read('supabase/functions/_shared/access.ts'), /operations_analyst: \{[^}]*'people-network': 'view'/);
  const fn = read('supabase/functions/people-network/index.ts');
  assert.match(fn, /manage/, 'leaving somebody out still needs the page to manage');
});

test('the picture at the top opens Personal Information, on a computer, a phone and for an applicant', () => {
  const ident = read('src/components/admin/WorkspaceIdentity.tsx');
  assert.match(ident, /data-open-profile/);
  assert.match(ident, /aria-label="Open your personal information"/);
  assert.match(read('src/pages/MinervaWorkspace.tsx'), /onOpenProfile=\{\(\) => goTo\('my-role', null\)\}/);
  assert.match(read('src/components/admin/MobileWorkspaceShell.tsx'), /onOpenProfile=\{\(\) => \{ setDrawerOpen\(false\); onNavigate\('my-role', null\); \}\}/);
  assert.match(read('src/pages/ApplicantFrame.tsx'), /onOpenProfile=\{\(\) => go\('my-role'\)\}/);
});

// ── The phone ───────────────────────────────────────────────────────

test('the dock is as wide as the screen allows, framed evenly with the help button', () => {
  const css = read('src/index.css');
  const dock = css.match(/\n\.ws-dock \{([^}]*)\}/)[1];
  assert.match(dock, /left: calc\(1\.25rem \+ env\(safe-area-inset-left\)\);/);
  assert.match(dock, /right: calc\(1\.25rem \+ env\(safe-area-inset-right\)\);/);
  assert.match(css, /html\[data-ws-help\] \.ws-dock \{\s*right: calc\(1\.25rem \+ 3\.25rem \+ 0\.75rem \+ env\(safe-area-inset-right\)\);\s*\}/);
  const help = css.match(/html\[data-ws-dock\] \.ws-help-fab \{([^}]*)\}/)[1];
  assert.match(help, /right: calc\(1\.25rem \+ env\(safe-area-inset-right\)\);/);
  assert.match(help, /width: 3\.25rem;/);
  assert.match(read('src/components/admin/help/HelpSystem.tsx'), /root\.setAttribute\('data-ws-help', ''\);/);
  // The shell sets no width of its own any more.
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.doesNotMatch(shell, /--ws-dock-w/);
  // The arithmetic, from the smallest phone to a tablet.
  const rem = 16;
  for (const vw of [360, 375, 390, 414, 430, 768, 1023]) {
    const left = 1.25 * rem;
    const helpRight = 1.25 * rem;
    const helpLeft = vw - helpRight - 3.25 * rem;
    const dockRight = vw - (1.25 + 3.25 + 0.75) * rem;
    assert.equal(left, helpRight, `${vw}: the same margin either side`);
    assert.equal(helpLeft - dockRight, 0.75 * rem, `${vw}: 0.75rem between the dock and the button`);
    assert.ok(dockRight - left >= 14 * rem, `${vw}: room for four buttons`);
  }
  // An applicant's page opens the applicant's guide on a phone too.
  assert.match(shell, /<PageHelpButton page=\{helpPageKey\(currentPageKey, applicant\)\} \/>/);
});

test('an applicant\'s dock: Menu, Profile, Status, then FAQs or their latest stage', async () => {
  const bar = await load('src/lib/mobile-bar.ts', 'bar');
  const labels = (j) => bar.applicantBar(nav.candidateNav(j)).map((i) => i.label);
  assert.deepEqual(labels({ invited: false, called: false, offered: false }), ['Menu', 'Profile', 'Status', 'FAQs']);
  assert.deepEqual(labels({ invited: true, called: false, offered: false }), ['Menu', 'Profile', 'Status', 'Interview']);
  assert.deepEqual(labels({ invited: true, called: true, offered: false }), ['Menu', 'Profile', 'Status', 'Phone Call']);
  assert.deepEqual(labels({ invited: true, called: true, offered: true }), ['Menu', 'Profile', 'Status', 'Offer']);
  // The menu is never lost: it moves to the top only for a reader with no dock.
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.match(shell, /\{!bar\.length && \(\s*<button/);
  // FAQs stay in the applicant's navigation, open to them.
  assert.ok(nav.candidateNav({ invited: true, called: true, offered: true }).some((s) => s.key === 'applications-faqs'));
  // The FAQs they read are the published ones (the table's policy, and the query).
  assert.match(read('src/hooks/useJoinFaqs.ts'), /\.eq\('is_published' as never, true as never\)/);
});

// ── Glitches ────────────────────────────────────────────────────────

test('the hover rule leaves a transform of its own alone; no gutter beside the computer workspace', () => {
  const css = read('src/index.css');
  const rule = css.match(/\.ws-flat \*:not\(button\)[^{]*:hover \{\s*transform: none !important;\s*\}/);
  assert.ok(rule, 'the workspace hover rule');
  assert.match(rule[0], /:not\(\[style\*='transform'\]\):not\(\[transform\]\)/);
  assert.match(read('src/components/shared/DeviceShowcase.tsx'), /transform: `scale\(\$\{scale\}\)`/, 'the device screen is scaled inline');
  assert.match(css, /html\.ws-active:not\(\[data-ws-mobile\]\) \{ scrollbar-gutter: auto; \}/);
});

test('the Dashboard\'s report covers are kept, retried once, and a fuller set replaces a partial one', () => {
  const hook = read('src/components/admin/dashboard/useReportCovers.ts');
  assert.match(hook, /const STORE_KEY = 'mims-report-covers:v1';/);
  assert.match(hook, /attempt/);
  assert.match(hook, /try \{/);
  const deco = read('src/components/admin/dashboard/DashboardDecorations.tsx');
  assert.match(deco, /if \(covers\.length > \(latched\.current\?\.length \?\? 0\)\) latched\.current = covers;/);
});

// ── The website ─────────────────────────────────────────────────────

test('Partnerships: larger logos on white, descriptions folded under Read more', () => {
  const page = read('src/pages/Partnerships.tsx');
  assert.match(page, /data-partner-logo/);
  assert.match(page, /bg-white/);
  assert.match(page, /<details className="group mt-3" data-partner-more>/);
  assert.match(page, /Read more/);
  assert.match(page, /Read less/);
});

// ── Testimonials ────────────────────────────────────────────────────

test('a testimonial\'s role is filled from the alumnus\'s last role, marked, and never over a typed one', () => {
  const sql = read(migrationPath(LAST_ROLE));
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.alumni_last_role\(p_alumni_ids uuid\[\]\)/);
  assert.match(sql, /ORDER BY public\.semester_ordinal\(e\.semester_key\) DESC,/, 'the last semester, not the highest office');
  assert.match(sql, /AND public\.plans_alumni_calls\(auth\.uid\(\)\);/);
  assert.match(sql, /cardinality\(coalesce\(p_alumni_ids, ARRAY\[\]::uuid\[\]\)\) <= 10/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.alumni_last_role\(uuid\[\]\) FROM PUBLIC, anon;\s*GRANT EXECUTE ON FUNCTION public\.alumni_last_role\(uuid\[\]\) TO authenticated, service_role;/);
  assert.doesNotMatch(sql, /\bDELETE FROM\b|\bTRUNCATE\b|\bDROP TABLE\b|\bUPDATE public\./);
  const api = read('src/lib/alumni-aod-api.ts');
  assert.match(api, /\.rpc\('alumni_last_role', \{ p_alumni_ids: ids\.slice\(0, 10\) \}\)/);
  assert.match(api, /return \/\^former\\b\/i\.test\(r\) \? r : `Former \$\{r\}`;/);
  const page = read('src/components/admin/TestimonialsManagement.tsx');
  assert.match(page, /if \(form\.role_label\.trim\(\) && !filled\.has\('role'\)\) return;/, 'a typed role is kept');
  assert.match(page, /if \(!label \|\| pickedRef\.current !== value\) return;/, 'a late answer for another alumnus is dropped');
  assert.match(page, /<PrefilledTag fieldId="testimonial-role" \/>/);
  assert.match(page, /filled\.release\('role'\); setForm\(\{ \.\.\.form, role_label: e\.target\.value \}\)/);
  assert.ok(read('supabase/functions/_shared/activity-registry.ts').includes("'alumni_last_role',"));
});

test('alumni_last_role on a database: the last role for an editor, nothing for anybody else', { skip: !PG && 'MIMS_PG not set' }, () => {
  for (let i = 0; i < 2; i++) psql(['-q', '-f', join(ROOT, migrationPath(LAST_ROLE))]);
  const out = psql(['-qAt'], `
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('11111111-1111-4111-8111-111111111116', 'vp.t116@example.com'), ('22222222-2222-4222-8222-222222222226', 'an.t116@example.com');
INSERT INTO public.user_roles (user_id, role) VALUES ('11111111-1111-4111-8111-111111111116', 'vice_president'), ('22222222-2222-4222-8222-222222222226', 'analyst');
INSERT INTO public.alumni (id, name, surname, graduation_year) VALUES ('aaaaaaaa-1160-4000-8000-000000000001', 'Tess', 'Lastrole', 2027);
-- Adding an alumnus links them to a person by itself (Step 113).
SELECT person_id AS pid FROM public.person_records WHERE record_type = 'alumni' AND record_id = 'aaaaaaaa-1160-4000-8000-000000000001' \\gset
INSERT INTO public.roster_entries (person_id, semester_key, role_label, division_key) VALUES
  (:'pid', '2026-fall', 'Head of Quantitative Research', 'quant'),
  (:'pid', '2027-spring', 'Quantitative Research Analyst', 'quant'),
  (:'pid', '2027-fall', 'On semester break', 'quant');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111116', true);
SELECT 'editor=' || coalesce((SELECT role_label || '|' || semester_key FROM public.alumni_last_role(ARRAY['aaaaaaaa-1160-4000-8000-000000000001']::uuid[])), 'none');
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222226', true);
SELECT 'analyst=' || (SELECT count(*) FROM public.alumni_last_role(ARRAY['aaaaaaaa-1160-4000-8000-000000000001']::uuid[]));
RESET ROLE;
SELECT 'anon=' || has_function_privilege('anon', 'public.alumni_last_role(uuid[])', 'execute');
ROLLBACK;
`);
  const got = Object.fromEntries(out.trim().split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  assert.equal(got.editor, 'Quantitative Research Analyst|2027-spring', 'the last semester served, a break left out');
  assert.equal(got.analyst, '0');
  assert.equal(got.anon, 'false');
});

// ── Application Setup ───────────────────────────────────────────────

test('Application Setup opens at a glance, and a question opens for editing only with Edit', () => {
  const page = read('src/components/admin/ApplicationSettings.tsx');
  assert.match(page, /data-setup-overview/);
  for (const id of ['setup-round', 'setup-divisions', 'setup-declaration', 'setup-preview']) {
    assert.match(page, new RegExp(`target="${id}" onGo=\\{\\(\\) => goTo\\('${id}'\\)\\}`), id);
    assert.match(page, new RegExp(`id="${id}"`), id);
  }
  assert.match(page, /el\.scrollIntoView\(\{ behavior: still \? 'auto' : 'smooth', block: 'start' \}\);/, 'no smooth scroll under reduced motion');
  assert.match(page, /questions\.editable\(d\) && editingQ === d \?/);
  assert.match(page, /data-question-edit-open/);
  assert.match(page, /questions\.setQuestion\(d, questionBefore\.current\); setEditingQ\(null\);/, 'Cancel puts the question back');
  assert.match(read('src/components/admin/FormSettings.tsx'), /const saveQuestion = async \(division: OrgDivision\): Promise<boolean> => \{/);
  // The four parts keep their numbers and the old questions address its part.
  for (const [n, id] of [[1, 'setup-round'], [2, 'setup-divisions'], [3, 'setup-declaration'], [4, 'setup-preview']]) {
    assert.match(page, new RegExp(`<SetupSection\\s+n=\\{${n}\\}\\s+id="${id}"`), id);
  }
});

// ── My Profile > Membership ─────────────────────────────────────────

test('the reveals migration: closed to the browser, one way in, written only on a change, recorded', () => {
  const sql = read(migrationPath(REVEALS));
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.member_benefit_reveals \(/);
  assert.match(sql, /user_id\s+uuid NOT NULL REFERENCES auth\.users\(id\) ON DELETE CASCADE/);
  assert.match(sql, /ALTER TABLE public\.member_benefit_reveals ENABLE ROW LEVEL SECURITY;/);
  assert.match(sql, /REVOKE ALL ON public\.member_benefit_reveals FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /EXECUTE FUNCTION public\.audit_client_write\('My Profile', 'Membership', 'member_benefit_reveals', 'partner_name'\);/);
  assert.match(sql, /WHERE public\.member_benefit_reveals\.code_hash IS DISTINCT FROM EXCLUDED\.code_hash;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.reveal_member_benefit\(uuid\) FROM PUBLIC, anon, authenticated;\s*GRANT EXECUTE ON FUNCTION public\.reveal_member_benefit\(uuid\) TO authenticated, service_role;/);
  const mem = sql.slice(sql.indexOf('FUNCTION public.member_benefits()'));
  assert.match(mem, /m\.membership_status IN \('active', 'on_exchange', 'one_semester_pause'\)/, 'members on the register, as before');
  assert.match(mem, /'revealed', EXISTS \(/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.member_benefits\(\) FROM PUBLIC, anon, authenticated;\s*GRANT EXECUTE ON FUNCTION public\.member_benefits\(\) TO authenticated, service_role;/);
  assert.doesNotMatch(sql, /\bDELETE FROM\b|\bTRUNCATE\b|\bDROP TABLE\b|\bUPDATE public\./, 'nothing deleted or rewritten');
  // The workspace's write is declared, and worded in the Activity Log.
  assert.match(read('supabase/functions/_shared/activity-registry.ts'), /reveal_member_benefit: 'member_benefit_reveals',/);
  for (const p of ['src/lib/activity-sentences.ts', 'supabase/functions/_shared/activity-sentences.ts']) {
    assert.match(read(p), /'table:member_benefit_reveals:create': \['Revealed the member code of \{n\}', 'Revealed a member code'\]/, p);
  }
  assert.equal(read('src/lib/activity-sentences.ts'), read('supabase/functions/_shared/activity-sentences.ts'));
});

test('the reveals on a database: a member scratches once, a new code is covered again, nobody else writes', { skip: !PG && 'MIMS_PG not set' }, () => {
  const out = psql(['-qAt'], `
BEGIN;
\\i ${join(ROOT, migrationPath(REVEALS))}
\\i ${join(ROOT, migrationPath(REVEALS))}
INSERT INTO auth.users (id, email) VALUES ('11111111-1111-4111-8111-111111111161', 'member.t116@example.com'), ('22222222-2222-4222-8222-222222222262', 'alum.t116@example.com');
INSERT INTO public.members (user_id, first_name, surname, email, division, role, membership_status) VALUES
  ('11111111-1111-4111-8111-111111111161', 'Tessa', 'Member', 'member.t116@example.com', 'equity', 'analyst', 'active'),
  ('22222222-2222-4222-8222-222222222262', 'Albus', 'Alumnus', 'alum.t116@example.com', 'equity', 'analyst', 'alumni');
INSERT INTO public.partnerships (id, name, published, category) VALUES ('aaaaaaaa-1161-4000-8000-000000000001', 'Tracker Co', true, 'company'), ('aaaaaaaa-1161-4000-8000-000000000002', 'Club', true, 'association');
INSERT INTO public.partnership_benefits (partner_id, code, details) VALUES ('aaaaaaaa-1161-4000-8000-000000000001', 'MINERVA20', '20% off.'), ('aaaaaaaa-1161-4000-8000-000000000002', null, 'x');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111161', true);
SELECT 'before=' || (SELECT x->>'revealed' FROM jsonb_array_elements(public.member_benefits()) x WHERE x->>'name' = 'Tracker Co');
SELECT 'reveal=' || public.reveal_member_benefit('aaaaaaaa-1161-4000-8000-000000000001');
SELECT 'again=' || public.reveal_member_benefit('aaaaaaaa-1161-4000-8000-000000000001');
SELECT 'association=' || public.reveal_member_benefit('aaaaaaaa-1161-4000-8000-000000000002');
SELECT 'after=' || (SELECT x->>'revealed' FROM jsonb_array_elements(public.member_benefits()) x WHERE x->>'name' = 'Tracker Co');
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222262', true);
SELECT 'alumnus=' || public.reveal_member_benefit('aaaaaaaa-1161-4000-8000-000000000001');
RESET ROLE;
SELECT 'logged=' || count(*) FROM public.activity_logs WHERE entity_type = 'member_benefit_reveals' AND entity_name = 'Tracker Co';
UPDATE public.partnership_benefits SET code = 'NEWCODE' WHERE partner_id = 'aaaaaaaa-1161-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111161', true);
SELECT 'newcode=' || (SELECT x->>'revealed' FROM jsonb_array_elements(public.member_benefits()) x WHERE x->>'name' = 'Tracker Co');
RESET ROLE;
SELECT 'table=' || has_table_privilege('authenticated', 'public.member_benefit_reveals', 'select') || ',' || has_table_privilege('authenticated', 'public.member_benefit_reveals', 'insert');
SELECT 'anon=' || has_function_privilege('anon', 'public.reveal_member_benefit(uuid)', 'execute');
ROLLBACK;
`);
  const got = Object.fromEntries(out.trim().split('\n').filter((l) => /^[a-z]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  assert.equal(got.before, 'false');
  assert.equal(got.reveal, 'true');
  assert.equal(got.again, 'true');
  assert.equal(got.association, 'false', 'an association has no code to scratch');
  assert.equal(got.after, 'true');
  assert.equal(got.alumnus, 'false', 'an alumnus has no codes');
  assert.equal(got.logged, '1', 'recorded once: scratching again changes nothing');
  assert.equal(got.newcode, 'false', 'a new code is covered again');
  assert.equal(got.table, 'false,false');
  assert.equal(got.anon, 'false');
});

test('Membership: scratch cards, the certificate beside the fee, Your publications, the path, the logo', () => {
  // Step 119: the scratch card became a sealed pack (checked in step119.test.mjs);
  // the button, the reduced motion and the covered code stay as they were.
  const scratch = read('src/components/admin/profile/ScratchCode.tsx');
  assert.match(scratch, /aria-label=\{`Reveal the code for \$\{name\}`\}/, 'one button opens it, by pointer or keyboard');
  assert.match(scratch, /prefers-reduced-motion: reduce/);
  assert.match(scratch, /aria-hidden=\{!revealed\}/, 'a covered code is not read out');
  const ben = read('src/components/admin/profile/MemberBenefits.tsx');
  assert.match(ben, /revealed=\{b\.revealed === true\}/);
  assert.match(ben, /onReveal=\{\(\) => \{ void revealMemberBenefit\(b\.id\); \}\}/);
  assert.match(ben, /key=\{b\.code\}/, 'a new code starts covered');
  assert.match(read('src/lib/partnerships-api.ts'), /\.rpc\('reveal_member_benefit', \{ p_partner_id: partnerId \}\)/);
  const page = read('src/components/admin/profile/MembershipPage.tsx');
  assert.match(page, /data-fee-certificate-row/);
  // Step 120: the two share the row evenly (basis 0, one flex each).
  assert.match(page, /<div className="min-w-0 empty:hidden xl:flex-1 xl:basis-0"><MyFeeSection \/><\/div>/, 'with no fee the certificate takes the row');
  assert.ok(page.indexOf('data-fee-certificate-row') < page.indexOf('<MemberBenefits />'), 'on a phone the certificate comes before the codes');
  // Step 124: the career and the reports are one card, redrawn from scratch.
  assert.match(page, /<CareerJourney\s+history=\{history\}/);
  assert.doesNotMatch(page, /title="Your projects"|title="Your publications"/);
  assert.match(page, /data-welcome-logo/);
  assert.match(page, /absolute inset-y-4 left-\[45%\] right-4 flex items-center justify-end/, 'centred on the right, as tall as the card');
  assert.match(read('src/components/admin/profile/FeeStatusCard.tsx'), /2xl:grid-cols-2/);
});

// ── Help, manual, tours, How To Use, rules ──────────────────────────

test('help, manual, tours, How To Use and the rules describe Step 116', () => {
  const keys = read('src/lib/workspace-guide-keys.ts');
  assert.match(keys, /'settings-emails'/);
  const guide = read('src/lib/workspace-guide.ts');
  assert.match(guide, /key: 'settings-emails', section: 'Settings', label: 'Emails'/);
  assert.match(guide, /key: 'people-invites', section: 'Settings', label: 'Invites'/);
  assert.match(guide, /key: 'reports-divisions', section: 'Website', label: 'Division pages'/);
  assert.match(guide, /label: 'Technical interviews'/);
  assert.match(guide, /label: 'Phone interviews'/);
  for (const id of ['avatar', 'scratch', 'certificate-beside', 'path', 'glance']) assert.match(guide, new RegExp(`\\{ id: '${id}', title: `), id);
  const manual = read('src/lib/workspace-manual.ts');
  assert.match(manual, /'settings-emails': \{/);
  assert.match(manual, /Operations Analysts read the Network too/);
  const tours = read('src/lib/workspace-tours.ts');
  assert.match(tours, /title: 'Technical Interviews'/);
  assert.match(tours, /onPage\('settings', 'people-invites'/);
  assert.match(tours, /onPage\('website', 'reports-divisions'/);
  assert.match(tours, /onPage\('settings', 'ops-newsletter'/);
  const how = read('src/components/admin/HowToUse.tsx');
  const recent = how.slice(how.indexOf('const RECENT_IMPROVEMENTS = ['));
  assert.ok(recent.indexOf('(Step 116)') > 0 && recent.indexOf('(Step 116)') < recent.indexOf('My Profile opens on Membership'), 'Step 116 first');
  const rules = read('AGENTS.md');
  for (const r of ['menuItems', 'settings-emails', "[style*='transform']", 'mims-report-covers:v1', 'alumni_last_role', 'reveal_member_benefit', 'html[data-ws-help]']) assert.ok(rules.includes(r), r);
  // The role access matrix lists the moved pages where they are.
  const sections = read('src/lib/workspace-sections.ts');
  assert.match(sections, /Technical interviews/);
  assert.match(sections, /Newsletter subscribers tab/);
});

test('no em dash in anything Step 116 added or changed', () => {
  // Whole files, where the file has none of its own from before. The
  // matrix (both sides), index.css, the report covers, the help button and
  // the guide keys keep older dashes in their comments; this step added
  // none to them (checked on the diff before delivery).
  for (const f of [
    'src/lib/workspace-nav.ts', 'src/components/admin/settings/EmailsPage.tsx',
    'src/pages/MinervaWorkspace.tsx', 'src/components/admin/MobileWorkspaceShell.tsx', 'src/components/admin/WorkspaceIdentity.tsx', 'src/pages/ApplicantFrame.tsx',
    'src/components/admin/FileManagement.tsx', 'src/components/admin/ReportUpload.tsx', 'src/components/admin/EventCreate.tsx', 'src/lib/mobile-policy.ts',
    'src/lib/workspace-sections.ts', 'src/lib/seo/share-cards.ts', 'src/components/admin/ActivityManagement.tsx', 'src/pages/Partnerships.tsx',
    'src/components/admin/dashboard/DashboardDecorations.tsx',
    'src/components/admin/TestimonialsManagement.tsx', 'src/lib/alumni-aod-api.ts', 'src/components/admin/ApplicationSettings.tsx', 'src/components/admin/FormSettings.tsx',
    'src/components/admin/profile/MembershipPage.tsx', 'src/components/admin/profile/MemberBenefits.tsx', 'src/components/admin/profile/ScratchCode.tsx',
    'src/components/admin/profile/FeeStatusCard.tsx', 'src/lib/partnerships-api.ts', 'src/lib/mobile-bar.ts',
    'src/hooks/useJoinFaqs.ts', 'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/lib/workspace-tours.ts',
    'src/components/admin/HowToUse.tsx', 'src/lib/activity-sentences.ts', 'supabase/functions/_shared/activity-registry.ts', 'AGENTS.md',
    migrationPath(LAST_ROLE), migrationPath(REVEALS), 'scripts/step116.test.mjs',
  ]) {
    assert.ok(!read(f).includes(EM_DASH), `${f} has an em dash`);
  }
});
