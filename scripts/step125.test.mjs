// =====================================================================
// Step 125: the ticket decks open clearly and scroll sideways by
// semester; the Privacy Policy's four years and the positive reading of
// an earlier application; the rounds before the website's form kept as
// Earlier rounds, linked into Candidates Screening.
//   node --test scripts/step125.test.mjs
//   MIMS_PG="host=/tmp user=postgres dbname=..." node --test scripts/step125.test.mjs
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
const CACHE = join(ROOT, 'node_modules', '.cache', 'step125-test');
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
const MIGRATION = 'supabase/migrations/20270129090000_step125_application_archive.sql';
const FN = 'supabase/functions/application-archive/index.ts';
const RULES = 'supabase/functions/_shared/application-archive.ts';
const STEP_FILES = [
  MIGRATION, FN, RULES,
  'src/lib/application-archive.ts',
  'src/components/admin/earlier-rounds/EarlierRounds.tsx',
  'src/components/admin/earlier-rounds/ArchiveEntryDialog.tsx',
  'src/components/admin/earlier-rounds/ArchiveImport.tsx',
  'src/components/admin/events/DeckRail.tsx',
];

// ── The decks ───────────────────────────────────────────────────────
test('decks: every fan is wide enough to read as a fan, and stays in its column', async () => {
  const t = await load('src/lib/tickets.ts', 'tickets');
  const RAD = Math.PI / 180;
  for (const width of [260, 300, 352, 432]) {
    const cardW = Math.round(Math.min(176, Math.max(132, width * 0.42)));
    const cardH = Math.round(cardW * 1.5);
    for (let n = 2; n <= t.DECK_SHOWN; n += 1) {
      const { angles, rest } = t.deckLayout(n, width, cardW, cardH);
      assert.equal(angles.length, n);
      assert.equal(rest.length, n);
      const span = angles[n - 1] - angles[0];
      // The reach of the column: the outer corner of a lifted card at the widest angle.
      const reach = (a) => Math.abs(Math.sin(a * RAD)) * (t.DECK_LIFT_SCALE * t.DECK_PIVOT * cardH + t.DECK_LIFT) + Math.cos(a * RAD) * (t.DECK_LIFT_SCALE * cardW) / 2;
      for (const a of [...angles, ...rest]) assert.ok(reach(a) <= width / 2 - t.DECK_MARGIN + 0.5, `width ${width}, ${n} cards, ${a} degrees`);
      if (width >= 352) assert.ok(span >= t.DECK_MIN_SPAN - 0.01, `width ${width}, ${n} cards open ${span} degrees`);
      // At rest the deck is already a little spread, so several tickets show.
      const restSpan = Math.max(...rest) - Math.min(...rest);
      assert.ok(restSpan >= 2, `rest of ${n} cards spans ${restSpan} degrees`);
      assert.ok(Math.max(...rest.map(Math.abs)) <= t.DECK_REST_MAX + 1, 'a resting card never leans far');
    }
  }
  assert.deepEqual(t.deckFan(1, 352, 148, 222), [0]);
});

test('decks: the resting fan, the lighter shadow and the sideways row of semesters', () => {
  const deck = read('src/components/admin/events/EventTicket.tsx');
  assert.match(deck, /const \{ angles, rest, top, height \} = deckLayout\(n, width, cardW, cardH\);/);
  assert.match(deck, /rotate\(\$\{rest\[n - 1 - i\] \?\? 0\}deg\)/);
  assert.match(deck, /ticket-deck__lift ticket-deck__shadow/);
  const css = read('src/index.css');
  const shadow = css.slice(css.indexOf('.ticket-deck__shadow {'), css.indexOf('.ticket-deck__shadow {') + 400);
  assert.match(shadow.replace(/\s+/g, ' '), /filter: drop-shadow\(0 1px 1\.5px hsl\(var\(--overlay\) \/ 0\.16\)\) drop-shadow\(0 6px 10px hsl\(var\(--overlay\) \/ 0\.07\)\);/);
  assert.doesNotMatch(shadow.slice(0, shadow.indexOf('}')), /box-shadow/, 'a filter, which the workspace\'s flat rule leaves alone');
  assert.match(css, /\.deck-rail \{ scrollbar-width: thin; overscroll-behavior-x: contain;/);
  const rail = read('src/components/admin/events/DeckRail.tsx');
  assert.match(rail, /el\.scrollBy\(\{ left: dir \* by, behavior: prefersLessMotion\(\) \? 'auto' : 'smooth' \}\)/);
  assert.doesNotMatch(rail, /scrollIntoView/);
  assert.match(rail, /aria-label="Later semesters"/);
  assert.match(rail, /aria-label="Earlier semesters"/);
  assert.match(rail, /Earlier semesters follow to the right\./);
  const page = read('src/components/admin/events/MyEvents.tsx');
  assert.match(page.replace(/\s+/g, ' '), /<DeckRail count=\{bySemester\.length\}/);
  assert.match(page, /data-deck-col/);
});

// ── The Privacy Policy ──────────────────────────────────────────────
test('Privacy Policy: four years after the round, and a positive sign that never decides', () => {
  const pp = read('src/pages/PrivacyPolicy.tsx').replace(/\s+/g, ' ');
  assert.match(pp, /lastUpdated="December (8th|10th|11th|12th), 2026"|lastUpdated: .December (8th|10th|11th|12th), 2026.|December (8th|10th|11th|12th), 2026/);
  assert.ok(pp.includes('Having applied before is read only as a positive sign of genuine commitment to the Society: an earlier outcome does not affect the outcome of your new application.'));
  assert.ok(pp.includes('is kept for four years after the end of its selection round'));
  assert.ok(pp.includes('the association received from Fall 2023, by online form or through a member&rsquo;s referral'));
  assert.ok(pp.includes('article 6(1)(f)'));
});

// ── The archive's rules ─────────────────────────────────────────────
test('archive rules: four years after the round, a round from its key', async () => {
  const r = await load(RULES, 'archive-rules');
  assert.equal(r.keepUntil('2023-fall'), '2028-01-15');
  assert.equal(r.keepUntil('2024-spring'), '2028-08-15');
  assert.equal(r.keepUntil('2026-spring'), '2030-08-15');
  assert.equal(r.keepUntil('2026-autumn'), null);
  assert.equal(r.roundLabelOf('2025-fall'), 'Fall 2025');
  assert.equal(r.roundLabelOf('Fall 2025'), null);
  assert.ok(r.isDue('2028-01-15', '2028-01-15'));
  assert.ok(!r.isDue('2028-01-15', '2028-01-14'));
});

test('archive rules: an entry is read field by field, and a bad one is refused', async () => {
  const r = await load(RULES, 'archive-rules-2');
  const sha = 'a'.repeat(64);
  const good = {
    import_key: '2024-fall:form:abcdef123456', round: '2024-fall', source: 'form', full_name: '  Sample   Person ',
    email: 'Sample@Example.org', bocconi_id: '3.012345', linkedin_url: 'https://www.linkedin.com/in/x', preferences: ['quant', 'nope', 'quant', 'macro'],
    stage: 'interviewed', outcome: 'rejected', accepted_in: null, operations_interest: true,
    notes: [
      { text: 'Translated note.', language: 'it', original: 'Nota.', edited: null, link: null },
      { text: 'A link.', link: 'javascript:alert(1)' },
      { text: '' },
    ],
    details: { submissions: 2, phone: '+39', surname_only: true },
    files: [{ kind: 'cv', name: 'cv.pdf', bytes: 1200, sha256: sha, ext: 'pdf' }, { kind: 'cv', name: 'copy.pdf', bytes: 1200, sha256: sha, ext: 'pdf' }],
  };
  const ok = r.readArchiveEntry(good);
  assert.ok('entry' in ok, JSON.stringify(ok));
  const e = ok.entry;
  assert.equal(e.full_name, 'Sample Person');
  assert.equal(e.email, 'sample@example.org');
  assert.equal(e.bocconi_id, '3012345');
  assert.equal(e.round_label, 'Fall 2024');
  assert.deepEqual(e.preferences, ['quant', 'macro']);
  assert.equal(e.notes.length, 2);
  assert.equal(e.notes[0].language, 'it');
  assert.equal(e.notes[1].link, null, 'only an https link is kept');
  assert.deepEqual(e.details, { submissions: 2, surname_only: true }, 'nothing outside the list, never a phone number');
  assert.equal(e.files.length, 1, 'the same file once');
  for (const [field, value] of [
    ['import_key', 'Fall 2024:form:x'], ['round', '2025-fall'], ['full_name', ' '], ['stage', 'offer'], ['outcome', 'joined'],
    ['accepted_in', 'media'], ['source', 'referral'],
  ]) {
    assert.ok('error' in r.readArchiveEntry({ ...good, [field]: value }), field);
  }
  for (const f of [{ kind: 'cv', name: 'x.exe', bytes: 10, sha256: sha, ext: 'exe' }, { kind: 'cv', name: 'x.pdf', bytes: 11 * 1024 * 1024, sha256: sha, ext: 'pdf' }, { kind: 'photo', name: 'x.pdf', bytes: 10, sha256: sha, ext: 'pdf' }, { kind: 'cv', name: 'x.pdf', bytes: 10, sha256: 'zz', ext: 'pdf' }]) {
    assert.ok('error' in r.readArchiveEntry({ ...good, files: [f] }), JSON.stringify(f));
  }
});

test('archive rules: the same person by email or Bocconi ID, never by a name', async () => {
  const r = await load(RULES, 'archive-rules-3');
  const a = (id, round, email, bocconi, outcome = 'rejected') => ({ id, email, bocconi_id: bocconi, round_key: round, round_label: r.roundLabelOf(round), source: 'form', preferences: ['quant'], stage: 'interviewed', outcome, outcome_source: 'sheet', accepted_in: null });
  const archive = [
    a('a1', '2024-fall', 'anna@example.org', null),
    a('a2', '2025-spring', 'anna.other@example.org', '3012345'),
    a('a3', '2025-fall', null, '3012345', 'accepted'),
    a('b1', '2025-fall', 'b@example.org', null),
  ];
  // Anna applies on the website with her first address and her Bocconi ID; a stranger shares her name only.
  const apps = [{ id: 'w1', email: 'ANNA@example.org', bocconi_id: '3012345' }, { id: 'w2', email: 'someone@example.org', bocconi_id: null, full_name: 'Anna' }];
  const m = r.archiveMatches(apps, archive);
  assert.deepEqual(m.get('w1').map((x) => x.id), ['a3', 'a2', 'a1'], 'newest first, linked through either key');
  assert.equal(m.get('w1')[0].round, 'Fall 2025');
  assert.equal(m.get('w2'), undefined);
  assert.deepEqual(r.archiveKeys({ email: ' X@Y.org ', bocconi_id: '30-12' }), ['e:x@y.org']);
  assert.equal(r.fileKeyOf('2024-fall:form:abc', 'f'.repeat(64)), `2024-fall:form:abc:${'f'.repeat(64)}`);
});

// ── The migration ───────────────────────────────────────────────────
test('migration: closed to the browser, a private bucket, no personal data, nothing deleted', () => {
  const sql = read(MIGRATION);
  for (const t of ['application_archive', 'application_archive_files']) {
    assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS public.${t} (`), t);
    assert.ok(sql.includes(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;`), t);
    assert.ok(sql.includes(`REVOKE ALL ON public.${t} FROM PUBLIC, anon, authenticated;`), t);
    assert.ok(sql.includes(`GRANT ALL ON public.${t} TO service_role;`), t);
  }
  assert.doesNotMatch(sql, /CREATE POLICY/i, 'no policy: the service role only');
  assert.match(sql, /VALUES \('application-archive', 'application-archive', false, 10485760,/);
  assert.match(sql, /ON CONFLICT \(id\) DO UPDATE\s+SET public = false/);
  assert.doesNotMatch(sql, /INSERT INTO public\.application_archive/i, 'no applicant data in a migration');
  assert.doesNotMatch(sql.replace(/--[^\n]*/g, ''), /\b(DROP TABLE|TRUNCATE|DELETE FROM|UPDATE public\.)/i);
  assert.match(sql, /import_key\s+text NOT NULL UNIQUE/);
  assert.match(sql, /file_key\s+text NOT NULL UNIQUE/);
  assert.match(sql, /REFERENCES public\.application_archive\(id\) ON DELETE CASCADE/);
});

test('migration on a database: twice, closed, checked, cascading', { skip: !PG && 'MIMS_PG not set' }, () => {
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  const out = psql(['-qAt'], `
BEGIN;
SELECT has_table_privilege('authenticated', 'public.application_archive', 'SELECT')::text || ',' || has_table_privilege('anon', 'public.application_archive_files', 'SELECT')::text;
SELECT public || ',' || file_size_limit FROM storage.buckets WHERE id = 'application-archive';
INSERT INTO public.application_archive (import_key, round_key, round_label, full_name, keep_until) VALUES ('2024-fall:form:test0001', '2024-fall', 'Fall 2024', 'Sample', '2029-01-15') RETURNING 'inserted';
INSERT INTO public.application_archive_files (archive_id, kind, file_key, storage_path, file_name, size_bytes, content_type)
  SELECT id, 'cv', 'k1', '2024-fall/x.pdf', 'x.pdf', 10, 'application/pdf' FROM public.application_archive WHERE import_key = '2024-fall:form:test0001' RETURNING 'file';
SAVEPOINT s;
DO $$ BEGIN
  BEGIN INSERT INTO public.application_archive (import_key, round_key, round_label, full_name, keep_until, stage) VALUES ('2024-fall:form:test0002', '2024-fall', 'Fall 2024', 'S', '2029-01-15', 'offer'); RAISE NOTICE 'stage accepted'; EXCEPTION WHEN check_violation THEN RAISE NOTICE 'stage refused'; END;
  BEGIN INSERT INTO public.application_archive (import_key, round_key, round_label, full_name, keep_until) VALUES ('2024-fall:form:test0003', '2024-autumn', 'Fall 2024', 'S', '2029-01-15'); EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
DELETE FROM public.application_archive WHERE import_key = '2024-fall:form:test0001';
SELECT 'files left ' || count(*) FROM public.application_archive_files WHERE file_key = 'k1';
SELECT 'bad round kept ' || count(*) FROM public.application_archive WHERE import_key = '2024-fall:form:test0003';
ROLLBACK;`);
  const lines = out.trim().split('\n');
  assert.equal(lines[0], 'false,false');
  assert.equal(lines[1], 'false,10485760');
  assert.ok(out.includes('files left 0'), out);
  assert.ok(out.includes('bad round kept 0'), out);
});

// ── The functions ───────────────────────────────────────────────────
test('application-archive: reviewers read a candidate\'s earlier applications; the President, the Vice President and the association account keep the page (Step 125b)', () => {
  const fn = read(FN);
  const lists = (src) => ['FULL_ACCESS', 'REVIEW_ROLES', 'JOINT_INTAKE_HEADS'].map((k) => src.match(new RegExp(`const ${k} = (\\[[^\\]]*\\]);`))?.[1]);
  assert.deepEqual(lists(fn), lists(read('supabase/functions/admin-applications/index.ts')), 'the same reviewers as Candidates Screening');
  assert.match(fn, /Deno\.serve\(audited\('application-archive'/);
  assert.match(fn, /const canKeep = isAdminEmail \|\| roleNames\.some\(\(r\) => \(ARCHIVE_KEEPER_ROLES as readonly string\[\]\)\.includes\(r\)\);/);
  // Step 126: the person file's applications are the keepers' too.
  assert.match(fn, /\['list', 'person', 'plan', 'upload-urls', 'import', 'reconcile', 'unlink', 'tidy', 'delete', 'remove-file'\]\.includes\(action\) && !canKeep/);
  assert.match(fn, /createSignedUrl\(file\.storage_path, 5 \* 60/);
  assert.match(fn, /createSignedUploadUrl\(path, \{ upsert: true \}\)/);
  assert.match(fn, /const read = readArchiveEntry\(raw\);/);
  // Since Step 125c the import is decided by the planner of the shared rules.
  // Step 126b: told whether the package is the newest edition, the only one that changes or removes.
  assert.match(fn, /const plan = planImportChunk\(entries, \{ existing, recorded, deleted, removed, objects, pathOf, latest \}\);/);
  assert.match(read(RULES), /if \(path && facts\.objects\.get\(path\) === f\.bytes\) \{\s*plan\.record\.push/, 'a document is recorded only once found uploaded at its size');
  assert.match(fn, /upsert\(fresh, \{ onConflict: 'import_key', ignoreDuplicates: true \}\)/, 'an import never overwrites');
  assert.match(fn, /semester_members/, 'an outcome the sheet lacks comes from the register, by email');
  assert.match(fn, /if \(!canKeep && !\(await linkedArchiveIds\(supabase\)\)\.has\(id\)\) return json\(\{ error: NOT_LINKED \}, 403\);/, 'a reviewer opens only a candidate\'s own');
  assert.doesNotMatch(fn, /from '\.\.\/(?!_shared\/)/, 'imports only from _shared');
  assert.match(read('supabase/config.toml'), /\[functions\.application-archive\]\s*\n\s*verify_jwt = false/, 'it checks the token itself, like admin-applications');
  const apps = read('supabase/functions/admin-applications/index.ts');
  assert.match(apps, /archived = archiveMatches\(data \|\| \[\], await readArchiveIdentities\(supabase\)\);/);
  assert.match(apps, /archive_earlier: archived\.get\(a\.id\) \?\? \[\],/);
  assert.match(apps, /notes: notes \|\| \[\], emails, lock, history, archive_history: archiveHistory,/);
});

test('Activity Log: every archive action recorded with its own sentence', async () => {
  const reg = await load('supabase/functions/_shared/activity-registry.ts', 'registry');
  // Step 126: person reads the person file's applications and writes nothing.
  assert.deepEqual(reg.READS['application-archive'], ['list', 'get', 'person', 'plan', 'upload-urls']);
  assert.equal(reg.verbFor('application-archive', 'file-url'), 'download');
  assert.equal(reg.verbFor('application-archive', 'import'), 'create');
  assert.equal(reg.verbFor('application-archive', 'delete'), 'delete');
  assert.equal(reg.verbFor('application-archive', 'remove-file'), 'delete');
  assert.deepEqual(reg.placeFor('application-archive', 'import'), { section: 'Recruiting', subsection: 'Past Rounds' });
  assert.ok(reg.CLIENT_STORAGE_UPLOADS['application-archive']);
  assert.equal(read('src/lib/activity-sentences.ts'), read('supabase/functions/_shared/activity-sentences.ts'));
  const s = await load('src/lib/activity-sentences.ts', 'sentences');
  for (const a of ['import', 'file-url', 'delete', 'remove-file']) assert.ok(s.hasSentence(`application-archive:${a}`), a);
  assert.equal(
    s.activitySentence({ fn: 'application-archive', action: 'file-url', verb: 'download', name: 'Sample Person', details: { document: 'cover_letter', mode: 'view', round: 'Fall 2024' } }),
    'Opened the cover letter of Sample Person, Fall 2024',
  );
  assert.equal(s.activitySentence({ fn: 'application-archive', action: 'delete', verb: 'delete', name: 'Sample Person', details: { round: 'Fall 2024' } }), 'Deleted the earlier application of \u201cSample Person\u201d');
});

// ── The workspace ───────────────────────────────────────────────────
test('workspace: Past Rounds is a page of the menu with its own rows (Step 125b)', async () => {
  const nav = read('src/lib/workspace-nav.ts');
  assert.match(nav, /\{ key: 'applications-archive', slug: 'past-rounds', label: 'Past Rounds', allowed: \(p\) => p\.can\('applications-archive'\) \}/);
  assert.match(nav, /\{ sectionKey: 'applications', slug: 'earlier-rounds', key: 'applications-archive' \}/);
  const ws = read('src/pages/MinervaWorkspace.tsx');
  assert.match(ws, /case 'applications-archive':\s*\/\/[^\n]*\n\s*return <EarlierRounds \/>;/);
  const matrix = await load('src/lib/access/matrix.ts', 'matrix');
  assert.equal(matrix.SHARED_RESOURCES['applications-archive'], undefined);
  const keepers = matrix.SPECIAL_RULES.find((s) => s.rule === 'archive_keepers');
  assert.deepEqual(keepers.roles, ['president', 'vice_president']);
  assert.equal(keepers.resource, 'applications-archive');
  const ra = read('src/lib/access/role-access.ts');
  assert.match(ra, /'applications-archive': 'Recruiting > Past Rounds',/);
  const mobile = await load('src/lib/mobile-policy.ts', 'mobile');
  assert.equal(mobile.mobilePolicyFor('applications-archive'), 'full');
  const page = read('src/components/admin/earlier-rounds/EarlierRounds.tsx');
  assert.match(page, /\{!isMobile && \(/, 'importing is a computer\'s');
  assert.match(page, /actions=\{canKeep \? <>/, 'for the keepers');
  assert.match(page, /RegisterPage|RegisterFrame/);
  assert.match(page, /RecordList/);
  const win = read('src/components/admin/earlier-rounds/ArchiveEntryDialog.tsx');
  assert.match(win, /useConfirm/);
  assert.match(win, /Translated from Italian/);
  assert.match(win, /Show the original/);
  assert.match(win, /Having applied before is read as a positive sign of genuine commitment to the Society\. An earlier outcome does not affect the outcome of a new application\./);
  const imp = read('src/lib/application-archive.ts');
  // Step 126b: every manifest of the folders chosen is checked, the newest edition speaking for the package.
  assert.match(imp, /read\?\.kind !== 'mims-application-archive' \|\| read\.version !== 1/);
  assert.match(imp, /\(await sha256Of\(d\.local\)\) !== d\.file\.sha256/, 'every document checked against its checksum');
});

test('Candidates Screening: the Re-app. mark counts the earlier rounds, each one press away', () => {
  const card = read('src/components/admin/recruiting/EarlierApplications.tsx');
  // Step 126: the mark (Re-app.) names the past rounds as well as the website's.
  assert.match(card, /\.\.\.\(app\.archive_earlier \?\? \[\]\)\.map\(archiveSaid\),/);
  assert.match(read('src/lib/applications-api.ts'), /\(app\.archive_earlier\?\.length \?\? 0\)/);
  assert.match(card, /data-archive-application/);
  assert.match(card, /Applying again is read as a positive sign of genuine commitment; an earlier outcome does not affect this one\./);
  const screening = read('src/components/admin/CandidatesManagement.tsx');
  // Step 125b: no button to the page; the page is the President's and the Vice President's.
  assert.doesNotMatch(screening, /data-earlier-rounds/);
  assert.match(screening, /archive=\{detail\.archive_history\}/);
  assert.match(screening, /onOpenArchive=\{setArchiveOpen\}/);
  assert.match(screening, /<ArchiveEntryDialog id=\{archiveOpen\}/);
  // The candidate window itself is drawn exactly as before.
  assert.ok(screening.includes('<DialogContent ref={detailPaneRef} className="max-w-[96vw] w-[96vw] max-h-[94vh] overflow-y-auto">'));
});

test('help panel, manual, How To Use and AGENTS say what changed', async () => {
  const guide = await load('src/lib/workspace-guide.ts', 'guide');
  const entry = guide.GUIDE.find((g) => g.key === 'applications-archive');
  assert.ok(entry, 'a help entry for Past Rounds');
  for (const id of ['register', 'outcome', 'notes', 'documents', 'import', 'deletion']) assert.ok(entry.topics.some((t) => t.id === id), id);
  const keys = read('src/lib/workspace-guide-keys.ts');
  assert.match(keys, /'applications-archive'/);
  const before = guide.GUIDE.find((g) => g.key === 'applications-screening').topics.find((t) => t.id === 'applied-before');
  assert.match(before.body, /SINCE STEP 125 THE ROUNDS BEFORE THE WEBSITE COUNT TOO/);
  const manual = await load('src/lib/workspace-manual.ts', 'manual');
  assert.ok(manual.PAGE_DETAIL['applications-archive']);
  const how = read('src/components/admin/HowToUse.tsx');
  assert.match(how, /Earlier rounds \(Step 125\)/);
  assert.match(how, /Past Rounds \(Step 125b\)/);
  assert.match(how, /Your tickets open as a deck \(Step 125\)/);
  assert.match(how, /Privacy Policy \(Step 125\)/);
  const agents = read('AGENTS.md');
  assert.match(agents, /Keep the applications of the rounds before the website's form \(Fall 2023 to Spring 2026/);
  assert.match(agents, /since Step 125 the decks sit in one sideways row of semesters \(`DeckRail`/);
});

test('no em dash, and nothing written to the browser\'s storage, in what this step wrote', () => {
  for (const f of STEP_FILES) {
    const src = read(f);
    assert.ok(!src.includes(EM_DASH), f);
    if (f.startsWith('src/')) assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB/, f);
  }
  for (const f of ['src/components/admin/recruiting/EarlierApplications.tsx', 'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx', 'src/pages/PrivacyPolicy.tsx']) {
    const lines = read(f).split('\n').filter((l) => /Step 125/.test(l));
    for (const l of lines) assert.ok(!l.includes(EM_DASH), `${f}: ${l.slice(0, 60)}`);
  }
  // The repository holds no applicant data: no package, no manifest.
  const walk = (d) => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (['node_modules', '.git', 'dist', '.vite-cache', '.verify'].includes(e.name) ? [] : walk(join(d, e.name))) : [join(d, e.name)]));
  const files = walk('.');
  assert.ok(!files.some((f) => /manifest\.json$/.test(f) && /earlier|archive/i.test(f)), 'no package in the repository');
});
