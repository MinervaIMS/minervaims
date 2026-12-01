// =====================================================================
// STEP 115.
// ---------------------------------------------------------------------
// Reports written with another society and their authors from outside
// Minerva (never matched to one of our people), Upload Report in four
// numbered parts with the PDF first, every email a member has received
// in People > Members (all their addresses, no row limit), My Profile
// opening on a Membership page that welcomes the member back, and the
// phone's dock round-ended and centred left of the help button with the
// Dashboard's empty space gone.
//
//   node --test scripts/step115.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step115.test.mjs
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
const CACHE = join(ROOT, 'node_modules', '.cache', 'step115-test');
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
const REPORTS = 'step115_report_collaboration';
const EMAILS = 'step115_member_email_register';

// ── Joint reports and outside authors ───────────────────────────────

test('the reports migration: a society by name, and outside authors kept out of every match to a person', () => {
  const sql = read(migrationPath(REPORTS));
  assert.match(sql, /ALTER TABLE public\.archive_files ADD COLUMN IF NOT EXISTS collaboration text;/);
  assert.match(sql, /CHECK \(collaboration IS NULL OR char_length\(btrim\(collaboration\)\) BETWEEN 1 AND 120\)/);
  // The two functions that count a report for a person skip an outside author.
  const fn = (name) => {
    const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
    assert.ok(at >= 0, name);
    return sql.slice(at, sql.indexOf('CREATE OR REPLACE FUNCTION', at + 10) > 0 ? sql.indexOf('CREATE OR REPLACE FUNCTION', at + 10) : undefined);
  };
  assert.match(fn('report_authorships'), /AND coalesce\(t\.e->>'external', ''\) <> 'true'/);
  assert.match(fn('my_report_projects'), /AND COALESCE\(t\.e->>'external', ''\) <> 'true'/);
  // The two that list authors keep them, unlinked from people, with their society.
  for (const name of ['resolve_report_authors', 'public_reports']) {
    const body = fn(name);
    assert.match(body, /COALESCE\(t\.e->>'external', ''\) = 'true' AS external/, name);
    assert.match(body, /CASE WHEN external THEN jsonb_build_object\('external', true, 'affiliation', affiliation\) ELSE '\{\}'::jsonb END/, name);
  }
  const pub = fn('public_reports');
  assert.match(pub, /CASE WHEN a\.external\s*-- Step 115[^\n]*\n\s*THEN '\/archive\?author=' \|\| public\.url_query_value\(a\.name\)/, 'an outside author leads to their reports here');
  assert.match(pub, /'collaboration', NULLIF\(btrim\(COALESCE\(f\.collaboration, ''\)\), ''\),/);
  assert.match(pub, /WITH people AS MATERIALIZED \(\s*SELECT kind, id::text AS id, tokens FROM public\.public_people_index\(\)/, 'still one pass over the people');
  assert.doesNotMatch(pub, /resolve_report_authors\(/);
  // The rights stay as they were.
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.report_authorships\(\) FROM PUBLIC, anon, authenticated;\s*GRANT EXECUTE ON FUNCTION public\.report_authorships\(\) TO service_role;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.my_report_projects\(\) FROM PUBLIC, anon;\s*GRANT EXECUTE ON FUNCTION public\.my_report_projects\(\) TO authenticated, service_role;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.public_reports\(text\) FROM PUBLIC, anon, authenticated;\s*GRANT EXECUTE ON FUNCTION public\.public_reports\(text\) TO anon, authenticated, service_role;/, 'still open to every visitor');
  // The rule of the three that resolve a person is the same one.
  const rule = (text, v) => {
    const from = text.indexOf('COALESCE(\n', text.indexOf(`'/people/members?person=' || p.id FROM people p WHERE p.kind = 'member' AND p.id = ${v}.e->>'member_id'`) - 200);
    return text.slice(text.indexOf(`(SELECT '/people/members?person='`, from), text.indexOf(`'/people/alumni?person=' || min(p.id) END`, from)).replace(new RegExp(`\\b${v}\\.`, 'g'), 'X.').replace(/\s+/g, ' ');
  };
  assert.equal(rule(fn('my_report_projects'), 'c'), rule(fn('resolve_report_authors'), 'a'));
  assert.equal(rule(fn('public_reports'), 'a'), rule(fn('resolve_report_authors'), 'a'));
  assert.ok(rule(fn('public_reports'), 'a').length > 300);
  const top = sql.replace(/\$\$[\s\S]*?\$\$/g, '').replace(/\$function\$[\s\S]*?\$function\$/g, '');
  assert.doesNotMatch(top, /\b(DELETE FROM|DROP TABLE|DROP FUNCTION|TRUNCATE|UPDATE public\.)/i, 'adds and replaces, never deletes');
});

test('report-meta keeps an outside author and a joint report, the same in both copies', async () => {
  assert.equal(read('src/lib/report-meta.ts'), read('supabase/functions/_shared/report-meta.ts'), 'one file, mirrored');
  const M = await load('src/lib/report-meta.ts', 'report-meta');
  const authors = M.normaliseAuthors([
    { name: ' Giulia  Verdi ', role: 'Analyst', external: true, affiliation: ' Other   Club ', member_id: '00000000-0000-0000-0000-000000000001' },
    { name: 'Anna Rossi', role: 'Lead', member_id: '00000000-0000-0000-0000-000000000002', external: false },
    { name: 'Luca Bianchi', alumni_id: '00000000-0000-0000-0000-000000000003', affiliation: 'ignored' },
  ]);
  assert.deepEqual(authors, [
    { name: 'Giulia Verdi', role: 'Analyst', external: true, affiliation: 'Other Club' },
    { name: 'Anna Rossi', role: 'Lead', member_id: '00000000-0000-0000-0000-000000000002' },
    { name: 'Luca Bianchi', alumni_id: '00000000-0000-0000-0000-000000000003' },
  ], 'an outside author is never linked to a Members or Alumni entry');
  assert.equal(M.normaliseCollaboration('  Bocconi   Club '), 'Bocconi Club');
  assert.equal(M.normaliseCollaboration('   '), null);
  assert.equal(M.normaliseCollaboration('x'.repeat(200)).length, M.COLLABORATION_MAX);
  const r = { title: 'A joint outlook', date: '2026-11-10', division: 'macro', slug: 'a-joint-outlook-2026' };
  assert.equal(M.reportCitation({ ...r, collaboration: 'Other Club' }, 'https://minervaims.org'),
    'Minerva Investment Management Society and Other Club (2026). A joint outlook. Macro Research. https://minervaims.org/archive/a-joint-outlook-2026');
  assert.equal(M.reportCitation(r, 'https://minervaims.org'),
    'Minerva Investment Management Society (2026). A joint outlook. Macro Research. https://minervaims.org/archive/a-joint-outlook-2026', 'a report of the Society alone is cited as before');
  // The PDF's own details are unchanged for every report: names only.
  assert.equal(M.reportPdfMetadata({ ...r, authors }).author, 'Giulia Verdi, Anna Rossi, Luca Bianchi');
});

test('the report page, its static copy, llms-full.txt and the structured data say the same', async () => {
  const P = await load('src/lib/reports-public.ts', 'reports-public');
  assert.equal(P.authorDetail({ role: 'Analyst', external: true, affiliation: 'Other Club' }), 'Analyst, Other Club');
  assert.equal(P.authorDetail({ role: 'Analyst', external: false, affiliation: 'Other Club' }), 'Analyst', 'a society only for an outside author');
  assert.equal(P.authorDetail({ role: null }), '');
  assert.equal(P.reportCollaborationLine({ collaboration: ' Other  Club ' }), 'In collaboration with Other Club');
  assert.equal(P.reportCollaborationLine({ collaboration: null }), '');
  const page = read('src/pages/ReportPage.tsx');
  const render = read('src/lib/static/render.ts');
  for (const [name, src] of [['page', page], ['static', render]]) {
    assert.match(src, /reportCollaborationLine\(r\)/, name);
    assert.match(src, /authorDetail\(a\)/, name);
  }
  assert.match(render, /\.\.\.\(r\.collaboration \? \[`- In collaboration with: \$\{r\.collaboration\}`\] : \[\]\),/, 'llms-full.txt');
  const sd = read('src/lib/seo/structured-data.ts');
  assert.match(sd, /a\.external\s*\?\s*\(a\.affiliation \? \{ '@type': 'Organization', name: a\.affiliation \} : null\)/);
  assert.match(sd, /\.\.\.\(r\.collaboration \? \{ contributor: \{ '@type': 'Organization', name: r\.collaboration \} \} : \{\}\),/);
});

test('admin-files accepts and stores them; the two editors offer them', () => {
  const fn = read('supabase/functions/admin-files/index.ts');
  assert.match(fn, /external: z\.boolean\(\)\.nullable\(\)\.optional\(\),\s*affiliation: z\.string\(\)\.trim\(\)\.max\(AUTHOR_AFFILIATION_MAX\)\.nullable\(\)\.optional\(\),/);
  assert.match(fn, /collaboration: z\.string\(\)\.trim\(\)\.max\(COLLABORATION_MAX\)\.nullable\(\)\.optional\(\),/);
  assert.match(fn, /collaboration: normaliseCollaboration\(validatedFile\.collaboration\),\s*created_by: user\.id,/, 'on create');
  assert.match(fn, /\.\.\.\(validatedFile\.collaboration !== undefined\s*\? \{ collaboration: normaliseCollaboration\(validatedFile\.collaboration\) \} : \{\}\),/, 'on update, kept when not sent');
  const editor = read('src/components/admin/archive/AuthorsEditor.tsx');
  assert.match(editor, /\[\['minerva', 'From Minerva'\], \['outside', 'From another society'\]\]/);
  assert.match(editor, /add\(\{ name, role: role\.trim\(\) \|\| null, external: true, \.\.\.\(aff \? \{ affiliation: aff \} : \{\}\) \}\);/, 'never with a member or alumni entry');
  assert.match(editor, /const aff = \(society\.trim\(\) \|\| societyDefault\)/, 'the society starts as the joint report\'s');
  const field = read('src/components/admin/archive/CollaborationField.tsx');
  assert.match(field, /Written with another society/);
  assert.match(field, /p\.category === 'association'/, 'the student associations are offered, nothing is linked');
  assert.match(field, /onCheckedChange=\{\(next\) => \{ setOn\(next\); if \(!next\) onChange\(null\); \}\}/, 'off clears it');
  for (const f of ['src/components/admin/ReportUpload.tsx', 'src/components/admin/FileManagement.tsx']) {
    const src = read(f);
    assert.match(src, /<CollaborationField value=\{[a-zA-Z]+\.collaboration\}/, f);
    assert.match(src, /<AuthorsEditor value=\{[a-zA-Z]+\.authors\}[^\n]*collaboration=\{[a-zA-Z]+\.collaboration\} \/>/, f);
    assert.match(src, /collaboration: [a-zA-Z]+\.collaboration\?\.trim\(\) \|\| null,/, f);
  }
});

test('Upload Report: four numbered parts, the PDF first, and a button that says what is missing', () => {
  const src = read('src/components/admin/ReportUpload.tsx');
  const parts = [...src.matchAll(/<UploadPart n=\{(\d)\} id="([a-z-]+)" title=(?:"([^"]+)"|\{[^}]+\})/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(parts, [['1', 'upload-pdf'], ['2', 'upload-about'], ['3', 'upload-authors'], ['4', 'upload-publish']]);
  assert.match(src, /<div className="min-w-0 lg:order-2">/, 'the PDF beside the form on a computer');
  assert.match(src, /data-pdf-drop/);
  assert.match(src, /onDrop=\{\(e\) => \{ e\.preventDefault\(\); setDragging\(false\); const f = e\.dataTransfer\.files\?\.\[0\]; if \(f\) handleUpload\(f\); \}\}/, 'a PDF can be dropped');
  assert.match(src, /Choose a file/);
  assert.match(src, /const missing = !fileUrl \? 'Attach the PDF first'/);
  assert.match(src, /disabled=\{submitting \|\| uploading \|\| !!missing\}/);
  // The checks that were there stay.
  assert.match(src, /if \(file\.type !== 'application\/pdf'\)/);
  assert.match(src, /if \(file\.size > 10 \* 1024 \* 1024\)/);
  assert.match(src, /describeLength\(form\.description\)/);
});

// ── The emails a member has received ────────────────────────────────

test('the email register: every address, one call, closed to the browser, nothing deleted', () => {
  const sql = read(migrationPath(EMAILS));
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_email_send_log_recipient_lower\s*ON public\.email_send_log \(lower\(btrim\(recipient_email\)\), created_at DESC\);/);
  for (const t of ['members', 'event_registrations', 'event_waitlist', 'event_interest', 'commitment_requests', 'semester_members', 'applications', 'profiles']) {
    assert.match(sql, new RegExp(`JOIN public\\.${t}\\b|FROM public\\.${t}\\b`), `addresses from ${t}`);
  }
  assert.match(sql, /JOIN auth\.users u ON u\.id = m\.user_id/, 'and the account');
  assert.match(sql, /GROUP BY email HAVING count\(DISTINCT member_id\) = 1/, 'an address two members share counts for neither');
  assert.match(sql, /JOIN public\.email_send_log l ON lower\(btrim\(l\.recipient_email\)\) = a\.email/, 'in lower case');
  assert.match(sql, /AND l\.status <> 'duplicate'/);
  for (const f of ['member_email_addresses\\(uuid\\[\\]\\)', 'member_email_register\\(uuid\\[\\], timestamptz\\)']) {
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${f} FROM PUBLIC, anon, authenticated;\\s*GRANT EXECUTE ON FUNCTION public\\.${f} TO service_role;`), f);
  }
  const body = sql.replace(/--.*$/gm, '');
  assert.doesNotMatch(body, /\b(DELETE FROM|DROP TABLE|TRUNCATE|UPDATE public\.|INSERT INTO)\b/i, 'it only reads');
});

test('admin-auto-emails answers by member; People > Members asks by member; the list narrows by kind', async () => {
  const fn = read('supabase/functions/admin-auto-emails/index.ts');
  const action = fn.slice(fn.indexOf("if (action === 'member-emails') {"), fn.indexOf("if (action === 'save-template') {"));
  assert.match(action, /supabase\.rpc\('member_email_register', \{ p_member_ids: memberIds, p_since: since \}\)/);
  assert.match(action, /return json\(\{ members: out \}\);/);
  assert.match(action, /\.in\('recipient_email', chunk\)/, 'the old lookup stays for a page loaded before this version');
  const page = read('src/components/admin/MembersManagement.tsx');
  assert.match(page, /memberEmailRegister\(session, members\.map\(\(m\) => m\.id\), /);
  assert.match(page, /const emailsFor = \(m: MemberRow\) => emailsOf\?\.\[m\.id\]/);
  assert.match(read('src/lib/ops-api.ts'), /action: 'member-emails', member_ids: memberIds, since/);
  const dialog = read('src/components/admin/people/MemberEmailsDialog.tsx');
  assert.match(dialog, /Show earlier emails too/);
  assert.match(dialog, /memberEmailRegister\(session, \[target\.memberId\], EARLIEST\)/);
  assert.match(dialog, /const elsewhere = m\.to && register && m\.to !== register \? m\.to : null;/);
  const K = await load('src/lib/email-kinds.ts', 'email-kinds');
  const cases = {
    event_registration_confirmation: 'events', ws_event_reminder_24h_attending: 'events', company_visit_invited: 'events', ws_event_thank_you: 'events',
    ws_association_on_display: 'events', fee_reminder: 'fees', ws_fee_collection: 'fees', ws_fee_payment_received: 'fees',
    commitment_request: 'membership', declaration_signed: 'membership', ws_complete_profile: 'membership', ws_membership_reminder: 'membership', membership_confirmed: 'membership', internal_form_receipt: 'membership',
    application_received: 'recruiting', interview_invitation: 'recruiting', offer_to_join: 'recruiting', rejection_post_interview: 'recruiting', staff_interview_booked: 'recruiting', call_booking_reminder: 'recruiting',
    something_new: 'other',
  };
  for (const [t, k] of Object.entries(cases)) assert.equal(K.emailKind(t), k, t);
  // Every template the code sends has a kind other than Other.
  const keys = [...read('supabase/functions/_shared/transactional-emails.ts').matchAll(/^\s*t\('([a-z_0-9]+)',/gm)].map((m) => m[1]);
  assert.ok(keys.length > 30);
  for (const k of keys) assert.notEqual(K.emailKind(k), 'other', k);
});

// ── My Profile ──────────────────────────────────────────────────────

test('My Profile: Membership first; the bare address still opens Personal Information; the dock opens Membership', async () => {
  const nav = await load('src/lib/workspace-nav.ts', 'nav');
  const mine = nav.NAV.find((s) => s.key === 'my-role');
  assert.deepEqual(mine.subItems.map((s) => s.key), ['my-membership', 'my-role', 'my-commitment']);
  assert.equal(mine.landing, 'my-role');
  const full = nav.filterNav({ can: () => true });
  assert.deepEqual(nav.resolveWorkspaceTarget(full, 'my-profile', null), { status: 'ok', sectionKey: 'my-role', subKey: 'my-role' });
  assert.deepEqual(nav.resolveWorkspaceTarget(full, 'my-profile', 'membership'), { status: 'ok', sectionKey: 'my-role', subKey: 'my-membership' });
  // A section without a landing page opens its first, as before.
  const events = full.find((s) => s.key === 'events');
  assert.deepEqual(nav.resolveWorkspaceTarget(full, events.slug, null), { status: 'ok', sectionKey: 'events', subKey: events.subItems[0].key });
  // The applicant keeps one page.
  assert.deepEqual(nav.resolveWorkspaceTarget(nav.CANDIDATE_NAV, 'my-profile', null), { status: 'ok', sectionKey: 'my-role', subKey: null });
  const bar = await load('src/lib/mobile-bar.ts', 'bar');
  const profile = bar.memberBar(full).find((i) => i.id === 'my-role');
  assert.equal(profile.opens, 'my-membership', 'the dock opens the first page, as the menu does');
  assert.equal(profile.subKey, null, 'and stays marked on all three');
  assert.ok(bar.isBarItemActive(profile, 'my-role', 'my-commitment'));
  const applicant = bar.applicantBar(nav.candidateNav({ invited: false, called: false, offered: false })).find((i) => i.id === 'my-role');
  assert.equal(applicant.opens, undefined, 'an applicant\'s Profile is one page');
  assert.match(read('src/components/admin/MobileWorkspaceShell.tsx'), /onClick=\{\(\) => onNavigate\(item\.sectionKey, item\.opens \?\? item\.subKey\)\}/);
  // Every page still has its rendering case (AGENTS.md).
  const ws = read('src/pages/MinervaWorkspace.tsx');
  for (const k of ['my-role', 'my-membership', 'my-commitment']) assert.ok(ws.includes(`'${k}'`), k);
});

test('Membership welcomes the member back, says the fee in one line and shows the benefits by logo', async () => {
  const W = await load('src/lib/membership-welcome.ts', 'welcome');
  assert.equal(W.semesterOrdinalWord(4), 'fourth');
  assert.equal(W.semesterOrdinalWord(11), '11th');
  assert.equal(W.semesterOrdinalWord(22), '22nd');
  const s = (label, current, role = 'Analyst', division = 'equity') => ({ label, current, roles: [{ role, division }] });
  assert.equal(W.journeyLine([s('Fall 2026', true, 'Senior Analyst'), s('Spring 2026', false), s('Fall 2025', false), s('Spring 2025', false)]),
    'Your fourth semester with Minerva, as Senior Analyst in Equity Research.');
  assert.equal(W.journeyLine([s('Spring 2026', false), s('Fall 2025', false)]), '2 semesters with Minerva, from Fall 2025 to Spring 2026.');
  assert.equal(W.journeyLine([]), 'Good to have you with us. Your path through the Society starts here.');
  const page = read('src/components/admin/profile/MembershipPage.tsx');
  assert.match(page, /data-membership-welcome/);
  assert.match(page, /\{firstName \? `Welcome back, \$\{firstName\}` : 'Welcome back'\}/);
  assert.match(page, /<WelcomeCard firstName=\{firstName\}[^>]*\/>\s*\{\/\*[^*]*\*\/\}\s*<MyFeeSection \/>/, 'the welcome, then the fee');
  assert.match(read('src/components/admin/MyProfile.tsx'), /firstName=\{member\?\.first_name\?\.trim\(\) \|\| null\}/);
  const fee = read('src/components/admin/profile/FeeStatusCard.tsx');
  assert.match(fee, /if \(s === 'paid'\) return `All set for \$\{f\.semester\}`;/);
  assert.match(fee, /<Detail label="IBAN" value=\{ibanGroups\(current\.payment\.iban\)\} copy mono \/>/);
  assert.match(fee, /<Detail label="Reference" value=\{current\.payment\.reference\} copy \/>/);
  assert.match(fee, /label === 'IBAN' \? value\.replace\(\/\\s\+\/g, ''\) : value/, 'the IBAN is copied without its spaces');
  assert.match(fee, /id="fee"/, 'the fee emails still land here');
  assert.match(fee, /LEAVE_AND_EXCHANGE_NOTE/);
  assert.doesNotMatch(fee, /onClick=\{[^}]*(markPaid|record|update)/i, 'it only reads');
  const ben = read('src/components/admin/profile/MemberBenefits.tsx');
  assert.match(ben, /<img src=\{b\.logo_url\} alt=\{b\.name\}/, 'the logo carries the name');
  assert.match(ben, /<h3 className="sr-only">\{b\.name\}<\/h3>/);
  assert.match(ben, /line-clamp-2/, 'the description folds');
  assert.match(ben, /aria-expanded=\{open\}/);
  assert.match(ben, /<ProfileCard title="Member exclusive benefits" headingId="ms-benefits">/);
  assert.match(ben, /listMemberBenefits\(\)/, 'still read through member_benefits() alone');
});

// ── The phone ───────────────────────────────────────────────────────

test('the phone: a round-ended dock centred left of the help button, 1.25rem from the edges; no empty space on the Dashboard', () => {
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.match(shell, /\['--ws-dock-w' as string\]: 'min\(17rem, calc\(100% - 7rem - env\(safe-area-inset-left\) - env\(safe-area-inset-right\)\)\)',/);
  assert.match(shell, /left: 'calc\(env\(safe-area-inset-left\) \+ \(100% - 4\.5rem - env\(safe-area-inset-left\) - env\(safe-area-inset-right\) - var\(--ws-dock-w\)\) \/ 2\)',/);
  const css = read('src/index.css');
  assert.match(css, /\.ws-dock \{[^}]*border-radius: 9999px;/);
  const help = css.match(/html\[data-ws-dock\] \.ws-help-fab \{([^}]*)\}/)[1];
  assert.match(help, /right: calc\(1\.25rem \+ env\(safe-area-inset-right\)\);/);
  assert.match(help, /width: 3\.25rem;/);
  // The arithmetic, at the widths the workspace is checked at.
  const rem = 16;
  for (const vw of [360, 375, 390, 414, 430]) {
    const w = Math.min(17 * rem, vw - 7 * rem);
    const left = (vw - 4.5 * rem - w) / 2;
    const helpLeft = vw - 1.25 * rem - 3.25 * rem;
    const gap = helpLeft - (left + w);
    assert.ok(left >= 1.25 * rem - 0.01, `${vw}: ${left}px from the edge`);
    assert.ok(Math.abs(gap - left) < 0.01, `${vw}: centred (${left} before, ${gap} after)`);
  }
  const dash = read('src/components/admin/WorkspaceDashboard.tsx');
  assert.match(dash, /<div className=\{`flex flex-col gap-3 font-body lg:h-full lg:min-h-0\$\{painted \? '' : ' dash-paused'\}`\}>/);
  assert.doesNotMatch(dash, /pb-16 lg:pb-0/, 'the space left from an earlier help button is gone');
});

// ── Help, manual, How To Use, rules ─────────────────────────────────

test('help, manual, tours, How To Use and the rules describe Step 115', () => {
  const guide = read('src/lib/workspace-guide.ts');
  for (const id of ['welcome', 'collaboration', 'outside-authors']) assert.match(guide, new RegExp(`\\{ id: '${id}', title: `), id);
  assert.match(guide, /In this order\. MEMBERSHIP, the page that welcomes you back/);
  assert.match(guide, /Show earlier emails too reaches back before this semester/);
  assert.match(guide, /centred in the room left of the round help button/);
  const manual = read('src/lib/workspace-manual.ts');
  assert.match(manual, /My Profile is three pages, in this order: Membership, Personal Information and Commitment/);
  assert.match(manual, /In part 1, The PDF, press Choose a file or drop the PDF on the box/);
  assert.match(manual, /Written with another society/);
  const tours = read('src/lib/workspace-tours.ts');
  assert.ok(tours.indexOf("id: 'membership'") < tours.indexOf("id: 'profile'"), 'the tour follows the new order');
  const how = read('src/components/admin/HowToUse.tsx');
  const recent = how.slice(how.indexOf('const RECENT_IMPROVEMENTS = ['));
  for (const s of ['My Profile opens on Membership', 'four numbered parts, the PDF first', 'Written with another society', 'event and fee emails included', 'has round ends']) {
    assert.ok(recent.indexOf(s) >= 0 && recent.indexOf(s) < recent.indexOf('Website, Partnerships has two kinds of partner'), `How To Use, first: ${s}`);
  }
  const rules = read('AGENTS.md');
  for (const r of ['normaliseCollaboration', 'member_email_register', '`landing` in `src/lib/workspace-nav.ts`', 'centred in the room left of it']) assert.ok(rules.includes(r), r);
});

test('no em dash in anything Step 115 added or changed', () => {
  for (const f of [
    'src/components/admin/ReportUpload.tsx', 'src/components/admin/archive/AuthorsEditor.tsx', 'src/components/admin/archive/CollaborationField.tsx',
    'src/components/admin/FileManagement.tsx', 'src/lib/report-meta.ts', 'src/lib/reports-public.ts', 'src/pages/ReportPage.tsx',
    'src/lib/static/render.ts', 'src/lib/seo/structured-data.ts', 'supabase/functions/admin-files/index.ts',
    'supabase/functions/admin-auto-emails/index.ts', 'src/lib/ops-api.ts', 'src/lib/email-kinds.ts', 'src/components/admin/people/MemberEmailsDialog.tsx',
    'src/components/admin/MembersManagement.tsx', 'src/lib/workspace-nav.ts', 'src/lib/mobile-bar.ts', 'src/components/admin/MobileWorkspaceShell.tsx',
    'src/components/admin/profile/MembershipPage.tsx', 'src/components/admin/profile/FeeStatusCard.tsx', 'src/components/admin/profile/MemberBenefits.tsx',
    'src/lib/membership-welcome.ts', 'src/components/admin/MyProfile.tsx', 'src/components/admin/WorkspaceDashboard.tsx',
    'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/lib/workspace-tours.ts', 'src/components/admin/HowToUse.tsx',
    migrationPath(REPORTS), migrationPath(EMAILS),
  ]) {
    assert.ok(!read(f).includes(EM_DASH), `${f} has an em dash`);
  }
});

// ── On the database ─────────────────────────────────────────────────

test('on the database: both migrations twice; an outside author is never our person; every address is read', { skip: !PG && 'MIMS_PG not set' }, () => {
  for (let i = 0; i < 2; i++) {
    psql(['-q', '-f', join(ROOT, migrationPath(REPORTS))]);
    psql(['-q', '-f', join(ROOT, migrationPath(EMAILS))]);
  }
  const out = psql(['-At'], `
BEGIN;
INSERT INTO public.people (id, first_name, surname) VALUES ('00000000-0000-0000-0000-00000000b115', 'Zebedee', 'Quintavalle');
INSERT INTO public.archive_files (id, title, file_url, date, division, status, slug, authors, collaboration) VALUES
  ('00000000-0000-0000-0000-00000000f115', 'Step 115 joint test', 'https://example.org/x.pdf', '2026-11-10', 'macro', 'published', 'step-115-joint-test',
   '[{"name":"Zebedee Quintavalle","role":"Analyst","external":true,"affiliation":"Other Club"}]'::jsonb, 'Other Club'),
  ('00000000-0000-0000-0000-00000000f116', 'Step 115 own test', 'https://example.org/y.pdf', '2026-11-11', 'macro', 'published', 'step-115-own-test',
   '[{"name":"Zebedee Quintavalle","role":"Analyst"}]'::jsonb, NULL);
SELECT 'outside=' || count(*) FROM public.report_authorships() x WHERE x.report_id = '00000000-0000-0000-0000-00000000f115';
SELECT 'own=' || count(*) FROM public.report_authorships() x WHERE x.report_id = '00000000-0000-0000-0000-00000000f116';
SELECT 'public=' || (r->'authors'->0)::text || '|' || (r->>'collaboration') FROM jsonb_array_elements(public.public_reports()) r WHERE r->>'id' = '00000000-0000-0000-0000-00000000f115';
SELECT 'plain=' || coalesce(r->>'collaboration', 'null') || '|' || ((r->'authors'->0) ? 'external')::text FROM jsonb_array_elements(public.public_reports()) r WHERE r->>'id' = '00000000-0000-0000-0000-00000000f116';
INSERT INTO public.members (id, first_name, surname, email) VALUES
  ('00000000-0000-0000-0000-0000000000e1', 'Ada', 'Test', 'Ada.Test@Example.org'),
  ('00000000-0000-0000-0000-0000000000e2', 'Bob', 'Test', 'shared115@example.org'),
  ('00000000-0000-0000-0000-0000000000e3', 'Cy', 'Test', 'cy115@example.org');
INSERT INTO public.email_send_log (message_id, template_name, recipient_email, status, created_at)
  SELECT 'f' || g, 'ws_event_reminder_24h_attending', 'ada.test@example.org', CASE WHEN g % 2 = 0 THEN 'sent' ELSE 'pending' END, now() - interval '20 days' + (g || ' seconds')::interval
    FROM generate_series(1, 1600) g;
INSERT INTO public.email_send_log (message_id, template_name, recipient_email, status, created_at) VALUES
  ('fee115', 'ws_fee_collection', 'ADA.TEST@EXAMPLE.ORG', 'pending', now() - interval '1 day'),
  ('fee115', 'ws_fee_collection', 'ADA.TEST@EXAMPLE.ORG', 'sent', now() - interval '1 day' + interval '2 seconds'),
  ('dup115', 'ws_fee_collection', 'ada.test@example.org', 'duplicate', now() - interval '1 day'),
  ('old115', 'ws_fee_collection', 'ada.test@example.org', 'sent', now() - interval '400 days');
WITH r AS (SELECT public.member_email_register(ARRAY['00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2']::uuid[], now() - interval '90 days') j)
SELECT 'register=' || (j->'00000000-0000-0000-0000-0000000000e1'->>'received') || '|' || jsonb_array_length(j->'00000000-0000-0000-0000-0000000000e1'->'items')
  || '|' || (j->'00000000-0000-0000-0000-0000000000e1'->'items'->0->>'key') || '|' || (j->'00000000-0000-0000-0000-0000000000e1'->'items'->0->>'to') FROM r;
SELECT 'alltime=' || jsonb_array_length(public.member_email_register(ARRAY['00000000-0000-0000-0000-0000000000e1']::uuid[], '2000-01-01')->'00000000-0000-0000-0000-0000000000e1'->'items');
ROLLBACK;`);
  assert.match(out, /^outside=0$/m, 'an outside author who shares a person\'s name is not that person');
  assert.match(out, /^own=1$/m, 'the same name, from Minerva, is matched as before');
  assert.match(out, /^public=\{"link": "\/archive\?author=Zebedee%20Quintavalle", "name": "Zebedee Quintavalle", "role": "Analyst", "external": true, "affiliation": "Other Club"\}\|Other Club$/m);
  assert.match(out, /^plain=null\|false$/m, 'a report of the Society alone keeps its shape');
  assert.match(out, /^register=801\|1601\|fee115\|ada\.test@example\.org$/m, 'past 1,000 rows, the newest (the fee, written in capitals) is there; duplicates are not');
  assert.match(out, /^alltime=1602$/m, 'and earlier ones on request');
  // Closed to the browser.
  const denied = (sql) => { try { psql(['-At'], `SET ROLE authenticated; ${sql}`); return false; } catch (e) { return /permission denied/.test(String(e.stderr || e.message)); } };
  assert.ok(denied("SELECT public.member_email_register(ARRAY[]::uuid[], now());"), 'member_email_register');
  assert.ok(denied("SELECT * FROM public.member_email_addresses(ARRAY[]::uuid[]);"), 'member_email_addresses');
});
