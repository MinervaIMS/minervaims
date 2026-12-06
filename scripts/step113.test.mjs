// =====================================================================
// STEP 113.
// ---------------------------------------------------------------------
// The phone workspace as a page that scrolls (so iOS 26 Safari shows the
// page through its glass bar), its search drawn on the page, a dock that
// reads, the menu's name and role close together, no faint line between
// two dark sections of the website, Brainteasers and IB Questions with a
// list the height of the window, and every alumnus linked to their
// history in Minerva whichever way they are added, with People > Alumni >
// Import CSV.
//
//   node --test scripts/step113.test.mjs
//   DIST=<built site> MIMS_PG=<psql connection> node --test scripts/step113.test.mjs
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
const CACHE = join(ROOT, 'node_modules', '.cache', 'step113-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({ entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', alias: { '@': join(ROOT, 'src') }, logLevel: 'silent' });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const BOM = String.fromCharCode(0xfeff);

// ── The phone workspace ─────────────────────────────────────────────

test('the phone workspace scrolls as the document, under a purple strip and a header that sticks', () => {
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.match(shell, /className="flex min-h-\[100dvh\] flex-col bg-background"\s+data-mobile-shell/, 'a page, not a box fixed to the screen');
  assert.doesNotMatch(code('src/components/admin/MobileWorkspaceShell.tsx'), /ws-shell-tall|fixed inset-0 z-\[40\] flex flex-col/, 'the Step 112 tall frame is gone');
  assert.match(shell, /className="fixed inset-x-0 top-0 z-\[45\] bg-accent" style=\{\{ height: 'env\(safe-area-inset-top\)' \}\} data-ws-status-strip/, 'the status bar keeps the accent');
  assert.match(shell, /<div ref=\{topRef\} className="sticky top-0 z-30 bg-accent" style=\{\{ paddingTop: 'env\(safe-area-inset-top\)' \}\} data-ws-mobile-top>/);
  assert.match(shell, /root\.setAttribute\('data-ws-mobile', ''\)/);
  assert.match(shell, /root\.style\.setProperty\('--ws-mobile-top'/, 'the header height is published for the bars that stick inside a page');
  assert.match(shell, /root\.setAttribute\('data-ws-drawer', ''\)/);
  assert.match(shell, /window\.scrollTo\(\{ top: 0 \}\)/, 'a new page opens at its head');
  assert.match(shell, /className=\{`ws-mobile-main flex-1 bg-background px-4 py-4 relative/);
  const css = read('src/index.css');
  assert.match(css, /html\.ws-active\[data-ws-mobile\]:not\(\[data-ws-drawer\]\) \{ overflow: visible; \}/);
  assert.match(css, /html\.ws-active\[data-ws-mobile\]:not\(\[data-ws-drawer\]\) body:not\(\[data-scroll-locked\]\) \{ overflow: visible !important; \}/, 'a dialog still locks the page');
  assert.match(css, /html\[data-ws-mobile\] \{ overscroll-behavior-y: none; \}/);
  assert.match(css, /@supports \(overflow: clip\) \{\s+\.ws-mobile-main \{ overflow-x: clip; \}\s+\}/, 'clipped sideways without becoming a scroll box');
});

test('no full-width layer is fixed to an edge while invisible, and a window opened from the dock is in a portal', () => {
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  const overlay = shell.slice(shell.indexOf('{drawerOpen && ('), shell.indexOf('{drawerOpen && (') + 400);
  assert.match(overlay, /className="fixed inset-0 z-\[80\] bg-foreground\/40/, 'the menu\'s shade is rendered only when the menu is open');
  assert.match(shell, /max-w-\[78vw\][^`]*transition-\[transform,visibility\][^`]*\$\{drawerOpen \? 'visible translate-x-0' : 'invisible -translate-x-full'\}/, 'the closed menu is hidden, and narrower than the 80% Safari samples');
  assert.match(read('src/components/admin/help/HelpPanel.tsx'), /transition-\[transform,visibility\]/);
  const search = read('src/components/admin/WorkspaceSearch.tsx');
  assert.match(search, /const onPhoneLayout = \(\) => variant !== 'bar';/);
  assert.match(search, /const inPortal = \(node: React\.ReactNode\) => \(onPhoneLayout\(\) \? createPortal\(node, document\.body\) : node\);/);
  assert.match(search, /\{open && inPortal\(\(/, 'the search window is drawn on the page itself on a phone, inside the 90% frame on a computer');
  assert.match(search, /window\.visualViewport/);
  assert.match(search, /vv\.addEventListener\('resize', update\)/, 'it follows the keyboard');
  assert.match(search, /maxHeight: `calc\(\$\{visibleHeight\}px - env\(safe-area-inset-top\) - 2rem\)`/, 'it ends above the keyboard');
  assert.match(search, /max-h-\[calc\(100dvh-2rem\)\] sm:max-h-\[70vh\]/, 'the computer keeps its size');
});

test('what scrolls a page is asked of workspace-scroll, and the bars inside a page stick under the header', async () => {
  const S = await load('src/lib/workspace-scroll.ts', 'workspace-scroll');
  const docEl = { id: 'doc', scrollTo(o) { this.to = o; } };
  const pane = { id: 'pane', overflowY: 'auto', scrollTo(o) { this.to = o; }, clientHeight: 500, getBoundingClientRect: () => ({ top: 60 }) };
  const phonePane = { id: 'mobile', overflowY: 'visible', scrollTo() { throw new Error('the phone pane does not scroll'); } };
  let panes = { 'ws-content': null, 'mobile-ws-content': phonePane };
  globalThis.window = { innerHeight: 800 };
  globalThis.document = { scrollingElement: docEl, documentElement: docEl, body: {}, getElementById: (id) => panes[id] ?? null };
  globalThis.getComputedStyle = (el) => ({ overflowY: el.overflowY });
  assert.equal(S.workspaceScroller(), docEl, 'on a phone the document scrolls');
  assert.deepEqual(S.scrollerViewport(docEl), { top: 0, bottom: 800, height: 800 });
  S.scrollWorkspaceToTop('smooth');
  assert.deepEqual(docEl.to, { top: 0, behavior: 'smooth' });
  panes = { 'ws-content': pane };
  assert.equal(S.workspaceScroller(), pane, 'on a computer the pane scrolls');
  assert.deepEqual(S.scrollerViewport(pane), { top: 60, bottom: 560, height: 500 });
  for (const f of ['src/components/admin/AlumniManagement.tsx', 'src/components/admin/TimeMachine.tsx', 'src/components/admin/TimeMachineConsole.tsx']) {
    assert.match(read(f), /from '@\/lib\/workspace-scroll'/, f);
  }
  assert.match(read('src/components/admin/InterviewCalendar.tsx'), /sticky max-lg:top-\[var\(--ws-mobile-top,0px\)\] lg:-top-6/);
  assert.match(read('src/components/admin/ResourceManager.tsx'), /sticky top-0 max-lg:top-\[var\(--ws-mobile-top,0px\)\]/);
  assert.match(read('src/components/admin/WorkspaceCalendar.tsx'), /sticky top-0 max-lg:top-\[var\(--ws-mobile-top,0px\)\]/);
});

test('the dock reads: nearly opaque glass, dark icons, the page being read in the accent', () => {
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  // Step 114: on the left, with no transform (scripts/step114.test.mjs).
  assert.match(shell, /className="ws-dock fixed z-40 flex items-stretch"/);
  assert.equal((shell.match(/className=\{`\$\{barButton\} ws-dock-item`\}/g) || []).length, 3, 'every button of the dock');
  const css = read('src/index.css');
  assert.match(css, /\.ws-dock \{[^}]*background-color: hsl\(0 0% 100% \/ 0\.88\);/);
  assert.match(css, /\.dark \.ws-dock \{\s*background-color: hsl\(var\(--background\) \/ 0\.88\);/);
  assert.match(css, /\.ws-dock-item \{ color: hsl\(var\(--foreground\) \/ 0\.78\); \}/);
  assert.match(css, /\.ws-dock-item\[aria-current="page"\] \{ color: hsl\(var\(--accent\)\); font-weight: 600; \}/);
});

test('in the menu, the name and the role sit close together', () => {
  const ident = read('src/components/admin/WorkspaceIdentity.tsx');
  assert.match(ident, /<span className="flex min-w-0 flex-1 flex-col justify-center gap-px" data-drawer-identity>/);
  assert.match(ident, /<MarqueeName text=\{shownName\} className="font-serif text-lg leading-\[1\.2\] text-accent-foreground" \/>/);
  assert.match(ident, /<span className="truncate font-serif text-base leading-\[1\.2\] italic text-accent-foreground\/85">\{roleLabel\}<\/span>/);
});

// ── The website ─────────────────────────────────────────────────────

test('no faint line between two sections of the website, nor above the footer', () => {
  assert.match(read('src/components/layout/layout-frame.ts'), /export const LAYOUT_MAIN_CLASS = 'site-main flex-1';/);
  assert.match(read('src/index.css'), /\.site-main > section \+ section \{ margin-top: -1px; \}/);
  assert.match(read('src/components/layout/Footer.tsx'), /<footer className="relative -mt-px bg-black text-background"/);
});

test('the built homepage carries the same frame', { skip: !DIST && 'DIST not set' }, () => {
  const html = readFileSync(join(DIST, 'index.html'), 'utf8');
  assert.match(html, /<main[^>]*class="[^"]*\bsite-main\b/, 'the first screen\'s <main> is the app\'s');
});

// ── Brainteasers and IB Questions ───────────────────────────────────

test('Brainteasers and IB Questions: one bar of filters across the page, a list the height of the window, Next question', () => {
  const list = read('src/components/admin/career/brainteasers/ProblemList.tsx');
  assert.match(list, /export function ListFilters\(/);
  assert.match(list, /data-question-filters/);
  assert.match(list, /data-question-list/);
  assert.doesNotMatch(code('src/components/admin/career/brainteasers/ProblemList.tsx'), /CareerCard/, 'the list is not boxed in a card with its own header');
  for (const f of ['src/components/admin/career/brainteasers/Brainteasers.tsx', 'src/components/admin/career/ib/IbQuestions.tsx']) {
    const page = read(f);
    assert.match(page, /import \{ ListFilters, ProblemList \} from/, f);
    assert.ok(page.indexOf('<ListFilters') >= 0 && page.indexOf('<ListFilters') < page.indexOf('<ProblemList'), `${f}: the filters above the list`);
    // Step 120: the trainer's layout, the question large on the left and the list beside it.
    assert.match(page, /grid grid-cols-1 gap-4 lg:min-h-\[26rem\] lg:flex-1 lg:grid-cols-\[minmax\(0,1fr\)_minmax\(300px,380px\)\]/, f);
  }
  assert.match(read('src/components/admin/career/ib/IbQuestions.tsx'), /<ListFilters[\s\S]{0,400}vocab=\{IB_LIST_VOCAB\}/);
  assert.match(read('src/components/admin/career/brainteasers/ProblemPanel.tsx'), /\{status && index >= 0 && index < count - 1 && \([\s\S]{0,200}data-next-question/);
  assert.match(read('src/components/admin/career/ib/QuestionPanel.tsx'), /\{checked && index >= 0 && index < count - 1 && \([\s\S]{0,200}data-next-question/);
  assert.match(read('src/components/admin/career/CareerPage.tsx'), /lg:-mb-10 lg:flex lg:h-\[calc\(100%\+2\.5rem\)\] lg:min-h-0 lg:flex-col/, 'the page takes the pane to its foot');
});

// ── Alumni ──────────────────────────────────────────────────────────

const DIRECTORY = [
  { id: 'a-1', name: 'Giulia', surname: 'Rossi', graduation_year: 2021, company: 'Old Bank', job_area: 'Analyst', city: 'Milan', linkedin_url: 'https://www.linkedin.com/in/giulia-rossi-1/', career_area: 'banking' },
  { id: 'a-2', name: 'Noël', surname: 'Durand', graduation_year: 2020, company: null, job_area: null, city: null, linkedin_url: null, career_area: null },
  { id: 'a-3', name: 'Marco', surname: 'Bianchi', graduation_year: 2019, company: 'X', job_area: null, city: null, linkedin_url: null },
  { id: 'a-4', name: 'Marco', surname: 'Bianchi', graduation_year: 2022, company: 'Y', job_area: null, city: null, linkedin_url: null },
  { id: 'a-5', name: 'Sara', surname: 'Verdi', graduation_year: 2023, company: 'Z', job_area: null, city: null, linkedin_url: null },
];

test('the import reads the export of People > Alumni, with a byte order mark, quotes and semicolons', async () => {
  const I = await load('src/lib/alumni-import.ts', 'alumni-import');
  const csv = `${BOM}"Last Name","First Name","Graduation Year","Company","Career Area","Job Area","City","LinkedIn URL","In Minerva since","Reports"\r\nRossi,Giulia,2021,"New Bank, London",,,,,"Fall 2019",3\r\n`;
  const rows = I.readAlumniFile(csv);
  assert.equal(rows.length, 1);
  assert.deepEqual({ name: rows[0].name, surname: rows[0].surname, company: rows[0].company, line: rows[0].line }, { name: 'Giulia', surname: 'Rossi', company: 'New Bank, London', line: 2 });
  assert.equal(I.readAlumniFile('Last Name;First Name;Graduation Year\nDurand;Noël;2020\n')[0].name, 'Noël', 'semicolons too');
  assert.deepEqual(I.parseCsv('a,"b ""c""",d\n'), [['a', 'b "c"', 'd']]);
  assert.throws(() => I.readAlumniFile('Company,City\nX,Milan\n'), /First Name and a Last Name/);
  assert.throws(() => I.readAlumniFile('Last Name,First Name\n'), /no rows/);
});

test('the import plan: matched by LinkedIn or by name, an empty cell never erases, and every row it cannot take says why', async () => {
  const I = await load('src/lib/alumni-import.ts', 'alumni-import');
  const file = I.readAlumniFile([
    'Last Name,First Name,Graduation Year,Company,Career Area,Job Area,City,LinkedIn URL',
    'Rossi-Changed,Giulia,2021,New Bank,Asset & Wealth Management,,,https://it.linkedin.com/in/giulia-rossi-1?trk=share', // by LinkedIn
    'DURAND,Noel,2020,Fund Co,,Associate,,', // by name, accents and case aside
    'Verdi,Sara,2023,,,,,', // nothing new: unchanged
    'Bianchi,Marco,2020,W,,,,', // two in the directory carry the name
    'Neri,Luca,,Q,,,,', // new without a year
    'Neri,Anna,2024,Q,Research & Economics,,,', // new, with a legacy career label
    'Neri,Anna,2024,Q,,,,', // twice in the file
    'Gialli,Paolo,19x5,,,,,', // not a year
    'Blu,Elsa,2022,,,,,https://example.com/elsa', // not LinkedIn
  ].join('\n'));
  const plan = I.planImport(file, DIRECTORY);
  const byId = Object.fromEntries(plan.updates.map((u) => [u.id, u]));
  assert.deepEqual(Object.keys(byId).sort(), ['a-1', 'a-2']);
  assert.deepEqual(byId['a-1'].patch, { surname: 'Rossi-Changed', company: 'New Bank' }, 'the LinkedIn profile is the same profile, the empty cells are left alone');
  assert.deepEqual(byId['a-2'].patch, { name: 'Noel', surname: 'DURAND', company: 'Fund Co', job_area: 'Associate' });
  assert.equal(plan.unchanged, 1);
  assert.deepEqual(plan.additions.map((a) => a.row), [{ name: 'Anna', surname: 'Neri', graduation_year: 2024, company: 'Q' }]);
  assert.deepEqual(plan.problems.map((p) => p.line), [5, 6, 8, 9, 10]);
  assert.match(plan.problems[0].reason, /Two alumni in the directory carry this name/);
  assert.match(plan.problems[1].reason, /needs a graduation year/);
  assert.match(plan.problems[2].reason, /twice in the file/);
  assert.match(plan.problems[3].reason, /not a year/);
  assert.match(plan.problems[4].reason, /not a linkedin\.com profile/);
  assert.equal(plan.untouched, 2, 'the two Marco Bianchi stay as they are');
  assert.deepEqual(plan.careers.map((c) => [c.id, c.key]), [['a-1', 'asset_management'], [null, 'research']]);
  assert.equal(I.careerKeyOf('Research & Economics'), 'research');
  assert.equal(I.linkedInKey('https://it.linkedin.com/in/giulia-rossi-1?trk=x'), I.linkedInKey('https://www.linkedin.com/in/giulia-rossi-1/'));

  const plain = I.rowsToImport(plan, false);
  assert.deepEqual(plain, [
    { id: 'a-1', surname: 'Rossi-Changed', company: 'New Bank' },
    { id: 'a-2', name: 'Noel', surname: 'DURAND', company: 'Fund Co', job_area: 'Associate' },
    { name: 'Anna', surname: 'Neri', graduation_year: 2024, company: 'Q' },
  ], 'only the planned rows are sent, and no career area unless chosen');
  const withCareers = I.rowsToImport(plan, true);
  assert.equal(withCareers.find((r) => r.id === 'a-1').career_area, 'asset_management');
  assert.equal(withCareers.find((r) => r.surname === 'Neri').career_area, 'research');
});

test('Import CSV: for the President and the association account, nothing written before Apply', () => {
  const ui = read('src/components/admin/alumni/AlumniImport.tsx');
  assert.equal((ui.match(/callFunction\(/g) || []).length, 1, 'one call, the one Apply makes');
  assert.match(ui, /const apply = async \(\) => \{[\s\S]{0,400}callFunction\('admin-alumni', \{ body: \{ action: 'import', rows \}, session \}\)/);
  assert.match(ui, /data-import-apply/);
  const page = read('src/components/admin/AlumniManagement.tsx');
  assert.match(page, /const canImport = canManage && access\.isFullAccess;/);
  assert.match(read('src/lib/access/matrix.ts'), /rule: 'alumni_import',\s*resource: 'people-alumni',\s*roles: \['president'\],/, 'the role access matrix lists it');
  assert.match(page, /\{canImport && <AlumniImport directory=\{alumni\} onDone=\{\(\) => \{ void fetchAlumni\(\); \}\} \/>\}/);
  const fn = read('supabase/functions/admin-alumni/index.ts');
  assert.match(fn, /const ActionSchema = z\.enum\(\['create', 'update', 'delete', 'import'\]\);/);
  assert.match(fn, /const IMPORT_ROLES = \['admin', 'president'\];/);
  assert.match(fn, /if \(!\(isAdminEmail \|\| userRoleNames\.some\(\(r\) => IMPORT_ROLES\.includes\(r\)\)\)\) \{\s+return new Response\(JSON\.stringify\(\{ error: 'Only the President and the association account import a file of alumni\.' \}\), \{\s+status: 403/);
  assert.match(fn, /supabase\.rpc\('alumni_import', \{ p_rows: rows\.data, p_by: user\.id \}\)/);
  assert.ok(fn.indexOf("audit.request(action, body)") < fn.indexOf("if (action === 'import')"), 'the import is recorded');
  assert.match(read('supabase/functions/_shared/activity-registry.ts'), /'admin-alumni:import': 'update',/);
  for (const p of ['src/lib/activity-sentences.ts', 'supabase/functions/_shared/activity-sentences.ts']) {
    assert.match(read(p), /'admin-alumni:import': \['Imported a file of alumni: \{n\}', 'Imported a file of alumni'\]/, p);
  }
  assert.equal(read('src/lib/activity-sentences.ts'), read('supabase/functions/_shared/activity-sentences.ts'), 'one file, mirrored');
});

test('the alumni migration: every privileged function closed to visitors, no personal data, safe to run twice', () => {
  const sql = read(migrationPath('step113_alumni_history'));
  const definers = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(([^)]*)\)[\s\S]*?SECURITY DEFINER/g)].map((m) => m[1]);
  assert.deepEqual(definers.sort(), ['alumni_import', 'alumni_join_history', 'alumni_join_history_on_rename', 'people_overview_for', 'person_link_new_alumni']);
  for (const f of definers) assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${f}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`), f);
  assert.match(sql, /PERFORM public\.alumni_join_history\(NEW\.id\);/, 'every new alumnus, whichever way');
  assert.match(sql, /DROP TRIGGER IF EXISTS alumni_join_history_on_rename_trg ON public\.alumni;/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.alumni_import_backup/);
  assert.match(sql, /ALTER TABLE public\.alumni_import_backup ENABLE ROW LEVEL SECURITY;/);
  assert.match(sql, /people_join\(v_into, v_person, 'step113 alumni history'\)/, 'joined through people_join, which backs up first');
  assert.match(sql, /d\.decision = 'different'/, 'never against the President\'s answer');
  assert.doesNotMatch(sql, /VALUES\s*\(\s*'[A-Z]/, 'no alumni or member data: the repository is public');
  assert.doesNotMatch(sql, /\bDELETE FROM\b|\bTRUNCATE\b|\bDROP TABLE\b/);
});

test('the alumni migration on a database: joined to the history, by name, on a correction, never against a decision; the import', { skip: !PG && 'MIMS_PG not set' }, () => {
  for (let i = 0; i < 2; i++) psql(['-q', '-f', join(ROOT, migrationPath('step113_alumni_history'))]);
  const out = psql(['-qAt'], `
BEGIN;
SELECT public.person_create('Zebedeo', 'Quillfeather') AS h1 \\gset
INSERT INTO public.roster_entries (person_id, semester_key, role_label, division_key) VALUES (:'h1', '2020-fall', 'Analyst', 'asset_management');
ALTER TABLE public.alumni DISABLE TRIGGER person_link_new_alumni;
INSERT INTO public.alumni (name, surname, graduation_year) VALUES ('Zébédeo', 'QUILLFEATHER', 2023) RETURNING id AS a1 \\gset
ALTER TABLE public.alumni ENABLE TRIGGER person_link_new_alumni;
SELECT public.person_create('Zébédeo', 'QUILLFEATHER') AS e1 \\gset
INSERT INTO public.person_records (person_id, record_type, record_id) VALUES (:'e1', 'alumni', :'a1');
SELECT 'join1=' || public.alumni_join_history(:'a1');
SELECT 'linked1=' || ((SELECT person_id FROM public.person_records WHERE record_type = 'alumni' AND record_id = :'a1') = :'h1');
SELECT 'emptygone=' || NOT EXISTS (SELECT 1 FROM public.people WHERE id = :'e1');
SELECT 'again=' || public.alumni_join_history(:'a1');
SELECT public.person_create('Perpetua', 'Gallowglass') AS h2 \\gset
INSERT INTO public.roster_entries (person_id, semester_key, role_label, division_key) VALUES (:'h2', '2021-spring', 'Analyst', 'asset_management');
SELECT public.person_create('Perpetua', 'Gallowglass') AS e2 \\gset
INSERT INTO public.alumni (name, surname, graduation_year) VALUES ('Perpetua', 'Gallowglass', 2024) RETURNING id AS a2 \\gset
SELECT 'linked2=' || ((SELECT person_id FROM public.person_records WHERE record_type = 'alumni' AND record_id = :'a2') = :'h2');
SELECT public.person_create('Ottoline', 'Brackenridge') AS h3 \\gset
INSERT INTO public.roster_entries (person_id, semester_key, role_label, division_key) VALUES (:'h3', '2022-fall', 'Analyst', 'asset_management');
INSERT INTO public.alumni (name, surname, graduation_year) VALUES ('Ottoline', 'Brakenridge', 2025) RETURNING id AS a3 \\gset
SELECT 'before3=' || ((SELECT person_id FROM public.person_records WHERE record_type = 'alumni' AND record_id = :'a3') = :'h3');
UPDATE public.alumni SET surname = 'Brackenridge' WHERE id = :'a3';
SELECT 'renamed3=' || ((SELECT person_id FROM public.person_records WHERE record_type = 'alumni' AND record_id = :'a3') = :'h3');
SELECT public.person_create('Leopoldina', 'Fairweather') AS h4 \\gset
INSERT INTO public.roster_entries (person_id, semester_key, role_label, division_key) VALUES (:'h4', '2022-fall', 'Analyst', 'asset_management');
ALTER TABLE public.alumni DISABLE TRIGGER person_link_new_alumni;
INSERT INTO public.alumni (name, surname, graduation_year) VALUES ('Leopoldina', 'Fairweather', 2023) RETURNING id AS a4 \\gset
ALTER TABLE public.alumni ENABLE TRIGGER person_link_new_alumni;
SELECT public.person_create('Leopoldina', 'Fairweather') AS e4 \\gset
INSERT INTO public.person_records (person_id, record_type, record_id) VALUES (:'e4', 'alumni', :'a4');
INSERT INTO public.people_match_decisions (person_a, person_b, decision) VALUES (least(:'h4'::uuid, :'e4'::uuid), greatest(:'h4'::uuid, :'e4'::uuid), 'different');
SELECT 'different=' || public.alumni_join_history(:'a4');
SELECT public.alumni_import(jsonb_build_array(
  jsonb_build_object('id', :'a1', 'company', 'Step Bank', 'city', 'Milan'),
  jsonb_build_object('id', :'a2', 'graduation_year', 2024),
  jsonb_build_object('id', gen_random_uuid()::text, 'company', 'Nobody'),
  jsonb_build_object('name', 'Wilhelmina', 'surname', 'Ottercombe', 'graduation_year', 2022, 'company', 'New Co')
), NULL) AS r \\gset
SELECT 'import=' || (:'r'::jsonb - 'batch')::text;
SELECT 'kept=' || (SELECT name || ' ' || surname || ' ' || graduation_year || ' ' || company FROM public.alumni WHERE id = :'a1');
SELECT 'backups=' || (SELECT string_agg(kind, ',' ORDER BY kind) FROM public.alumni_import_backup WHERE batch_id = (:'r'::jsonb ->> 'batch')::uuid);
SELECT 'newlinked=' || EXISTS (SELECT 1 FROM public.alumni al JOIN public.person_records pr ON pr.record_type = 'alumni' AND pr.record_id = al.id WHERE al.surname = 'Ottercombe');
SELECT 'closed=' || has_function_privilege('anon', 'public.alumni_import(jsonb,uuid)', 'execute') || ',' || has_function_privilege('authenticated', 'public.alumni_join_history(uuid)', 'execute') || ',' || has_function_privilege('anon', 'public.person_link_new_alumni()', 'execute');
ROLLBACK;
`);
  const got = Object.fromEntries(out.trim().split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  assert.equal(got.join1, 'true', 'an alumnus with an empty person is joined to the one person of that name with a history');
  assert.equal(got.linked1, 'true');
  assert.equal(got.emptygone, 'true', 'the empty person is absorbed (people_join backs it up)');
  assert.equal(got.again, 'false', 'a second run finds nothing');
  assert.equal(got.linked2, 'true', 'added while two people carry the name: linked to the one with a history');
  assert.equal(got.before3, 'false');
  assert.equal(got.renamed3, 'true', 'a corrected name is looked for again');
  assert.equal(got.different, 'false', 'never against "not the same person"');
  assert.deepEqual(JSON.parse(got.import), { added: 1, missing: 1, updated: 1, unchanged: 1 });
  assert.equal(got.kept, 'Zébédeo QUILLFEATHER 2023 Step Bank', 'a field not given is not touched');
  assert.equal(got.backups, 'added,updated', 'a copy of every row written');
  assert.equal(got.newlinked, 'true', 'an imported alumnus is linked to a person at once');
  assert.equal(got.closed, 'false,false,false');
});

// ── The guide and the rules ─────────────────────────────────────────

test('help, manual, How To Use and the rules describe Step 113', () => {
  const guide = read('src/lib/workspace-guide.ts');
  assert.match(guide, /\{ id: 'import', title: 'Importing a file of alumni', requires: 'manage'/);
  assert.match(guide, /The President and the association account import a file of alumni \(Import CSV\)/);
  assert.match(read('src/lib/workspace-manual.ts'), /id: 'alumni-import'/);
  const how = read('src/components/admin/HowToUse.tsx');
  const recent = how.slice(how.indexOf('const RECENT_IMPROVEMENTS = ['), how.indexOf('];', how.indexOf('const RECENT_IMPROVEMENTS = [')));
  for (const s of ['every alumnus shows their history in Minerva as soon as they are added', 'Brainteasers and IB Questions', 'the workspace scrolls as a page', 'the faint line between two dark sections']) {
    assert.ok(recent.indexOf(s) >= 0 && recent.indexOf(s) < recent.indexOf('People, Network is simpler'), `How To Use, first: ${s}`);
  }
  const rules = read('AGENTS.md');
  assert.match(rules, /Let the phone workspace scroll as the document \(MobileWorkspaceShell and the Step 113 block of `src\/index\.css`\)/);
  assert.match(rules, /`scripts\/step113\.test\.mjs`/);
  assert.match(rules, /never put alumni or member data in a migration/);
});

test('no em dash in anything Step 113 added', () => {
  for (const f of [
    'src/lib/alumni-import.ts', 'src/lib/workspace-scroll.ts', 'src/components/admin/alumni/AlumniImport.tsx',
    'src/components/admin/MobileWorkspaceShell.tsx', 'src/components/admin/WorkspaceSearch.tsx',
    'src/components/admin/career/brainteasers/ProblemList.tsx', 'supabase/functions/admin-alumni/index.ts',
    'src/components/admin/HowToUse.tsx', 'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts',
    migrationPath('step113_alumni_history'),
  ]) {
    assert.ok(!read(f).includes(String.fromCharCode(0x2014)), `${f} has an em dash`);
  }
  assert.ok(existsSync(join(ROOT, 'scripts/step113.test.mjs')));
});
