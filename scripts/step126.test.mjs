// Step 126: Past Rounds steadier (no reload when the sign-in renews), one
// Re-app. mark and a Referral column laid out like Priority, no email
// address or code in the tables, what each past applicant attached, and
// the person file (applications, referral and documents in one record).
//
// Run: DIST=dist MIMS_PG="host=/tmp user=postgres dbname=..." node --test scripts/step126.test.mjs
// (the database part is skipped without MIMS_PG).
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
const CACHE = join(ROOT, 'node_modules', '.cache', 'step126-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  await build({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', logLevel: 'silent',
    alias: { '@': join(ROOT, 'src') }, packages: 'external', jsx: 'automatic',
    define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, VITE_SUPABASE_URL: 'https://example.supabase.co' }) },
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

const EM_DASH = String.fromCharCode(0x2014);
const MIGRATION = 'supabase/migrations/20270219090000_step126_archive_attached.sql';
const FN = 'supabase/functions/application-archive/index.ts';
const RULES = 'supabase/functions/_shared/application-archive.ts';
const LIB = 'src/lib/application-archive.ts';
const PAGE = 'src/components/admin/earlier-rounds/EarlierRounds.tsx';
const WINDOW = 'src/components/admin/earlier-rounds/ArchiveEntryDialog.tsx';
const IMPORT = 'src/components/admin/earlier-rounds/ArchiveImport.tsx';
const JOINING = 'src/components/admin/people/PersonJoining.tsx';
const RECORD = 'src/components/admin/PersonRecord.tsx';
const SCREENING = 'src/components/admin/CandidatesManagement.tsx';
const EARLIER = 'src/components/admin/recruiting/EarlierApplications.tsx';
const HOOK = 'src/hooks/use-latest-session.ts';
const AUTH = 'src/contexts/AuthContext.tsx';

/** Every dependency list of a hook in a file: `}, [a, b]);`. */
const depLists = (src) => [...src.matchAll(/\},\s*\[([^\]]*)\]\)/g)].map((m) => m[1].split(',').map((x) => x.trim()).filter(Boolean));

// ── 1. No reload when the sign-in renews ────────────────────────────
test('the same sign-in keeps the same session object; a page loads once per user', async () => {
  const { sameSession } = await load('src/lib/session-identity.ts', 'session');
  const s = (token, id) => ({ access_token: token, user: { id } });
  assert.equal(sameSession(s('t1', 'u1'), s('t1', 'u1')), true, 'the same token for the same user: nothing changes');
  assert.equal(sameSession(s('t1', 'u1'), s('t2', 'u1')), false, 'a renewed token is adopted (the page still loads per user)');
  assert.equal(sameSession(s('t1', 'u1'), s('t1', 'u2')), false);
  assert.equal(sameSession(null, s('t1', 'u1')), false);
  assert.equal(sameSession(s('t1', 'u1'), null), false);
  assert.equal(sameSession(null, null), false);

  const auth = read(AUTH);
  assert.match(auth, /const adoptSession = useCallback\(\(next: Session \| null\): boolean => \{\s*const prev = sessionRef\.current;\s*if \(sameSession\(prev, next\)\) return false;/);
  assert.equal((auth.match(/\bsetSession\(/g) ?? []).length, 1, 'the session is set in one place, adoptSession');
  assert.match(auth, /const changed = adoptSession\(currentSession\);/, 'an event that hands back the same sign-in changes nothing');
  assert.match(auth, /adoptSession\(existingSession\);/);

  const hook = read(HOOK);
  assert.match(hook, /sessionRef\.current = session;/, 'the newest token for every call');
  assert.match(hook, /userId: session\?\.user\?\.id \?\? null/);

  for (const f of [PAGE, WINDOW, IMPORT, JOINING]) {
    const src = read(f);
    assert.match(src, /useLatestSession\(\)/, f);
    assert.doesNotMatch(src, /\bconst \{[^}]*\bsession\b[^}]*\} = useAuth\(\)/, `${f}: no page keyed on the session object`);
    for (const deps of depLists(src)) assert.ok(!deps.includes('session'), `${f}: a hook that runs again on every new session object`);
  }
  assert.match(read(PAGE), /useEffect\(\(\) => \{ if \(userId\) void load\(\); \}, \[load, userId\]\);/);
  assert.match(read(PAGE), /const r = await listArchive\(sessionRef\.current\);/);
  assert.match(read(LIB), /export type SessionSource = Session \| null \| \(\(\) => Session \| null\);/);
});

// ── 2. Re-app. and Referral, laid out like Priority ─────────────────
test('one Re-app. mark for another round, earlier or later, beside Priority; Referral beside it in Past Rounds', async () => {
  const api = await load('src/lib/applications-api.ts', 'api');
  const app = (o) => ({ earlier_ids: [], later_ids: [], archive_earlier: [], ...o });
  assert.equal(api.hasOtherApplications(app({})), false);
  assert.equal(api.hasOtherApplications(app({ earlier_ids: ['a'] })), true, 'earlier');
  assert.equal(api.hasOtherApplications(app({ later_ids: ['b'] })), true, 'later: the same mark');
  assert.equal(api.hasOtherApplications(app({ archive_earlier: [{ id: 'x' }] })), true, 'a past round');
  assert.equal(api.hasOtherApplications({ earlier_ids: undefined, later_ids: undefined, archive_earlier: undefined }), false);

  const screening = read(SCREENING);
  // The column sits right after Priority, laid out like it, with its own filter and a (?).
  const priority = screening.indexOf('label="Priority"');
  const reapp = screening.indexOf('<ColumnFilter label="Re-app." options={repeatOptions}');
  assert.ok(priority > 0 && reapp > priority, 'Re-app. after Priority');
  assert.match(screening, /<th className="px-2 py-2 font-normal text-center w-px whitespace-nowrap">\s*<span className="inline-flex items-center gap-1\.5">\s*<ColumnFilter label="Re-app\." options=\{repeatOptions\} selected=\{repeatFilter\} onChange=\{setRepeatFilter\} \/>\s*<HelpDot page="applications-screening" topic="applied-before" \/>/);
  assert.match(screening, /<td className="px-2 py-2 text-center w-px"><RepeatMark app=\{a\} apps=\{apps\} \/><\/td>/);
  assert.match(screening, /\{ key: 'repeat', label: 'Re-app\.'/, 'the phone\'s filters too');
  assert.doesNotMatch(screening, /AppliedBeforeMark|data-applied-before|data-applicant-code/);
  assert.doesNotMatch(screening, /'Applied before'|'Applied again'/);

  const earlier = read(EARLIER);
  assert.match(earlier, /export function RepeatMark\(/);
  assert.match(earlier, /if \(!hasOtherApplications\(app\)\) return <span className="sr-only">Only this application<\/span>;/);
  assert.match(earlier, /<History className="h-\[1\.05rem\] w-\[1\.05rem\] shrink-0 text-accent" aria-hidden="true" \/>/);
  assert.match(earlier, /<ControlCard label="Other applications">/);
  assert.doesNotMatch(earlier, /label=\{before \? 'Applied before' : 'Applied again'\}/);

  const page = read(PAGE);
  const heads = [...page.matchAll(/<th[^>]*>([^<]*(?:<ColumnFilter label="([^"]+)")?)/g)].map((m) => m[2] ?? m[1].trim()).filter(Boolean);
  assert.deepEqual(heads, ['Name', 'In', 'Re-app.', 'Referral', 'First choice', 'Year', 'Programme', 'Status', 'Actions']);
  assert.match(page, /<td className="w-px px-2 py-2 text-center"><RepeatMark e=\{e\} \/><\/td>/);
  assert.match(page, /<td className="w-px px-2 py-2 text-center"><ReferralMark e=\{e\} \/><\/td>/);
  assert.match(page, /\{ key: 'repeat', label: 'Re-app\.'/);
  assert.match(page, /\{ key: 'referral', label: 'Referral'/);
  assert.match(page, /data-referral-mark/);
  assert.doesNotMatch(page, /data-applicant-code/, 'no code in the table');
  // The name cell holds the name alone: no address under it.
  assert.doesNotMatch(page, /\{e\.email\}/);
});

// ── 3. What each applicant attached ─────────────────────────────────
test('what each applicant attached: read strictly, planned once, written only where it differs', async () => {
  const rules = await load(RULES, 'rules');
  assert.deepEqual([...rules.ARCHIVE_ATTACHED_STATES], ['kept', 'deleted', 'empty', 'pending']);
  assert.deepEqual(rules.readAttached({ cv: 'deleted', answer: 'kept', photo: 'kept', cover_letter: 'lost' }), { cv: 'deleted', answer: 'kept' }, 'unknown kinds and states are dropped');
  assert.equal(rules.readAttached(null), null);
  assert.equal(rules.readAttached(['cv']), null);
  assert.equal(rules.sameAttached({ cv: 'kept', answer: 'deleted' }, { answer: 'deleted', cv: 'kept' }), true, 'the order of the keys does not matter');
  assert.equal(rules.sameAttached({ cv: 'kept' }, { cv: 'deleted' }), false);
  assert.equal(rules.sameAttached(null, null), true);
  assert.equal(rules.sameAttached({ cv: 'kept' }, null), false);

  const raw = (key, attached, files = []) => ({ import_key: key, round: key.split(':')[0], full_name: 'Sample Person', source: key.split(':')[1], files, ...(attached === undefined ? {} : { attached }) });
  const entry = (k, a) => { const r = rules.readArchiveEntry(raw(k, a)); assert.ok('entry' in r, JSON.stringify(r)); return r.entry; };
  const a = entry('2023-fall:form:aaaa1111', { cv: 'deleted', answer: 'deleted' });
  const b = entry('2023-fall:form:bbbb2222', { cv: 'kept' });
  const c = entry('2024-fall:referral:cccc3333', undefined);
  assert.equal(c.attached, null, 'an older edition carries none');
  const facts = {
    existing: new Map([
      [a.import_key, { id: 'id-a', full_name: 'Sample Person', attached: null }],
      [b.import_key, { id: 'id-b', full_name: 'Sample Person', attached: { cv: 'kept' } }],
      [c.import_key, { id: 'id-c', full_name: 'Sample Person', attached: { cv: 'empty' } }],
    ]),
    recorded: [], deleted: new Set(), removed: new Set(), objects: new Map(), pathOf: new Map(),
  };
  const plan = rules.planImportChunk([a, b, c], facts);
  assert.deepEqual(plan.attach, [{ import_key: a.import_key, id: 'id-a', attached: { cv: 'deleted', answer: 'deleted' } }], 'only the application whose record differs; none for a package that says nothing');
  assert.equal(plan.insert.length, 0);
  // The same group run again, once written, decides nothing new.
  const again = rules.planImportChunk([a, b, c], { ...facts, existing: new Map([...facts.existing].map(([k, v]) => [k, k === a.import_key ? { ...v, attached: a.attached } : v])) });
  assert.deepEqual(again.attach, []);
  // A new application carries it in its own row.
  const fresh = rules.planImportChunk([a], { ...facts, existing: new Map() });
  assert.equal(fresh.insert[0].attached.cv, 'deleted');
  // The plan's figure, from the keys alone.
  const summary = rules.summarisePackage(
    [a, b, c].map((e) => ({ key: e.import_key, round: e.round_key, files: [], attached: e.attached })),
    { kept: new Map([[a.import_key, []], [b.import_key, []], [c.import_key, []]]), deleted: new Set(), removed: new Set(), attachedOf: new Map([[a.import_key, null], [b.import_key, { cv: 'kept' }], [c.import_key, { cv: 'empty' }]]) },
  );
  assert.equal(summary.attached_new, 1);
  const before = rules.summarisePackage([{ key: a.import_key, round: '2023-fall', files: [], attached: a.attached }], { kept: new Map([[a.import_key, []]]), deleted: new Set(), removed: new Set() });
  assert.equal(before.attached_new, 1, 'before the migration nothing is recorded, so the package would write it');

  // The words the window uses.
  const lib = await load(LIB, 'lib');
  assert.equal(lib.attachedLine('cv', 'deleted'), 'CV attached to the form, but the file no longer exists: it was deleted from the Society\'s Google Drive before the import.');
  assert.equal(lib.attachedLine('answer', 'empty'), 'Written answer attached to the form, but the file uploaded was empty.');
  assert.equal(lib.attachedLine('cover_letter', 'pending'), 'Cover letter attached to the form, still to be imported.');
  assert.equal(lib.attachedLine('cv', 'kept'), null);
  assert.equal(lib.attachedLine('cv', undefined), null);

  const fn = read(FN);
  assert.match(fn, /const \{ data: n, error: atErr \} = await supabase\.rpc\('application_archive_set_attached', \{/);
  assert.match(fn, /\.\.\.\(hasAttached && e\.attached \? \{ attached: e\.attached \} : \{\}\),/, 'a new row carries it, once the column exists');
  assert.match(fn, /function noAttachedColumn\(e: any\): boolean \{/, 'before the migration the import runs as before');
  const win = read(WINDOW);
  assert.match(win, /data-attached-flags/);
  assert.match(win, /if \(data\?\.files\.some\(\(f\) => f\.kind === k\)\) return \[\];/, 'nothing said where the archive holds the document');
  assert.match(read(IMPORT), /data-attached-line/);
});

// ── 4. The person file ──────────────────────────────────────────────
test('the person file: every application of one person, never by a name, Not the same person left out', async () => {
  const rules = await load(RULES, 'rules-person');
  const P = 'p-1';
  const facts = { personId: P, code: 'P-7K3Q9X', emails: new Set(['giulia@example.org']), accounts: new Set(['acc-1']), codeApps: new Set(['w-code']) };
  const arch = (id, o) => ({ id, round_key: '2024-fall', round_label: 'Fall 2024', source: 'form', referred_by: null, preferences: ['quant'], stage: null, outcome: null, outcome_source: null, accepted_in: null, attached: null, email: null, person_id: null, applicant_code: null, register_unlinked: null, ...o });
  const archive = [
    arch('a-link', { round_key: '2024-spring', round_label: 'Spring 2024', person_id: P, outcome: 'accepted', outcome_source: 'register' }),
    arch('a-code', { round_key: '2023-fall', round_label: 'Fall 2023', source: 'referral', referred_by: ' Paolo Verdi ', applicant_code: 'P-7K3Q9X', attached: { cv: 'deleted', photo: 'kept' } }),
    arch('a-mail', { email: '  Giulia@Example.org ' }),
    arch('a-name', { email: 'someone.else@example.org' }),
    arch('a-unlinked', { email: 'giulia@example.org', applicant_code: 'P-7K3Q9X', person_id: P, register_unlinked: P }),
    arch('a-other-unlinked', { email: 'giulia@example.org', register_unlinked: 'p-2' }),
  ];
  assert.equal(rules.isPersonsArchive(archive[3], facts), false, 'a name alone never links');
  assert.equal(rules.isPersonsArchive(archive[4], facts), false, 'Not the same person stays apart, whatever it shares');
  assert.equal(rules.isPersonsArchive(archive[5], facts), true, 'kept apart from another person only');
  assert.equal(rules.isPersonsArchive(archive[0], { ...facts, code: null, emails: new Set() }), true, 'the check\'s link');
  assert.equal(rules.isPersonsArchive(arch('x', { applicant_code: 'P-7K3Q9X' }), { ...facts, code: null }), false, 'no code, no match by code');
  const web = (id, o) => ({ id, created_at: '2026-09-10T10:00:00Z', email: null, user_id: null, status: 'under_review', first_choice: 'quant', second_choice: null, offer_division: null, cv_path: 'cv.pdf', answer_path: null, round_key: '2026-fall', round: 'Fall 2026', ...o });
  const website = [web('w-code'), web('w-acc', { user_id: 'acc-1', created_at: '2026-09-11T10:00:00Z' }), web('w-mail', { email: 'GIULIA@example.org', created_at: '2026-09-12T10:00:00Z' }), web('w-none', { email: 'x@example.org' })];
  const files = [{ id: 'f1', archive_id: 'a-link', kind: 'cv', file_name: 'cv.pdf', content_type: 'application/pdf' }, { id: 'f9', archive_id: 'a-name', kind: 'cv', file_name: 'x.pdf' }];
  const out = rules.personFile(archive, files, website, facts);
  assert.deepEqual(out.applications.map((a) => a.id), ['a-code', 'a-link', 'a-mail', 'a-other-unlinked', 'w-code', 'w-acc', 'w-mail'], 'oldest first; the past rounds before the website within a round');
  assert.deepEqual(out.referred_by, ['Paolo Verdi']);
  const code = out.applications.find((a) => a.id === 'a-code');
  assert.deepEqual(code.attached, { cv: 'deleted' }, 'read strictly');
  assert.deepEqual(out.applications.find((a) => a.id === 'a-link').documents, [{ kind: 'cv', file_id: 'f1', file_name: 'cv.pdf', content_type: 'application/pdf' }]);
  assert.deepEqual(out.applications.find((a) => a.id === 'w-code').documents, [{ kind: 'cv' }], 'a website document is named by its kind; its link is signed when opened');
  assert.ok(!out.applications.some((a) => a.documents.some((d) => d.file_id === 'f9')), 'documents only of the person\'s applications');
  assert.ok(!JSON.stringify(out).includes('someone.else@example.org'), 'nobody else\'s address');
  assert.ok(!out.applications.some((a) => 'email' in a), 'no address in the answer');

  const fn = read(FN);
  assert.match(fn, /\['list', 'person', 'plan', 'upload-urls', 'import', 'reconcile', 'unlink', 'tidy', 'delete', 'remove-file'\]\.includes\(action\) && !canKeep/, 'the keepers\' only');
  assert.match(fn, /const \{ data: addr, error: aErr \} = await supabase\.rpc\('member_email_addresses', \{ p_member_ids: memberIds \}\);/, 'an address two members share counts for neither');
  assert.match(fn, /return json\(personFile\(mine, files, website, facts\)\);/);
  assert.doesNotMatch(fn.slice(fn.indexOf("if (action === 'person')"), fn.indexOf('// ── file-url')), /full_name|first_name|surname/, 'never a name');
  const reg = await load('supabase/functions/_shared/activity-registry.ts', 'registry');
  assert.ok(reg.READS['application-archive'].includes('person'), 'a read: nothing recorded, nothing written');

  const lib = await load(LIB, 'lib-person');
  assert.equal(lib.appliedLine(0), 'No application found');
  assert.equal(lib.appliedLine(1), 'Applied once');
  assert.equal(lib.appliedLine(2), 'Applied twice');
  assert.equal(lib.appliedLine(3), 'Applied 3 times');
  assert.match(read(LIB), /export async function personApplications\(session: SessionSource, personId: string\)/);

  const record = read(RECORD);
  assert.match(record, /const seesApplications = canView\('applications-archive'\);/, 'for the readers of Past Rounds only');
  assert.match(record, /\{seesApplications && <PersonJoining personId=\{record\.person_id\} \/>\}/);
  const order = ['{seesApplications && <PersonJoining', '>Career in Minerva</h3>', 'Reports <span className="font-body', "'After Minerva' : 'Profile'"].map((t) => record.indexOf(t));
  assert.ok(order.every((i, n) => i > 0 && (n === 0 || i > order[n - 1])), `the path in order: ${order}`);
  assert.match(record, /<dt className="text-muted-foreground">Company now<\/dt><dd data-company-now>\{a\.company\}<\/dd>/);
  const joining = read(JOINING);
  assert.match(joining, /data-person-joining/);
  assert.match(joining, /Referred by \{names\(data\.referred_by\)\}/);
  assert.match(joining, /const tab = window\.open\('about:blank', '_blank'\);/, 'the tab opens inside the click');
  assert.match(joining, /signDocumentUrl\(sessionRef\.current, a\.id, d\.kind, 'preview'\)/);
  assert.match(joining, /archiveFileUrl\(sessionRef\.current, d\.file_id, 'view'\)/);
  // Past Rounds opens it, above the window.
  const win = read(WINDOW);
  assert.match(win, /data-open-person-file/);
  assert.match(win, /data-open-person-code/);
  assert.match(win, /<PersonRecordDialog target=\{personOf\} onClose=\{\(\) => setPersonOf\(null\)\} \/>/);
  assert.match(win, /setPersonOf\(\{ kind: 'person', id: e\.person_id as string, name: e\.full_name \}\)/);
  // The page that only the keepers open can never be granted to another role.
  const ra = read('src/lib/access/role-access.ts');
  assert.match(ra, /'applications-archive': 'Recruiting > Past Rounds',/);
  const matrix = await load('src/lib/access/matrix.ts', 'matrix');
  const keepers = matrix.SPECIAL_RULES.find((s) => s.rule === 'archive_keepers');
  assert.deepEqual(keepers.roles, ['president', 'vice_president']);
  assert.match(keepers.label, /Since Step 126 they also read, in a person's record/);
});

// ── 5. The database ─────────────────────────────────────────────────
test('the migration: safe to run twice, a new column only, its function the server\'s alone', { skip: !PG && 'MIMS_PG not set' }, () => {
  const sql = read(MIGRATION);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS attached jsonb;/);
  assert.match(sql, /EXCEPTION WHEN duplicate_object THEN NULL;/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS application_archive_person_idx/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.application_archive_set_attached\(jsonb\) FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.application_archive_set_attached\(jsonb\) TO service_role;/);
  assert.doesNotMatch(sql, /\b(DELETE|TRUNCATE|DROP TABLE)\b/i);
  assert.doesNotMatch(sql, /@[a-z0-9-]+\.[a-z]{2,}/i, 'no address of anybody');
  psql(['-q'], sql);
  psql(['-q'], sql);
  const key = `2023-fall:form:test${Date.now().toString(36).slice(-6)}`;
  try {
    psql(['-q'], `INSERT INTO application_archive (import_key, round_key, round_label, full_name, keep_until, source, outcome) VALUES ('${key}', '2023-fall', 'Fall 2023', 'Sample Person', '2028-01-15', 'form', 'rejected');`);
    const id = psql(['-At'], `SELECT id FROM application_archive WHERE import_key = '${key}'`).trim();
    assert.throws(() => psql(['-q'], `UPDATE application_archive SET attached = '"cv"' WHERE id = '${id}'`), /check constraint/, 'an object or nothing');
    const set = (rows) => psql(['-At'], `SELECT public.application_archive_set_attached('${JSON.stringify(rows)}'::jsonb)`).trim();
    assert.equal(set([{ id, attached: { cv: 'deleted', answer: 'deleted' } }]), '1');
    assert.equal(set([{ id, attached: { cv: 'deleted', answer: 'deleted' } }]), '0', 'the same record again changes nothing');
    assert.equal(set([{ id, attached: 'cv' }]), '0', 'a value that is not an object is ignored');
    assert.equal(set([]), '0');
    const row = psql(['-At'], `SELECT attached::text || '|' || outcome || '|' || full_name FROM application_archive WHERE id = '${id}'`).trim();
    assert.equal(row, '{"cv": "deleted", "answer": "deleted"}|rejected|Sample Person', 'nothing else touched');
    for (const role of ['anon', 'authenticated']) {
      const can = psql(['-At'], `SELECT has_function_privilege('${role}', 'public.application_archive_set_attached(jsonb)', 'EXECUTE')`).trim();
      assert.equal(can, 'f', role);
    }
    assert.equal(psql(['-At'], "SELECT has_function_privilege('service_role', 'public.application_archive_set_attached(jsonb)', 'EXECUTE')").trim(), 't');
    assert.equal(psql(['-At'], "SELECT count(*) FROM pg_indexes WHERE indexname = 'application_archive_person_idx'").trim(), '1');
  } finally {
    psql(['-q'], `DELETE FROM application_archive WHERE import_key = '${key}';`);
  }
});

// ── 6. Words ────────────────────────────────────────────────────────
test('help panel, manual, How To Use, the access matrix and AGENTS say it; no em dash; nothing in the browser\'s storage', async () => {
  const guide = await load('src/lib/workspace-guide.ts', 'guide');
  const past = guide.GUIDE.find((g) => g.key === 'applications-archive');
  for (const id of ['register', 'marks', 'attached', 'person-file', 'codes']) assert.ok(past.topics.some((t) => t.id === id), id);
  assert.match(past.topics.find((t) => t.id === 'register').body, /no longer reads it again \(Step 126\)/);
  assert.match(past.topics.find((t) => t.id === 'person-file').body, /never by a name/);
  const screening = guide.GUIDE.find((g) => g.key === 'applications-screening');
  assert.equal(screening.topics.find((t) => t.id === 'applied-before').title, 'Re-app.');
  assert.match(screening.topics.find((t) => t.id === 'applicant-code').body, /since Step 126 the register shows neither the code nor the email address under the name/);
  for (const key of ['people-members', 'people-alumni', 'people-rosters']) {
    assert.match(guide.GUIDE.find((g) => g.key === key).topics.find((t) => t.id === 'record').body, /Joining Minerva/, key);
  }
  const manual = await load('src/lib/workspace-manual.ts', 'manual');
  assert.match(manual.PAGE_DETAIL['applications-archive'].detail.join(' '), /Step 126: the person file\./);
  assert.match(manual.PAGE_DETAIL['applications-screening'].detail.join(' '), /Step 126: Re-app\. replaced the Applied before and Applied again labels\./);
  assert.match(manual.PAGE_DETAIL['people-members'].detail.join(' '), /Step 126: the record reads as the person's path/);
  const how = read('src/components/admin/HowToUse.tsx');
  assert.match(how, /'The person file \(Step 126\): /);
  assert.match(how, /'Re-app\. and Referral \(Step 126\): /);
  assert.match(how, /'Past Rounds steadier \(Step 126\): /);
  const agents = read('AGENTS.md');
  assert.match(agents, /Load a workspace page's data once per signed-in user, never once per session object/);
  assert.match(agents, /Mark a candidate who applied in another round, earlier or later, in the past rounds or on the website, with one mark only, `RepeatMark`/);
  assert.match(agents, /`scripts\/step126\.test\.mjs`/);
  const files = [MIGRATION, FN, RULES, LIB, PAGE, WINDOW, IMPORT, JOINING, RECORD, SCREENING, EARLIER, HOOK, AUTH, 'src/lib/session-identity.ts', 'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx', 'AGENTS.md', 'scripts/step126.test.mjs'];
  for (const f of files) {
    const src = read(f);
    assert.ok(!src.includes(EM_DASH), `${f}: an em dash`);
  }
  // Two files carried one in an older comment: the words Step 126 added there have none.
  const matrix = await load('src/lib/access/matrix.ts', 'matrix-words');
  assert.ok(!matrix.SPECIAL_RULES.find((s) => s.rule === 'archive_keepers').label.includes(EM_DASH));
  const api = read('src/lib/applications-api.ts');
  const added = api.slice(api.indexOf('export function hasOtherApplications'), api.indexOf('export function hasOtherApplications') + 400);
  assert.ok(added.length > 100 && !added.includes(EM_DASH));
  for (const f of [PAGE, WINDOW, IMPORT, JOINING, RECORD, HOOK, 'src/lib/session-identity.ts']) {
    assert.doesNotMatch(read(f), /localStorage|sessionStorage|indexedDB/, f);
  }
});
