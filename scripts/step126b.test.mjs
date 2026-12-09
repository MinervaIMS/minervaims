// Step 126b: the referral emails kept as documents, every document of an
// application in its window, the details the emails complete (and an
// address shown to be wrong cleared), the documents taken off the wrong
// application, and only the newest edition of the package changing or
// removing anything.
//
// Run: DIST=dist MIMS_PG="host=/tmp user=postgres dbname=..." node --test scripts/step126b.test.mjs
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
const CACHE = join(ROOT, 'node_modules', '.cache', 'step126b-test');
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
const MIGRATION = 'supabase/migrations/20270226090000_step126b_archive_emails_completions.sql';
const FN = 'supabase/functions/application-archive/index.ts';
const RULES = 'supabase/functions/_shared/application-archive.ts';
const LIB = 'src/lib/application-archive.ts';
const PAGE = 'src/components/admin/earlier-rounds/EarlierRounds.tsx';
const WINDOW = 'src/components/admin/earlier-rounds/ArchiveEntryDialog.tsx';
const IMPORT = 'src/components/admin/earlier-rounds/ArchiveImport.tsx';
const JOINING = 'src/components/admin/people/PersonJoining.tsx';

const SHA = (c) => c.repeat(64);
/** One application of the package, as the manifest gives it (no real person's data). */
const raw = (over = {}) => ({
  import_key: '2024-spring:referral:sample01', round: '2024-spring', source: 'referral', full_name: 'Sample Person',
  email: null, bocconi_id: null, referred_by: 'Rossi', study_year: null, programme: null, submitted_at: null,
  preferences: ['equity'], outcome: 'rejected', notes: [], details: {}, files: [], ...over,
});

// ── 1. One set of rules on both sides ───────────────────────────────
test('the kinds, the facts, the editions and the Society\'s address are one set of rules, client and server', async () => {
  const rules = await load(RULES, 'rules');
  const lib = await load(LIB, 'lib');
  assert.deepEqual([...rules.ARCHIVE_KINDS], ['cv', 'cover_letter', 'answer'], 'what a form took is unchanged');
  assert.deepEqual([...rules.ARCHIVE_FILE_KINDS], ['cv', 'cover_letter', 'answer', 'email']);
  assert.deepEqual(lib.ARCHIVE_FILE_KINDS, [...rules.ARCHIVE_FILE_KINDS]);
  assert.deepEqual(lib.ARCHIVE_COMPLETABLE, [...rules.ARCHIVE_COMPLETABLE]);
  assert.deepEqual([...rules.ARCHIVE_CLEARABLE], ['email']);
  assert.equal(lib.ARCHIVE_EDITION_LATEST, rules.ARCHIVE_EDITION_LATEST);
  assert.equal(rules.ARCHIVE_EDITION_LATEST, '126b');
  assert.equal(lib.ARCHIVE_EDITION_MIN, rules.ARCHIVE_EDITION_MIN);
  assert.equal(lib.ARCHIVE_OLD_EDITION, rules.ARCHIVE_OLD_EDITION);
  for (const e of ['126b', '127', '126c']) assert.ok(rules.editionIsLatest(e) && lib.editionIsLatest(e), e);
  for (const e of ['125c', '126', undefined]) assert.ok(!rules.editionIsLatest(e) && !lib.editionIsLatest(e), String(e));
  assert.ok(rules.editionAccepted('126') && rules.editionAccepted('125c') && !rules.editionAccepted('125b'));
  const owner = read('supabase/functions/_shared/access.ts').match(/export const OWNER_EMAIL = '([^']+)';/)[1];
  assert.equal(rules.SOCIETY_ADDRESS, owner, 'the Society\'s address is the association account\'s');
  // The database takes every kind and every field the rules name.
  const sql = read(MIGRATION);
  const list = (name) => sql.match(new RegExp(`${name}\\s*CHECK \\((?:kind|field) IN \\(([^)]*)\\)\\)`))[1].split(',').map((x) => x.trim().replace(/'/g, ''));
  assert.deepEqual(list('application_archive_files_kind_check'), [...rules.ARCHIVE_FILE_KINDS]);
  assert.deepEqual(list('application_archive_corrections_field_check'), ['full_name', 'outcome', 'accepted_in', ...rules.ARCHIVE_COMPLETABLE, 'document']);
  // The window has words for every one of them.
  const win = read(WINDOW);
  for (const f of ['full_name', 'outcome', 'accepted_in', ...rules.ARCHIVE_COMPLETABLE, 'document']) assert.match(win, new RegExp(`\\b${f}: '`), f);
});

// ── 2. Reading the package ──────────────────────────────────────────
test('an email is a document; a detail is completed only with its evidence; an address is cleared only when the package says so', async () => {
  const R = await load(RULES, 'rules-read');
  const email = { kind: 'email', name: 'Application.pdf', bytes: 1200, sha256: SHA('a'), ext: 'pdf', part: 5 };
  const ok = R.readArchiveEntry(raw({ files: [email] }));
  assert.equal(ok.entry.files[0].kind, 'email');
  assert.match(R.readArchiveEntry(raw({ files: [{ ...email, kind: 'photo' }] })).error, /unknown kind/);
  const entry = (complete, over = {}) => R.readArchiveEntry(raw({ ...over, complete })).entry;
  // The new value is the entry's own; the evidence is required; a value equal to `was` is no completion.
  const e1 = entry([
    { field: 'programme', was: null, evidence: 'The applicant\'s own referral email of 1 February 2024' },
    { field: 'referred_by', was: 'Rossi', evidence: 'The referral email, which copies the referee' },
    { field: 'study_year', was: null, evidence: '' },
    { field: 'outcome', was: 'rejected', evidence: 'never a completable fact' },
    { field: 'email', was: null, evidence: 'no value given' },
  ], { programme: 'BIEF', referred_by: 'Mario Rossi' });
  assert.deepEqual(e1.complete.map((c) => [c.field, c.was, c.value]), [['programme', null, 'BIEF'], ['referred_by', 'Rossi', 'Mario Rossi']]);
  assert.equal(entry([{ field: 'referred_by', was: 'Rossi', evidence: 'x' }], { referred_by: 'Rossi' }).complete.length, 0, 'nothing to complete');
  // A second referee lives in the details.
  assert.deepEqual(entry([{ field: 'also_referred_by', was: null, evidence: 'x' }], { details: { also_referred_by: 'Anna Bianchi' } }).complete[0].value, 'Anna Bianchi');
  // Clearing: an address only, one recorded, and only when the package says so.
  const cleared = entry([{ field: 'email', was: 'as.minerva@unibocconi.it', clear: true, evidence: 'The address is the Society\'s own' }]);
  assert.deepEqual(cleared.complete.map((c) => [c.field, c.was, c.value]), [['email', 'as.minerva@unibocconi.it', null]]);
  assert.equal(entry([{ field: 'email', was: 'x@example.com', evidence: 'no clear flag' }]).complete.length, 0);
  assert.equal(entry([{ field: 'programme', was: 'BIEF', clear: true, evidence: 'only an address is cleared' }]).complete.length, 0);
  assert.equal(entry([{ field: 'email', was: null, clear: true, evidence: 'nothing recorded to clear' }]).complete.length, 0);
  // The Society's address is never an applicant's, and never links two applications.
  assert.equal(R.readArchiveEntry(raw({ email: 'AS.Minerva@unibocconi.it ' })).entry.email, null);
  assert.deepEqual(R.archiveKeys({ email: 'as.minerva@unibocconi.it', bocconi_id: null }), []);
  assert.deepEqual(R.archiveKeys({ email: 'sample@example.com', bocconi_id: '1234567' }), ['e:sample@example.com', 'b:1234567']);
  // Documents taken off: by checksum, each with its evidence, never one the entry also lists.
  const d = R.readArchiveEntry(raw({ detach: [{ sha256: SHA('b'), name: 'Wrong.pdf', evidence: 'Another applicant\'s CV' }] })).entry.detach;
  assert.deepEqual(d, [{ sha256: SHA('b'), name: 'Wrong.pdf', evidence: 'Another applicant\'s CV' }]);
  assert.match(R.readArchiveEntry(raw({ detach: [{ sha256: SHA('b') }] })).error, /without its evidence/);
  assert.match(R.readArchiveEntry(raw({ files: [email], detach: [{ sha256: SHA('a'), evidence: 'x' }] })).error, /both lists a document and takes it off/);
});

// ── 3. The plan ─────────────────────────────────────────────────────
test('the plan completes a detail only where it is still the one the package knew, takes off what was misplaced, and an older edition only adds', async () => {
  const R = await load(RULES, 'rules-plan');
  const key = '2024-spring:referral:sample01';
  const mine = { kind: 'cv', name: 'CV.pdf', bytes: 100, sha256: SHA('c'), ext: 'pdf', part: 1 };
  const wrongKey = R.fileKeyOf(key, SHA('d'));
  const e = R.readArchiveEntry(raw({
    programme: 'BIEF', referred_by: 'Mario Rossi', submitted_at: '2024-02-01T10:00:00.000Z', study_year: '2nd year',
    files: [mine],
    complete: [
      { field: 'programme', was: null, evidence: 'email' },
      { field: 'referred_by', was: 'Rossi', evidence: 'email' },
      { field: 'submitted_at', was: null, evidence: 'email' },
      { field: 'study_year', was: null, evidence: 'email' },
    ],
    detach: [{ sha256: SHA('d'), name: 'Wrong.pdf', evidence: 'Another applicant\'s CV' }, { sha256: SHA('e'), name: 'Never.pdf', evidence: 'kept off' }],
    attached: { cv: 'kept' }, name_was: 'Sample', name_evidence: 'email',
  })).entry;
  const stored = { programme: null, referred_by: 'Rossi', submitted_at: null, study_year: '3rd year' };
  const recorded = [
    { id: 'f1', archive_id: 'a1', file_key: R.fileKeyOf(key, SHA('c')), storage_path: 'p1', kind: 'cv' },
    { id: 'f2', archive_id: 'a1', file_key: wrongKey, storage_path: 'p2', kind: 'cv' },
  ];
  const facts = (latest) => ({
    existing: new Map([[key, { id: 'a1', full_name: 'Sample', attached: null, values: R.archiveValuesOf(stored) }]]),
    recorded, deleted: new Set(), removed: new Set(), objects: new Map(), pathOf: new Map(), latest,
  });
  const plan = R.planImportChunk([e], facts(true));
  assert.deepEqual(plan.complete.map((c) => [c.field, c.was, c.value]),
    [['programme', null, 'BIEF'], ['referred_by', 'Rossi', 'Mario Rossi'], ['submitted_at', null, '2024-02-01T10:00:00.000Z']]);
  assert.equal(plan.completeSkipped, 1, 'a year changed since stays');
  assert.deepEqual(plan.detach.map((d) => [d.file_key, d.id, d.recorded]), [[wrongKey, 'a1', true], [R.fileKeyOf(key, SHA('e')), 'a1', false]]);
  assert.equal(plan.replace.length, 0, 'a document taken off is not an earlier copy');
  assert.equal(plan.waiting, 0);
  assert.equal(plan.rename.length, 1);
  assert.equal(plan.attach.length, 1);
  // The same day written two ways is the same fact.
  assert.ok(R.sameFact('submitted_at', '2024-02-01 10:00:00+00', '2024-02-01T10:00:00.000Z'));
  assert.ok(R.sameFact('email', 'Sample@Example.com', 'sample@example.com'));
  // An older edition adds what is missing and changes nothing.
  const older = R.planImportChunk([e], facts(false));
  assert.deepEqual([older.complete.length, older.detach.length, older.rename.length, older.attach.length, older.replace.length], [0, 0, 0, 0, 0]);
  assert.equal(older.waiting, 1, 'the misplaced document waits, never removed by an older edition');
  // A key already kept off and not recorded: nothing more to do.
  const done = R.planImportChunk([e], { ...facts(true), recorded: recorded.slice(0, 1), removed: new Set([wrongKey, R.fileKeyOf(key, SHA('e'))]) });
  assert.equal(done.detach.length, 0);
  // A new application takes the package's values as they are: no completion is planned for it.
  const fresh = R.planImportChunk([e], { ...facts(true), existing: new Map() });
  assert.equal(fresh.insert.length, 1);
  assert.deepEqual(fresh.detach.map((d) => [d.id, d.recorded]), [[null, false], [null, false]], 'only the keys are kept off');
  // The summary says the same, from the keys alone.
  const keys = [{ key, round: '2024-spring', files: [{ sha256: SHA('c'), part: 1, kind: 'cv' }], attached: { cv: 'kept' },
    complete: e.complete.map((c) => ({ field: c.field, was: c.was, value: c.value })), detach: [SHA('d'), SHA('e')] }];
  const kept = new Map([[key, [{ key: R.fileKeyOf(key, SHA('c')), kind: 'cv' }, { key: wrongKey, kind: 'cv' }]]]);
  const sum = R.summarisePackage(keys, { kept, deleted: new Set(), removed: new Set(), attachedOf: new Map([[key, null]]), valuesOf: new Map([[key, R.archiveValuesOf(stored)]]) });
  assert.deepEqual([sum.completed_new, sum.complete_skipped, sum.detach_new, sum.attached_new, sum.replace, sum.unlisted, sum.older_edition], [3, 1, 1, 1, 0, 0, false]);
  const sumOld = R.summarisePackage(keys, { kept, deleted: new Set(), removed: new Set(), latest: false, valuesOf: new Map([[key, R.archiveValuesOf(stored)]]) });
  assert.deepEqual([sumOld.completed_new, sumOld.detach_new, sumOld.attached_new, sumOld.replace, sumOld.older_edition], [0, 0, 0, 0, true]);
});

test('imported, imported again, then an older part: every step once, nothing undone', async () => {
  const R = await load(RULES, 'rules-cycle');
  const key = '2025-fall:form:sample02';
  const other = '2025-fall:form:sample03';
  const doc = (c, kind, part) => ({ kind, name: `${kind}.pdf`, bytes: 10, sha256: SHA(c), ext: 'pdf', part });
  // Edition 126: the CV of `other` sits with `key` by mistake.
  const oldManifest = [raw({ import_key: key, round: '2025-fall', source: 'form', full_name: 'First Person', files: [doc('1', 'cv', 2), doc('2', 'cv', 2)], attached: { cv: 'kept' } }),
    raw({ import_key: other, round: '2025-fall', source: 'form', full_name: 'Second', files: [], attached: { cv: 'pending' } })];
  // Edition 126b: taken off `key`, kept with `other`, which is renamed and completed.
  const newManifest = [raw({ import_key: key, round: '2025-fall', source: 'form', full_name: 'First Person', files: [doc('1', 'cv', 2)], attached: { cv: 'kept' },
    detach: [{ sha256: SHA('2'), name: 'cv.pdf', evidence: 'The other applicant\'s CV' }] }),
  raw({ import_key: other, round: '2025-fall', source: 'form', full_name: 'Second Person', name_was: 'Second', name_evidence: 'their own uploads',
    programme: 'BIEF', complete: [{ field: 'programme', was: null, evidence: 'their CV' }], files: [doc('2', 'cv', 5), doc('3', 'email', 5)], attached: { cv: 'kept' } })];
  const db = { apps: new Map(), files: [], removed: new Set(), objects: new Map() };
  let n = 0;
  const pathOf = (k) => `2025-fall/${k.slice(-12)}.pdf`;
  const run = (manifest, edition) => {
    const entries = manifest.map((m) => R.readArchiveEntry(m).entry);
    const existing = new Map([...db.apps].map(([k, a]) => [k, { id: a.id, full_name: a.full_name, attached: a.attached, values: R.archiveValuesOf(a.row) }]));
    const paths = new Map(entries.flatMap((x) => x.files.map((f) => [R.fileKeyOf(x.import_key, f.sha256), pathOf(R.fileKeyOf(x.import_key, f.sha256))])));
    for (const p of paths.values()) db.objects.set(p, 10);
    const plan = R.planImportChunk(entries, { existing, recorded: db.files, deleted: new Set(), removed: db.removed, objects: db.objects, pathOf: paths, latest: R.editionIsLatest(edition) });
    for (const x of plan.insert) db.apps.set(x.import_key, { id: `a${++n}`, full_name: x.full_name, attached: x.attached, row: { programme: x.programme, details: x.details } });
    for (const r of plan.rename) db.apps.get(r.import_key).full_name = r.name;
    for (const a of plan.attach) db.apps.get(a.import_key).attached = a.attached;
    for (const c of plan.complete) db.apps.get(c.import_key).row[c.field] = c.value;
    for (const d of plan.detach) { db.removed.add(d.file_key); db.files = db.files.filter((f) => f.file_key !== d.file_key); }
    for (const r of plan.replace) db.files = db.files.filter((f) => f.id !== r.id);
    for (const r of plan.record) db.files.push({ id: `f${++n}`, archive_id: db.apps.get(r.import_key).id, file_key: r.file_key, storage_path: r.storage_path, kind: r.file.kind });
    return plan;
  };
  run(oldManifest, '126');
  assert.equal(db.files.length, 2);
  const p5 = run(newManifest, '126b');
  assert.deepEqual([p5.detach.length, p5.rename.length, p5.complete.length, p5.record.length, p5.attach.length], [1, 1, 1, 2, 1]);
  const again = run(newManifest, '126b');
  assert.deepEqual([again.detach.length, again.rename.length, again.complete.length, again.record.length, again.attach.length, again.replace.length], [0, 0, 0, 0, 0, 0]);
  const back = run(oldManifest, '126');
  assert.deepEqual([back.record.length, back.rename.length, back.attach.length, back.replace.length, back.skippedRemoved], [0, 0, 0, 0, 1]);
  const kinds = (k) => db.files.filter((f) => f.archive_id === db.apps.get(k).id).map((f) => f.kind).sort();
  assert.deepEqual(kinds(key), ['cv']);
  assert.deepEqual(kinds(other), ['cv', 'email']);
  assert.equal(db.apps.get(other).full_name, 'Second Person');
  assert.equal(db.apps.get(other).row.programme, 'BIEF');
  assert.deepEqual(db.apps.get(other).attached, { cv: 'kept' });
});

// ── 4. The page ─────────────────────────────────────────────────────
test('the window shows every document, one press apart, each saved under its own name', async () => {
  const lib = await load(LIB, 'lib-panes');
  const f = (id, kind, added_at) => ({ id, kind, added_at, file_name: `${id}.pdf` });
  const panes = lib.documentPanes([f('e2', 'email', '2'), f('c1', 'cv', '1'), f('l1', 'cover_letter', '1'), f('e1', 'email', '1'), f('a1', 'answer', '1'), f('c2', 'cv', '2')]);
  assert.deepEqual(panes.middle.map((d) => [d.file.id, d.label, d.n]), [['c1', 'CV 1', 1], ['c2', 'CV 2', 2]]);
  assert.deepEqual(panes.right.map((d) => [d.file.id, d.label]), [['a1', 'Written answer'], ['l1', 'Cover letter'], ['e1', 'Email 1'], ['e2', 'Email 2']]);
  assert.deepEqual(lib.documentPanes([f('e1', 'email', '1')]).right.map((d) => d.label), ['Email']);
  assert.equal(lib.archiveFileName('Niccolò De Rossi', 'cv', 'PDF'), 'CV_Niccolo_De_Rossi.pdf', 'as before');
  assert.equal(lib.archiveFileName('Sample Person', 'email', 'pdf'), 'EM_Sample_Person.pdf');
  assert.equal(lib.archiveFileName('Sample Person', 'cv', 'pdf', 2), 'CV_Sample_Person_2.pdf');
  assert.equal(lib.ARCHIVE_FILE_KIND_LABELS.email, 'Email');
  const win = read(WINDOW);
  assert.match(win, /const panes = useMemo\(\(\) => documentPanes\(data\?\.files \?\? \[\]\), \[data\?\.files\]\);/);
  assert.match(win, /<PaneSwitch docs=\{panes\.middle\} shown=\{cv\?\.id \?\? null\} onShow=\{setMidId\} label="CV shown" \/>/);
  assert.match(win, /<PaneSwitch docs=\{panes\.right\} shown=\{rightFile\?\.id \?\? null\} onShow=\{setRightId\} label="Document shown" \/>/);
  assert.match(win, /role="group" aria-label=\{label\} data-archive-switch/);
  assert.match(win, /'No written answer, cover letter or email was kept'/);
  assert.match(win, /email: 'Download email'/);
  assert.match(win, /Corrected and completed from the evidence/);
  // Every correction in a sentence: changed, added, removed, or a document taken off.
  assert.match(win, /if \(c\.field === 'document'\) return `Document \\u201c\$\{c\.old_value \?\? 'document'\}\\u201d taken off this application\.`;/);
  assert.match(win, /if \(!c\.old_value\) return `\$\{label\}: \\u201c\$\{correctionValue\(c, c\.new_value\)\}\\u201d added\.`;/);
  assert.match(win, /if \(!c\.new_value\) return `\$\{label\}: \\u201c\$\{correctionValue\(c, c\.old_value\)\}\\u201d removed\.`;/);
  assert.match(win, /if \(c\.field === 'submitted_at'\) return archiveDay\(v\) \|\| v;/);
  // The person file names each document the same way.
  const joining = read(JOINING);
  assert.match(joining, /function numbered<T extends \{ kind: ArchiveFileKind \}>/);
  assert.match(joining, /\{d\.label\}/);
  assert.match(read(PAGE), /label: 'Corrected or completed from the evidence'/);
});

test('the import page says what the newest part completes and takes off, and an older one only adds', async () => {
  const lib = await load(LIB, 'lib-plan');
  const base = { rounds: [], entries: 1, entries_new: 0, files: 0, files_new: 0, joined_from_register: 0, applied_again_on_the_website: 0, refused: 0 };
  assert.equal(lib.planHasWork(base), false);
  assert.equal(lib.planHasWork({ ...base, completed_new: 1 }), true);
  assert.equal(lib.planHasWork({ ...base, detach_new: 1 }), true);
  // The value a package entry gives a fact it completes.
  assert.equal(lib.completedValue({ programme: ' BIEF ' }, 'programme'), 'BIEF');
  assert.equal(lib.completedValue({ details: { also_referred_by: 'Anna Bianchi' } }, 'also_referred_by'), 'Anna Bianchi');
  assert.equal(lib.completedValue({ email: null }, 'email'), null);
  const src = read(LIB);
  assert.match(src, /complete: \(a\.complete \?\? \[\]\)\.map\(\(c\) => \(\{ field: c\.field, was: c\.was \?\? null, value: completedValue\(a, c\.field\), clear: c\.clear === true \}\)\)/);
  assert.match(src, /detach: \(a\.detach \?\? \[\]\)\.map\(\(d\) => d\.sha256\),/);
  assert.match(src, /total\.completed \+= r\.completed \?\? 0;/);
  assert.match(src, /total\.detached \+= r\.detached \?\? 0;/);
  // Folders of two editions chosen together: the newest manifest speaks for the package.
  const manifest = (edition) => new File([JSON.stringify({ kind: 'mims-application-archive', version: 1, edition, parts: 5, rounds: [], applications: [], totals: {} })], 'manifest.json');
  const read2 = await lib.readPackage([manifest('125c'), manifest('126b'), manifest('126')]);
  assert.equal(read2.pkg.edition, '126b');
  const page = read(IMPORT);
  assert.match(page, /data-older-edition/);
  assert.match(page, /data-completed-line/);
  assert.match(page, /data-detach-line/);
  assert.match(page, /result\.completed \? `, \$\{n\(result\.completed, 'detail', 'details'\)\} completed from the referral emails` : ''/);
  assert.match(page, /result\.detached \? `, \$\{n\(result\.detached, 'document', 'documents'\)\} taken off the wrong application` : ''/);
  assert.match(page, /the newest is edition 126b, part 5/);
});

// ── 5. The function ─────────────────────────────────────────────────
test('application-archive: one call completes, one call takes off, the storage follows; only the newest edition changes anything', () => {
  const fn = read(FN);
  assert.match(fn, /const FACT_COLUMNS = 'email, bocconi_id, study_year, programme, referred_by, submitted_at, linkedin_url, details';/);
  assert.match(fn, /const latest = editionIsLatest\(body\.edition\);\n\s*const plan = planImportChunk\(entries, \{ existing, recorded, deleted, removed, objects, pathOf, latest \}\);/);
  assert.match(fn, /supabase\.rpc\('application_archive_complete', \{/);
  assert.match(fn, /supabase\.rpc\('application_archive_detach', \{[\s\S]{0,200}p_by: user\.id,/);
  assert.match(fn, /p_rows: plan\.detach\.map\(\(d\) => \(\{ archive_id: d\.recorded \? d\.id : null, file_key: d\.file_key, evidence: d\.evidence \}\)\)/);
  assert.match(fn, /for \(const part of chunked\(\(result\.paths \?\? \[\]\)\.filter\(Boolean\), 100\)\) \{\s*const \{ error: objErr \} = await supabase\.storage\.from\(ARCHIVE_BUCKET\)\.remove\(part\);/);
  // Before the migration, the import still runs: nothing completed or taken off, nothing failed.
  assert.equal((fn.match(/!== 'PGRST202'\) throw/g) ?? []).length, 3, 'attached, completions and detach');
  // A new application's completions are recorded beside it, from the newest edition only.
  assert.match(fn, /\.\.\.\(latest \? e\.complete\.map\(\(c\) => \(\{ archive_id: r\.id, field: c\.field, old_value: c\.was, new_value: c\.value, evidence: c\.evidence, source: 'package' \}\)\) : \[\]\),/);
  assert.match(fn, /completed, complete_skipped: plan\.completeSkipped, detached, refused,/);
  assert.match(fn, /audit\.note\(\{ added, files: filesAdded, renamed, replaced, attached: attachedSet, completed, detached, rounds: roundsTouched, not_found: plan\.missing\.length \}\);/);
  assert.match(fn, /const summary = summarisePackage\(entries, \{ kept, deleted, removed, attachedOf, valuesOf, latest: editionIsLatest\(body\.edition\) \}\);/);
  assert.match(fn, /const renamed = !editionIsLatest\(body\.edition\) \? 0/);
  assert.match(fn, /\{ cv: 0, cover_letter: 0, answer: 0, email: 0 \}/);
  // A name is corrected by the newest edition only.
  assert.match(read(RULES), /if \(latest && e\.rename && kept\.full_name === e\.rename\.was && e\.full_name !== kept\.full_name\) \{/);
});

// ── 6. The database ─────────────────────────────────────────────────
test('the migration: safe to run twice; each change checked again, backed up, recorded and the server\'s alone', { skip: !PG && 'MIMS_PG not set' }, () => {
  const sql = read(MIGRATION);
  psql(['-q'], sql);
  psql(['-q'], sql);
  const out = psql(['-At'], `
BEGIN;
INSERT INTO application_archive (import_key, round_key, round_label, full_name, keep_until, source, outcome, referred_by, email, details)
VALUES ('2025-fall:referral:zz126btest1', '2025-fall', 'Fall 2025', 'Sample Person', '2030-01-15', 'referral', 'rejected', 'Rossi', 'as.minerva@unibocconi.it', '{"surname_only": true}');
SELECT id AS a FROM application_archive WHERE import_key = '2025-fall:referral:zz126btest1' \\gset
INSERT INTO application_archive_files (archive_id, kind, file_key, storage_path, file_name, size_bytes, content_type, sha256)
VALUES (:'a', 'email', '2025-fall:referral:zz126btest1:' || repeat('a', 64), '2025-fall/t1.pdf', 'Referral email.pdf', 10, 'application/pdf', repeat('a', 64)),
       (:'a', 'cv', '2025-fall:referral:zz126btest1:' || repeat('b', 64), '2025-fall/t2.pdf', 'Wrong CV.pdf', 10, 'application/pdf', repeat('b', 64));
SELECT 'complete ' || public.application_archive_complete(jsonb_build_array(
  jsonb_build_object('id', :'a', 'field', 'referred_by', 'was', 'Rossi', 'value', 'Mario Rossi', 'evidence', 'The referral email'),
  jsonb_build_object('id', :'a', 'field', 'programme', 'was', 'BEMACS', 'value', 'BIEF', 'evidence', 'changed since: left alone'),
  jsonb_build_object('id', :'a', 'field', 'submitted_at', 'was', null, 'value', '2025-09-01T10:00:00.000Z', 'evidence', 'The referral email'),
  jsonb_build_object('id', :'a', 'field', 'also_referred_by', 'was', null, 'value', 'Anna Bianchi', 'evidence', 'The referral email'),
  jsonb_build_object('id', :'a', 'field', 'email', 'was', 'as.minerva@unibocconi.it', 'value', null, 'evidence', 'The Society''s own address'),
  jsonb_build_object('id', :'a', 'field', 'study_year', 'was', null, 'value', null, 'evidence', 'only an address is cleared'),
  jsonb_build_object('id', :'a', 'field', 'programme', 'was', null, 'value', 'BIEF', 'evidence', '')
));
SELECT 'again ' || public.application_archive_complete(jsonb_build_array(jsonb_build_object('id', :'a', 'field', 'referred_by', 'was', 'Rossi', 'value', 'Mario Rossi', 'evidence', 'again')));
SELECT 'row ' || referred_by || '|' || coalesce(programme, '-') || '|' || to_char(submitted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') || '|' || (details ->> 'also_referred_by') || '|' || coalesce(email, '-') FROM application_archive WHERE id = :'a';
SELECT 'detach ' || public.application_archive_detach(jsonb_build_array(
  jsonb_build_object('archive_id', :'a', 'file_key', '2025-fall:referral:zz126btest1:' || repeat('b', 64), 'evidence', 'Another applicant''s CV'),
  jsonb_build_object('archive_id', null, 'file_key', '2025-fall:referral:zz126btest2:' || repeat('c', 64), 'evidence', 'Kept off'),
  jsonb_build_object('archive_id', null, 'file_key', 'not a key', 'evidence', 'refused')
), null)::text;
SELECT 'detach again ' || public.application_archive_detach(jsonb_build_array(
  jsonb_build_object('archive_id', :'a', 'file_key', '2025-fall:referral:zz126btest1:' || repeat('b', 64), 'evidence', 'Another applicant''s CV')), null)::text;
SELECT 'files ' || string_agg(kind, ',' ORDER BY kind) FROM application_archive_files WHERE archive_id = :'a';
SELECT 'kept off ' || count(*) FROM application_archive_removed_files WHERE file_key LIKE '2025-fall:referral:zz126btest%';
SELECT 'backup ' || (row_data ->> 'file_name') FROM data_backup WHERE source = 'application_archive_files' AND reason = 'Step 126b: a document attached to the wrong application' AND row_data ->> 'archive_id' = :'a';
SELECT 'corrections ' || string_agg(field || ':' || coalesce(old_value, '-') || '>' || coalesce(new_value, '-'), ' ; ' ORDER BY field) FROM application_archive_corrections WHERE archive_id = :'a';
SELECT 'grants ' || string_agg(r || '=' || has_function_privilege(r, 'public.application_archive_complete(jsonb)', 'EXECUTE')::text || '/' || has_function_privilege(r, 'public.application_archive_detach(jsonb, uuid)', 'EXECUTE')::text, ',' ORDER BY r)
  FROM unnest(array['anon', 'authenticated', 'service_role']) r;
ROLLBACK;`);
  const line = (p) => out.split('\n').find((l) => l.startsWith(p)) ?? '';
  assert.equal(line('complete '), 'complete 4', 'referee, day, second referee and the address cleared; the rest refused');
  assert.equal(line('again '), 'again 0');
  assert.equal(line('row '), 'row Mario Rossi|-|2025-09-01 10:00|Anna Bianchi|-');
  assert.match(line('detach '), /"detached": 1/);
  assert.match(line('detach '), /"kept_off": 2/);
  assert.match(line('detach '), /"paths": \["2025-fall\/t2\.pdf"\]/);
  assert.match(line('detach again '), /"detached": 0, "kept_off": 0/);
  assert.equal(line('files '), 'files email');
  assert.equal(line('kept off '), 'kept off 2');
  assert.equal(line('backup '), 'backup Wrong CV.pdf');
  assert.equal(line('corrections '), 'corrections also_referred_by:->Anna Bianchi ; document:Wrong CV.pdf>- ; email:as.minerva@unibocconi.it>- ; referred_by:Rossi>Mario Rossi ; submitted_at:->2025-09-01T10:00:00.000Z');
  assert.equal(line('grants '), 'grants anon=false/false,authenticated=false/false,service_role=true/true');
  // Nothing of any applicant in the migration, and nothing deleted by it.
  assert.doesNotMatch(sql, /@studbocconi\.it|@gmail\.com/);
  assert.doesNotMatch(sql.replace(/DELETE FROM public\.application_archive_files WHERE id = f\.id;/, ''), /\bDELETE\b|\bTRUNCATE\b|DROP TABLE/);
  assert.match(sql, /INSERT INTO public\.data_backup[\s\S]{0,800}DELETE FROM public\.application_archive_files WHERE id = f\.id;/, 'saved before it is removed');
});

// ── 7. Words ────────────────────────────────────────────────────────
test('help panel, manual, How To Use, the access matrix and AGENTS say it; no em dash; nothing in the browser\'s storage', async () => {
  const guide = await load('src/lib/workspace-guide.ts', 'guide');
  const past = guide.GUIDE.find((g) => g.key === 'applications-archive');
  assert.ok(past.topics.some((t) => t.id === 'completed'));
  assert.match(past.topics.find((t) => t.id === 'documents').body, /Since Step 126b the window shows every document the application keeps/);
  assert.match(past.topics.find((t) => t.id === 'import').body, /Only the newest edition changes or removes anything/);
  assert.match(past.topics.find((t) => t.id === 'check').body, /Corrected and completed from the evidence/);
  assert.match(past.purpose, /the email a referral was sent as/);
  const screening = guide.GUIDE.find((g) => g.key === 'applications-screening');
  assert.match(screening.topics.find((t) => t.id === 'applied-before').body, /since Step 126b every document it keeps/);
  const manual = await load('src/lib/workspace-manual.ts', 'manual');
  assert.match(manual.PAGE_DETAIL['applications-archive'].detail.join(' '), /Step 126b: an application also keeps the email a referral was sent as\./);
  assert.match(read('src/components/admin/HowToUse.tsx'), /'Past Rounds, part 5 \(Step 126b\): /);
  const matrix = await load('src/lib/access/matrix.ts', 'matrix');
  assert.match(matrix.SPECIAL_RULES.find((s) => s.rule === 'archive_keepers').label, /Since Step 126b an earlier application\\?'s window shows every document it keeps/);
  const agents = read('AGENTS.md');
  assert.match(agents, /Keep the email a referral was sent as in `application_archive_files` as the kind `email`/);
  assert.match(agents, /`scripts\/step126b\.test\.mjs`/);
  const files = [MIGRATION, FN, RULES, LIB, PAGE, WINDOW, IMPORT, JOINING, 'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx', 'src/lib/access/matrix.ts', 'AGENTS.md', 'scripts/step126b.test.mjs'];
  for (const f of files) {
    const src = read(f);
    // Two files carried one in an older line; the lines Step 126b wrote have none.
    const lines = src.split('\n').filter((l) => /126b|documentPanes|PaneSwitch|ARCHIVE_FILE_KINDS|ARCHIVE_COMPLETABLE|SOCIETY_ADDRESS|correctionSentence|completed_new|detach/.test(l));
    for (const l of lines) assert.ok(!l.includes(EM_DASH), `${f}: an em dash in ${l.slice(0, 80)}`);
  }
  for (const f of [MIGRATION, FN, RULES, WINDOW, IMPORT, JOINING, 'scripts/step126b.test.mjs']) assert.ok(!read(f).includes(EM_DASH), `${f}: an em dash`);
  for (const f of [PAGE, WINDOW, IMPORT, JOINING]) assert.doesNotMatch(read(f), /localStorage|sessionStorage|indexedDB/, f);
});
