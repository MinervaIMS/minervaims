// =====================================================================
// Step 125b: Past Rounds, a page of its own for the President, the Vice
// President and the association account, drawn like Candidates
// Screening; a candidate's earlier applications still read by every
// reviewer from the candidate's window; the import's save in short
// lookups, several folders, and the check against the register with
// every correction kept; one code per applicant, of the people's system.
//   node --test scripts/step125b.test.mjs
//   MIMS_PG="host=/tmp user=postgres dbname=..." node --test scripts/step125b.test.mjs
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
const { build } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step125b-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  await build({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', logLevel: 'silent',
    alias: { '@': join(ROOT, 'src') }, packages: 'external', jsx: 'automatic',
    define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, VITE_SUPABASE_URL: 'https://example.supabase.co' }) },
    // The pure functions are tested here: the database client is a stub.
    plugins: [{
      name: 'no-database',
      setup(b) {
        b.onResolve({ filter: /integrations\/supabase\/client$/ }, () => ({ path: 'client', namespace: 'stub' }));
        b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const supabase = {};', loader: 'js' }));
      },
    }],
  });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const PG = process.env.MIMS_PG;
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
// The Step 125c test changes the same functions and runs at the same time:
// each takes this lock (held until its psql ends), so one works at a time.
const TEST_LOCK = "SELECT pg_advisory_lock(hashtext('mims:test:archive-functions'))";
const psqlLocked = (args, input) => psql(['-c', TEST_LOCK, ...args, ...(input === undefined ? [] : ['-f', '-'])], input);
const EM_DASH = String.fromCharCode(0x2014);
const MIGRATION = 'supabase/migrations/20270205090000_step125b_applicant_codes_register_check.sql';
const FN = 'supabase/functions/application-archive/index.ts';
const RULES = 'supabase/functions/_shared/application-archive.ts';
const APPS = 'supabase/functions/admin-applications/index.ts';
const PAGE = 'src/components/admin/earlier-rounds/EarlierRounds.tsx';
const WINDOW = 'src/components/admin/earlier-rounds/ArchiveEntryDialog.tsx';
const IMPORT = 'src/components/admin/earlier-rounds/ArchiveImport.tsx';
const LIB = 'src/lib/application-archive.ts';
const STEP_FILES = [MIGRATION, FN, RULES, PAGE, WINDOW, IMPORT, LIB, 'scripts/step125b.test.mjs'];

// ── The import's save: short lookups ───────────────────────────────
test('import: every lookup by key goes in groups short enough for the address', async () => {
  const rules = await load(RULES, 'rules');
  assert.equal(rules.ARCHIVE_LOOKUP_CHUNK, 50);
  assert.deepEqual(rules.chunked([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(rules.chunked([], 50), []);
  // The worst group of the live package: 150 applications, two documents
  // each, looked up by their file keys. Each address stays short.
  const keys = Array.from({ length: 300 }, (_, i) => rules.fileKeyOf(`2024-fall:form:${'a'.repeat(12)}${String(i).padStart(4, '0')}`, 'f'.repeat(64)));
  const groups = rules.chunked(keys);
  assert.equal(groups.length, 6);
  for (const g of groups) {
    const address = `/rest/v1/application_archive_files?select=file_key&file_key=in.(${g.map((k) => `"${k}"`).join(',')})`;
    assert.ok(encodeURI(address).length < 8000, `an address of ${encodeURI(address).length} characters`);
  }
  // Before the fix, the same 300 keys in one address.
  const before = `/rest/v1/application_archive_files?select=file_key&file_key=in.(${keys.map((k) => `"${k}"`).join(',')})`;
  assert.ok(encodeURI(before).length > 30000);
  const fn = read(FN);
  // Step 126: read with the record of what was attached, or without it before the migration; in groups either way.
  assert.equal((fn.match(/existingRows = await inChunks<any>\(entries\.map\(\(e\) => e\.import_key\)/g) ?? []).length, 2);
  // Since Step 125c the documents recorded are read by application, in groups too.
  assert.match(fn, /const recordedRows = await inChunks<any>\(existingRows\.map\(\(r: any\) => r\.id\), \(part\) => supabase\.from\('application_archive_files'\)/);
  assert.match(fn, /await inChunks<any>\(wanted\.map\(\(w\) => w\.key\)/);
  assert.doesNotMatch(fn, /\.in\('file_key', keys\)|\.in\('import_key', entries\.map|\.in\('archive_id', existingRows/, 'no lookup carries every key at once');
  // Candidates Screening's own lookups by application, in groups too.
  const apps = read(APPS);
  assert.match(apps, /async function byApplication\(ids: string\[\]/);
  for (const table of ['application_notes', 'application_priorities', 'signed_documents', 'applicant_codes']) {
    assert.match(apps, new RegExp(`byApplication\\(ids, \\(part\\) => supabase\\.from\\('${table}'\\)`), table);
  }
  assert.doesNotMatch(apps, /\.in\('application_id', ids\)/);
});

test('rules: rounds in date order, a renamed entry read with its evidence', async () => {
  const rules = await load(RULES, 'rules2');
  const keys = ['2024-spring', '2023-fall', '2025-fall', '2024-fall', '2026-spring', '2025-spring'];
  assert.deepEqual([...keys].sort((a, b) => rules.roundOrdinal(b) - rules.roundOrdinal(a)),
    ['2026-spring', '2025-fall', '2025-spring', '2024-fall', '2024-spring', '2023-fall']);
  assert.ok(rules.roundOrdinal('2024-fall') > rules.roundOrdinal('2024-spring'), 'Fall after Spring of the same year');
  const base = { import_key: '2024-spring:referral:abcd1234', round: '2024-spring', source: 'referral', full_name: 'Sample Person' };
  const renamed = rules.readArchiveEntry({ ...base, name_was: 'Person Sample', name_evidence: 'The order of the applicant’s own email address' });
  assert.deepEqual(renamed.entry.rename, { was: 'Person Sample', evidence: 'The order of the applicant’s own email address' });
  assert.equal(rules.readArchiveEntry(base).entry.rename, null);
  assert.equal(rules.readArchiveEntry({ ...base, name_was: 'Sample Person', name_evidence: 'x' }).entry.rename, null, 'the same name is no change');
  assert.equal(rules.readArchiveEntry({ ...base, name_was: 'Person Sample' }).entry.rename, null, 'never without its evidence');
  assert.deepEqual([...rules.ARCHIVE_KEEPER_ROLES], ['admin', 'president', 'vice_president']);
  assert.deepEqual([...rules.CODE_ROLES], ['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations']);
  // The same roles as the codes of People > Time Machine (show_codes, is_full_access).
  const tm = read('supabase/migrations/20261025090000_people_rosters.sql');
  assert.match(tm, /'show_codes', coalesce\(\(SELECT is_full FROM f\), false\)\s*\n\s*OR EXISTS \(SELECT 1 FROM r WHERE role IN \('vice_president', 'head_of_operations'\)\)/);
});

// ── The function ────────────────────────────────────────────────────
test('application-archive: the page is the keepers\', a candidate\'s own earlier applications every reviewer\'s', () => {
  const fn = read(FN);
  assert.match(fn, /\['list', 'person', 'plan', 'upload-urls', 'import', 'reconcile', 'unlink', 'tidy', 'delete', 'remove-file'\]\.includes\(action\) && !canKeep/);
  // get and file-url: a reviewer only for an application linked to one of the website.
  assert.equal((fn.match(/if \(!canKeep && !\(await linkedArchiveIds\(supabase\)\)\.has\(/g) ?? []).length, 2);
  assert.match(fn, /for \(const list of archiveMatches\(apps, archive\)\.values\(\)\) for \(const m of list\) out\.add\(m\.id\);/);
  // Codes for the code roles only.
  assert.match(fn, /const showCode = isAdminEmail \|\| roleNames\.some\(\(r\) => \(CODE_ROLES as readonly string\[\]\)\.includes\(r\)\);/);
  assert.match(fn, /applicant_code: showCode \? a\.applicant_code \?\? null : null,/);
  assert.match(fn, /entry: \{ \.\.\.shown, applicant_code: showCode \? entry\.applicant_code \?\? null : null \}/);
  assert.match(fn, /const \{ register_unlinked: _u, imported_by: _i, \.\.\.shown \} = entry;/, 'never the person kept apart, never who imported');
  // Newest round first, by date.
  assert.match(fn, /archive\.sort\(\(a, b\) => roundSort\(b\.round_key\) - roundSort\(a\.round_key\)/);
  // The check, Not the same person, the clean-up.
  assert.match(fn, /supabase\.rpc\('application_archive_reconcile'\)/);
  assert.match(fn, /supabase\.rpc\('application_archive_unlink', \{ p_id: id, p_by: user\.id \}\)/);
  assert.match(fn, /const cutoff = Date\.now\(\) - 60 \* 60 \* 1000;/, 'only what is older than an hour');
  assert.match(fn, /if \(!referenced\.has\(path\) && Number\.isFinite\(at\) && at < cutoff\) remove\.push\(path\);/);
  assert.equal((fn.match(/audit\.skip\(\)/g) ?? []).length, 1, 'only the automatic clean-up is left out when it finds nothing');
  // A name the package corrects: only where the stored name is the old one, with its evidence.
  assert.match(fn, /\.update\(\{ full_name: r\.name \}\)\.eq\('id', r\.id\)\.eq\('full_name', r\.was\)/);
  assert.match(fn, /evidence: e\.rename\.evidence, source: 'package'/);
  assert.match(fn, /supabase\.rpc\('applicant_codes_assign'\)/);
  assert.doesNotMatch(fn, /from '\.\.\/(?!_shared\/)/, 'imports only from _shared');
  const apps = read(APPS);
  assert.match(apps, /const showCode = isAdminEmail \|\| roleNames\.some\(\(r\) => \(CODE_ROLES as readonly string\[\]\)\.includes\(r\)\);/);
  assert.match(apps, /if \(showCode && ids\.length\) \{/);
  assert.match(apps, /applicant_code: codes\.get\(a\.id\) \?\? null,/);
  assert.match(apps, /application: \{ \.\.\.app, priority: !!prio, locked: isApplicationLocked\(app\.created_at, lock\), applicant_code: applicantCode(, unconfirmed)? \},/);
});

test('Activity Log: the check, Not the same person and the clean-up, each with its sentence', async () => {
  const reg = await load('supabase/functions/_shared/activity-registry.ts', 'registry');
  assert.equal(reg.verbFor('application-archive', 'reconcile'), 'update');
  assert.equal(reg.verbFor('application-archive', 'unlink'), 'update');
  assert.equal(reg.verbFor('application-archive', 'tidy'), 'delete');
  assert.deepEqual(reg.placeFor('application-archive', 'reconcile'), { section: 'Recruiting', subsection: 'Past Rounds' });
  assert.equal(reg.BROWSER_DOWNLOADS['src/components/admin/earlier-rounds/ArchiveEntryDialog.tsx'], 'server: application-archive:file-url');
  assert.equal(read('src/lib/activity-sentences.ts'), read('supabase/functions/_shared/activity-sentences.ts'));
  const s = await load('src/lib/activity-sentences.ts', 'sentences');
  for (const a of ['reconcile', 'unlink', 'tidy']) assert.ok(s.hasSentence(`application-archive:${a}`), a);
  assert.ok(s.isAutomatic('application-archive', 'tidy'));
  assert.ok(!s.isAutomatic('application-archive', 'reconcile'), 'a person presses it');
  const out = execFileSync('node', [join(ROOT, 'scripts', 'check-activity-coverage.mjs')], { encoding: 'utf8' });
  assert.match(out, /No unrecorded write paths\./);
});

// ── Access ──────────────────────────────────────────────────────────
test('access: Past Rounds for the President, the Vice President and the association account, in every layer', async () => {
  const matrix = await load('src/lib/access/matrix.ts', 'matrix');
  const server = await load('supabase/functions/_shared/access.ts', 'server-access');
  const roles = ['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_division', 'portfolio_manager', 'team_leader',
    'senior_analyst', 'analyst', 'head_of_media', 'media_analyst', 'head_of_operations', 'operations_analyst', 'advisor', 'silent_advisor', 'alumni', 'member', 'pending', 'candidate'];
  for (const r of roles) {
    const want = ['admin', 'president', 'vice_president'].includes(r) ? 'manage' : 'none';
    assert.equal(matrix.resolveLevel([r], 'applications-archive'), want, `${r} in the workspace`);
    assert.equal(server.resolveLevel([r], 'applications-archive'), want, `${r} on the server`);
  }
  // Candidates Screening itself is unchanged for every role.
  for (const r of roles) assert.equal(matrix.resolveLevel([r], 'applications-screening'), server.resolveLevel([r], 'applications-screening'), r);
  assert.equal(matrix.resolveLevel(['advisor', 'president'], 'applications-archive'), 'manage', 'a deny is the role\'s, never the person\'s');
  const ra = await load('src/lib/access/role-access.ts', 'role-access');
  assert.equal(ra.PAGE_RULES['applications-archive'], undefined, 'fixed: Role Permissions cannot open it to another role');
  assert.equal(ra.FIXED_NAMES['applications-archive'], 'Recruiting > Past Rounds');
  assert.match(ra.FIXED_REASONS['applications-archive'], /President's and the Vice President's/);
  const nav = await load('src/lib/workspace-nav.ts', 'nav');
  const recruiting = nav.NAV.find((s) => s.key === 'applications');
  assert.deepEqual(nav.menuItems(recruiting).map((s) => s.key).slice(-2), ['applications-preview', 'applications-archive'], 'Past Rounds, last in the menu');
  const share = await load('src/lib/seo/share-cards.ts', 'share');
  assert.ok(share.WORKSPACE_SHARE_SECTIONS.find((s) => s.slug === 'applications').subs.some(([slug, label]) => slug === 'past-rounds' && label === 'Past Rounds'));
  assert.ok(share.WORKSPACE_SHARE_MOVED.some((m) => m.path === '/workspace/applications/earlier-rounds' && m.label === 'Past Rounds'));
});

// ── The interface ───────────────────────────────────────────────────
test('Past Rounds is drawn like Candidates Screening: columns, LinkedIn icon, the same colours', async () => {
  const page = read(PAGE);
  const heads = [...page.matchAll(/<th[^>]*>([^<]*(?:<ColumnFilter label="([^"]+)")?)/g)].map((m) => m[2] ?? m[1].trim()).filter(Boolean);
  // Step 126: Re-app. and Referral, two narrow columns of marks laid out like Priority.
  assert.deepEqual(heads, ['Name', 'In', 'Re-app.', 'Referral', 'First choice', 'Year', 'Programme', 'Status', 'Actions']);
  assert.match(page, /<MessageSquare className="inline h-3\.5 w-3\.5" aria-label="Notes" \/>/);
  assert.match(page, /import linkedinIcon from '@\/assets\/linkedin-icon\.png';/);
  assert.match(page, /statusBadgeClass\(s\.tone\)/);
  assert.match(page, /data-round-select/);
  assert.match(page, /'Search by name, email, Bocconi ID or code'/);
  // Step 126: the email address and the code are in the window, never in the table.
  assert.doesNotMatch(page, /data-applicant-code/);
  assert.match(page, /return \[\.\.\.seen\.entries\(\)\]\.sort\(\(a, b\) => roundOrdinal\(b\[0\]\) - roundOrdinal\(a\[0\]\)\);/, 'rounds by date');
  const lib = await load(LIB, 'lib');
  const api = await load('src/lib/applications-api.ts', 'api');
  const cases = [
    [{ outcome: 'accepted', outcome_source: 'register' }, 'Joined', 'joined'],
    [{ outcome: 'accepted', outcome_source: 'sheet' }, 'Accepted', 'accepted'],
    [{ outcome: 'rejected' }, 'Rejected', 'rejected'],
    [{ outcome: 'on_hold' }, 'On hold when the round closed', 'on_hold_post_interview'],
    [{ outcome: null, stage: 'interviewed' }, 'Interview completed', 'interview_completed'],
    [{ outcome: null, stage: 'contacted' }, 'Contacted', 'interview_invitation_sent'],
    [{ outcome: null, stage: null }, 'Outcome not recorded', 'received'],
  ];
  for (const [a, label, tone] of cases) {
    const s = lib.archiveStatus(a);
    assert.equal(s.label, label);
    assert.equal(s.tone, tone);
    assert.equal(api.statusBadgeClass(s.tone), api.STATUS_COLORS[tone], 'a colour of Candidates Screening');
  }
  assert.equal(lib.archiveStatus({ outcome: 'rejected' }).label, api.STATUS_LABELS.rejected);
  assert.equal(lib.studyYearLabel('2nd year, Bachelor'), 'Bachelor, 2nd year');
  assert.equal(lib.studyYearLabel('1st year, Master'), 'Master, 1st year');
  assert.equal(lib.studyYearLabel('3rd year'), '3rd year');
  assert.equal(lib.studyYearLabel('Exchange student'), 'Exchange student');
  assert.equal(lib.studyYearLabel('2nd year, Bachelor'), api.ACADEMIC_YEAR_LABELS.bachelor_2);
  assert.equal(lib.archiveFileName('Niccolò De Rossi', 'cv', 'PDF'), 'CV_Niccolo_De_Rossi.pdf');
  assert.equal(lib.archiveFileName('Sample Person', 'answer', 'pdf'), 'WA_Sample_Person.pdf');
  assert.equal(lib.archiveFileName('Sample Person', 'cover_letter', 'pdf'), 'CL_Sample_Person.pdf');
  assert.equal(lib.roundName('2024-fall'), 'Fall 2024');
  assert.match(lib.registerLine({ register_check: 'joined_later', register_semester: '2025-spring', round_label: 'Fall 2024' }), /Spring 2025/);
  assert.equal(lib.registerLine({ register_check: null, round_label: 'Fall 2024' }), null);
});

test('the window is the candidate\'s: details, outcome and register side by side, documents in two panes', () => {
  const win = read(WINDOW);
  assert.match(win, /className="max-h-\[94vh\] w-\[96vw\] max-w-\[96vw\] overflow-y-auto font-body"/);
  assert.match(win, /<div className="grid grid-cols-1 gap-6 xl:grid-cols-3">/);
  assert.match(win, /import \{ Info \} from '@\/components\/admin\/recruiting\/CandidateProfile';/);
  assert.match(win, /import \{ ControlCard \} from '@\/components\/admin\/recruiting\/CandidateStatusControl';/);
  // Step 126b: every document kept, the CVs in the middle and the others on the right, each pane titled by its kind.
  assert.match(win, /title=\{PANE_TITLES\.cv\}/);
  assert.match(win, /const PANE_TITLES: Record<ArchiveFileKind, string> = \{ cv: 'CV preview', answer: 'Submitted work preview', cover_letter: 'Cover letter preview', email: 'Email preview' \};/);
  assert.match(win, /<iframe title=\{title\} src=\{url\} className="h-\[72vh\] w-full border border-separator" \/>/);
  assert.match(win, /a\.download = archiveFileName\(data\.entry\.full_name, f\.kind, extOf\(f\.file_name\), numberOf\(f\)\);/);
  assert.match(win, /\{moreOpen \? 'Hide extra details' : 'Show more details'\}/);
  assert.match(win, /<ControlCard label="Member register">/);
  assert.match(win, /\{data\.can_keep && e\.person_id && \(/, 'Not the same person, for the keepers');
  assert.match(win, /data-archive-corrections/);
  // Step 126: the code opens the person file when the application is linked to its person.
  assert.match(win, /\{data\.show_code && e\.applicant_code && \(data\.can_keep && e\.person_id \? \(/);
  assert.match(win, /: <Info label="Code" value=\{e\.applicant_code\} \/>\)\}/);
  // Candidates Screening: no button to the page, the code for the code roles.
  const screening = read('src/components/admin/CandidatesManagement.tsx');
  assert.doesNotMatch(screening, /data-earlier-rounds|Earlier rounds<\/Link>/);
  // Step 126: the register shows neither the code nor the email address under the name; the window does.
  assert.doesNotMatch(screening, /data-applicant-code/);
  assert.match(screening, /<ArchiveEntryDialog id=\{archiveOpen\}/, 'a candidate\'s earlier application still opens over their window');
  assert.match(read('src/components/admin/recruiting/CandidateProfile.tsx'), /\{app\.applicant_code && <Info label="Code" value=\{app\.applicant_code\} \/>\}/);
});

test('import: one folder per part, the manifest found in any, then the check against the register', async () => {
  const lib = await load(LIB, 'lib-import');
  // Since Step 125c every part carries the manifest: any folder can start.
  assert.match(lib.NO_MANIFEST, /choose the folder of any part/);
  const manifest = JSON.stringify({
    kind: 'mims-application-archive', version: 1, edition: '125c', parts: 2, rounds: [], totals: { applications: 1, files: 2, bytes: 2 },
    applications: [{ import_key: '2024-fall:form:abcd1234', round: '2024-fall', round_label: 'Fall 2024', email: null, bocconi_id: null, outcome: null,
      files: [{ id: 'f0001', kind: 'cv', path: 'files/2024-fall/f0001.pdf', name: 'cv.pdf', bytes: 1, sha256: 'a'.repeat(64), part: 1 },
        { id: 'f0002', kind: 'answer', path: 'files/2024-fall/f0002.pdf', name: 'a.pdf', bytes: 1, sha256: 'b'.repeat(64), part: 2 }] }],
  });
  await assert.rejects(lib.readPackage([new File(['x'], 'f0002.pdf')]), (e) => e.message === lib.NO_MANIFEST);
  const part2 = [new File([manifest], 'manifest.json'), new File(['x'], 'f0002.pdf')];
  const part1 = [new File([manifest], 'manifest.json'), new File(['x'], 'f0001.pdf')];
  const one = await lib.readPackage(part1);
  assert.deepEqual(one.missing, ['f0002.pdf']);
  assert.deepEqual(one.partsChosen, [1]);
  assert.deepEqual((await lib.readPackage(part2)).partsChosen, [2], 'the second part alone is read too');
  const both = await lib.readPackage([...part2, ...part1]);
  assert.deepEqual(both.missing, []);
  assert.equal(both.found.size, 2);
  assert.equal(lib.planHasWork({ entries_new: 0, files_new: 0, names_corrected: 2 }), true);
  assert.equal(lib.planHasWork({ entries_new: 0, files_new: 0, names_corrected: 0 }), false);
  const src = read(LIB);
  assert.match(src, /try \{ total\.check = await reconcileArchive\(session\); \} catch \{ total\.check = null; \}/);
  assert.match(src, /try \{ total\.removed = \(await tidyArchive\(session\)\)\.removed \?\? 0; \} catch \{ total\.removed = 0; \}/);
  const imp = read(IMPORT);
  assert.match(imp, /const all = \[\.\.\.chosen, \.\.\.Array\.from\(files\)\];/, 'every folder chosen is read together');
  assert.match(imp, /Add another folder/);
  assert.match(imp, /data-import-check/);
});

// ── The migration ───────────────────────────────────────────────────
test('migration: safe twice, closed to the browser, no personal data, deletes nothing', () => {
  const sql = read(MIGRATION);
  assert.doesNotMatch(sql, /\bDELETE\s+FROM\b/i);
  assert.doesNotMatch(sql, /\bDROP\s+TABLE\b/i);
  assert.doesNotMatch(sql, /@(studbocconi|unibocconi|gmail)\./i, 'no address in the file');
  for (const t of ['applicant_codes', 'application_archive_corrections']) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${t}`));
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY;`));
    assert.match(sql, new RegExp(`REVOKE ALL ON public\\.${t} FROM PUBLIC, anon, authenticated;`));
  }
  for (const fn of [...sql.matchAll(/CREATE OR REPLACE FUNCTION (public\.[a-z_]+)\(([^)]*)\)/g)]) {
    const name = fn[1];
    if (name === 'public.name_key_orders' || name === 'public.applicant_code_first_seen') continue;
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION ${name.replace('.', '\\.')}\\(`), `${name} is taken away from the browser`);
  }
  assert.match(sql, /INSERT INTO public\.people \(code, first_name, surname, name_key\)\s*VALUES \(v_code, m\.first_name, m\.surname, ''\)/, 'only a joining member becomes a person');
  assert.equal((sql.match(/INSERT INTO public\.people/g) ?? []).length, 1);
  assert.match(sql, /AND NOT EXISTS \(SELECT 1 FROM public\.roster_entries e0\s*\n\s*WHERE e0\.person_id = pp\.id AND public\.semester_ordinal\(e0\.semester_key\) < v_round\)/, 'a name links only someone who joined in that round');
});

test('migration on a database: codes, the check, the evidence and Not the same person', { skip: !PG && 'MIMS_PG not set' }, () => {
  psqlLocked(['-q', '-f', join(ROOT, MIGRATION)]);
  psqlLocked(['-q', '-f', join(ROOT, MIGRATION)]);
  const out = psqlLocked(['-At', '-q'], `
BEGIN;
SET LOCAL client_min_messages = warning;
-- Three people of the register, made up for the test, on rosters of 2031 and 2030.
INSERT INTO people (code, first_name, surname, name_key) VALUES ('', 'Quirina', 'Vantablack', ''), ('', 'Oswin', 'Zelterman', ''), ('', 'Ilaria', 'Pemberton', '');
INSERT INTO roster_entries (person_id, semester_key, role_label, division_key)
SELECT p.id, v.s, 'Analyst', v.d FROM people p JOIN (VALUES
  ('Vantablack', '2031-fall', 'quant'), ('Vantablack', '2032-spring', 'quant'),
  ('Zelterman', '2030-spring', 'macro'), ('Zelterman', '2031-fall', 'macro'),
  ('Pemberton', '2031-fall', 'equity')) v(n, s, d) ON p.surname = v.n;
INSERT INTO application_archive (import_key, round_key, round_label, full_name, outcome, preferences, keep_until, email, bocconi_id, source) VALUES
  ('t:a1', '2031-fall', 'Fall 2031', 'Vantablack Quirina', 'rejected', '{quant}', '2036-01-15', NULL, NULL, 'form'),
  ('t:a2', '2031-fall', 'Fall 2031', 'Oswin Zelterman', 'rejected', '{macro}', '2036-01-15', NULL, NULL, 'form'),
  ('t:a3', '2031-fall', 'Fall 2031', 'Pemberton', NULL, '{equity}', '2036-01-15', NULL, NULL, 'referral'),
  ('t:a4', '2031-fall', 'Fall 2031', 'Nobody Atall', 'accepted', '{equity}', '2036-01-15', NULL, NULL, 'form'),
  ('t:a5', '2031-spring', 'Spring 2031', 'Tess Qwerty', 'rejected', '{macro}', '2035-08-15', 'QA.Applicant@example.org', NULL, 'form'),
  ('t:a6', '2032-spring', 'Spring 2032', 'Tess Qwerty', NULL, '{macro}', '2036-08-15', 'qa.applicant@example.org', NULL, 'form'),
  ('t:a7', '2031-fall', 'Fall 2031', 'Una Duetre', 'rejected', '{equity}', '2036-01-15', 'qa.two@example.org', '3109876', 'form');
SELECT public.applicant_codes_assign();
INSERT INTO applications (semester_label, first_name, surname, bocconi_id, email, phone, degree_course, academic_year, first_choice)
VALUES ('Fall 2032', 'Una', 'Duetre', '3109876', 'qa.other@example.org', '+39 1', 'BIEF', 'bachelor_2', 'equity');
SELECT 'CHECK same email, one code', (SELECT count(DISTINCT applicant_code) FROM application_archive WHERE import_key IN ('t:a5', 't:a6')) = 1;
SELECT 'CHECK a code of the system', (SELECT bool_and(applicant_code ~ '^P-[0-9A-HJKMNP-TV-Z]{6}$') FROM application_archive WHERE import_key LIKE 't:%');
SELECT 'CHECK a new application takes the code of its Bocconi ID', (SELECT c.code FROM applicant_codes c JOIN applications a ON a.id = c.application_id WHERE a.email = 'qa.other@example.org') = (SELECT applicant_code FROM application_archive WHERE import_key = 't:a7');
SELECT 'CHECK an applicant is never a person', NOT EXISTS (SELECT 1 FROM people WHERE surname IN ('Qwerty', 'Duetre', 'Atall'));
SELECT 'CHECK reconcile ' || public.application_archive_reconcile()::text, true;
SELECT 'CHECK a reversed name on that roster, joined then', (SELECT full_name = 'Quirina Vantablack' AND outcome = 'accepted' AND outcome_source = 'register' AND accepted_in = 'quant' AND register_check = 'joined'
  AND applicant_code = (SELECT code FROM people WHERE surname = 'Vantablack') FROM application_archive WHERE import_key = 't:a1');
SELECT 'CHECK three corrections kept, with their evidence', (SELECT count(*) = 3 AND bool_and(c.source = 'register' AND c.evidence <> '') FROM application_archive_corrections c JOIN application_archive x ON x.id = c.archive_id WHERE x.import_key = 't:a1');
SELECT 'CHECK a member already there never matches a namesake', (SELECT person_id IS NULL AND register_check IS NULL AND outcome = 'rejected' FROM application_archive WHERE import_key = 't:a2');
SELECT 'CHECK a referral by surname, in its division', (SELECT full_name = 'Ilaria Pemberton' AND register_check = 'joined' AND outcome = 'accepted' FROM application_archive WHERE import_key = 't:a3');
SELECT 'CHECK accepted but on no register', (SELECT register_check = 'not_found' AND outcome = 'accepted' FROM application_archive WHERE import_key = 't:a4');
SELECT 'CHECK reconcile again changes nothing', (public.application_archive_reconcile() ->> 'names')::int = 0 AND (SELECT count(*) FROM application_archive_corrections c JOIN application_archive x ON x.id = c.archive_id WHERE x.import_key LIKE 't:%') = 6;
INSERT INTO members (first_name, surname, email) VALUES ('Tess', 'Qwerty', 'qa.applicant@example.org');
SELECT 'CHECK a member who applied keeps the applicant code', (SELECT p.code FROM people p JOIN person_records r ON r.person_id = p.id AND r.record_type = 'member' JOIN members m ON m.id = r.record_id WHERE m.email = 'qa.applicant@example.org') = (SELECT applicant_code FROM application_archive WHERE import_key = 't:a5');
SELECT 'CHECK unlink ' || public.application_archive_unlink((SELECT id FROM application_archive WHERE import_key = 't:a1'), NULL)::text, true;
SELECT 'CHECK Not the same person puts every value back', (SELECT full_name = 'Vantablack Quirina' AND outcome = 'rejected' AND outcome_source = 'sheet' AND accepted_in IS NULL AND person_id IS NULL AND register_unlinked IS NOT NULL
  AND applicant_code <> (SELECT code FROM people WHERE surname = 'Vantablack') FROM application_archive WHERE import_key = 't:a1');
SELECT 'CHECK the corrections stay, marked as put back', (SELECT count(*) = 3 AND bool_and(undone_at IS NOT NULL) FROM application_archive_corrections c JOIN application_archive x ON x.id = c.archive_id WHERE x.import_key = 't:a1');
SELECT 'CHECK and the check never links them again', (SELECT (public.application_archive_reconcile() IS NOT NULL) AND person_id IS NULL AND full_name = 'Vantablack Quirina' FROM application_archive WHERE import_key = 't:a1');
ROLLBACK;
SELECT 'CHECK closed to the browser', NOT has_function_privilege('anon', 'public.application_archive_reconcile()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.application_archive_reconcile()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.application_archive_unlink(uuid, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.person_by_email(text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.applicant_codes_assign()', 'EXECUTE')
  AND NOT has_table_privilege('authenticated', 'public.applicant_codes', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.application_archive_corrections', 'SELECT');
SELECT 'CHECK row security on', (SELECT bool_and(relrowsecurity) FROM pg_class WHERE relname IN ('applicant_codes', 'application_archive_corrections'));
`);
  const checks = out.split('\n').filter((l) => l.startsWith('CHECK '));
  assert.ok(checks.length >= 18, out);
  for (const line of checks) assert.ok(line.endsWith('|t'), line);
});

// ── Words ───────────────────────────────────────────────────────────
test('help panel, manual, How To Use and AGENTS say what changed', async () => {
  const guide = await load('src/lib/workspace-guide.ts', 'guide');
  const entry = guide.GUIDE.find((g) => g.key === 'applications-archive');
  assert.equal(entry.label, 'Past rounds');
  for (const id of ['register', 'outcome', 'check', 'not-same', 'codes', 'notes', 'documents', 'import', 'deletion']) assert.ok(entry.topics.some((t) => t.id === id), id);
  assert.match(entry.warnings[0], /Only the President, the Vice President and the association account open this page/);
  const screening = guide.GUIDE.find((g) => g.key === 'applications-screening');
  assert.ok(screening.topics.some((t) => t.id === 'applicant-code'));
  assert.match(screening.topics.find((t) => t.id === 'applied-before').body, /Every role that opens this page, at view or edit, reads them there/);
  const manual = await load('src/lib/workspace-manual.ts', 'manual');
  assert.match(manual.PAGE_DETAIL['applications-archive'].detail.join(' '), /Check against the register/);
  const how = read('src/components/admin/HowToUse.tsx');
  assert.match(how, /'Past Rounds \(Step 125b\): /);
  const agents = read('AGENTS.md');
  assert.match(agents, /shown on Recruiting > Past Rounds \(`applications-archive`, slug `past-rounds`/);
  assert.match(agents, /`scripts\/step125b\.test\.mjs`/);
});

test('no em dash, and nothing written to the browser\'s storage, in what this step wrote', () => {
  for (const f of STEP_FILES) {
    const src = read(f);
    assert.ok(!src.includes(EM_DASH), f);
    if (f.startsWith('src/')) assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB/, f);
  }
  // Files written before this step: only the lines it added.
  for (const f of [APPS, 'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx']) {
    for (const l of read(f).split('\n').filter((x) => /Step 125b/.test(x))) assert.ok(!l.includes(EM_DASH), `${f}: ${l.slice(0, 60)}`);
  }
});
