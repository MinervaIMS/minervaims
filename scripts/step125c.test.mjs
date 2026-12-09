// =====================================================================
// Step 125c: the past rounds imported by parts. Each part of the package
// carries the whole manifest and is imported on its own, in any order, as
// often as wanted; an application and a document are added once; an
// earlier copy the package no longer lists is removed (its row saved in
// data_backup first); nothing deleted on request or removed by hand comes
// back; an older edition is refused; a document of a part not chosen is
// never a failure; the register check runs one at a time.
//   node --test scripts/step125c.test.mjs
//   MIMS_PG="host=/tmp user=postgres dbname=..." node --test scripts/step125c.test.mjs
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { build } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step125c-test');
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
const psqlAsync = promisify(execFile);
/**
 * The Step 125b test applies its own migration (these functions without
 * the lock) at the same time: hold the lock it waits for, in a session of
 * our own, for the whole of our work on the database.
 */
async function holdTestLock() {
  const holder = spawn('psql', [PG, '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'pipe'] });
  const exited = new Promise((resolve) => holder.on('exit', resolve));
  await new Promise((resolve, reject) => {
    let seen = '';
    holder.stdout.on('data', (d) => { seen += d; if (seen.includes('locked')) resolve(); });
    holder.on('exit', () => reject(new Error('the test lock was not taken')));
    holder.stdin.write("SELECT pg_advisory_lock(hashtext('mims:test:archive-functions'));\n\\echo locked\n");
  });
  return async () => { holder.stdin.end('\\q\n'); await exited; };
}
const EM_DASH = String.fromCharCode(0x2014);
const MIGRATION = 'supabase/migrations/20270212090000_step125c_archive_import_by_parts.sql';
const FN = 'supabase/functions/application-archive/index.ts';
const RULES = 'supabase/functions/_shared/application-archive.ts';
const LIB = 'src/lib/application-archive.ts';
const IMPORT = 'src/components/admin/earlier-rounds/ArchiveImport.tsx';
const sha = (s) => createHash('sha256').update(s).digest('hex');

// ── A made-up package and a store that behaves like the function ─────
/** Twelve made-up applications in two rounds, two documents each, spread over three parts. */
function rawPackage({ wordFor = null, extraFor = null } = {}) {
  const apps = [];
  let n = 0;
  for (const round of ['2024-fall', '2025-spring']) {
    for (let i = 0; i < 6; i += 1) {
      const key = `${round}:form:test${String(apps.length).padStart(4, '0')}`;
      const files = ['cv', 'answer'].map((kind) => {
        n += 1;
        const word = wordFor === key && kind === 'answer';
        return { kind, name: `${kind}-${n}.${word ? 'docx' : 'pdf'}`, bytes: 1000 + n, sha256: sha(`${key}:${kind}:${word ? 'docx' : 'pdf'}`), ext: word ? 'docx' : 'pdf', part: (n % 3) + 1 };
      });
      // An earlier edition's document of a kind the package no longer has for that application.
      if (extraFor === key) files.push({ kind: 'cover_letter', name: 'letter.docx', bytes: 999, sha256: sha(`${key}:letter`), ext: 'docx', part: 1 });
      apps.push({ import_key: key, round, source: 'form', full_name: `Sample Person ${apps.length}`, files });
    }
  }
  return apps;
}

class Store {
  constructor(rules) { Object.assign(this, { rules, apps: new Map(), files: [], objects: new Map(), deleted: new Set(), removed: new Set(), backup: [], next: 1 }); }
  path(e, f) { return `${e.round_key}/${sha(this.rules.fileKeyOf(e.import_key, f.sha256)).slice(0, 40)}.${f.ext}`; }
  entries(raw) { return raw.map((r) => this.rules.readArchiveEntry(r)).map((x) => { assert.ok(x.entry, JSON.stringify(x)); return x.entry; }); }
  /** upload-urls and the uploads: a document of the parts chosen, unless recorded or taken out for good. */
  upload(entries, parts) {
    for (const e of entries) for (const f of e.files) {
      const key = this.rules.fileKeyOf(e.import_key, f.sha256);
      if (!parts.includes(f.part) || this.files.some((x) => x.file_key === key) || this.deleted.has(e.import_key) || this.removed.has(key)) continue;
      this.objects.set(this.path(e, f), f.bytes);
    }
  }
  /** One import request, executed as the function executes its plan. */
  importChunk(entries) {
    const existing = new Map([...this.apps.entries()].map(([k, v]) => [k, { id: v.id, full_name: v.full_name }]));
    const ids = new Set([...existing.values()].map((v) => v.id));
    const pathOf = new Map();
    for (const e of entries) for (const f of e.files) pathOf.set(this.rules.fileKeyOf(e.import_key, f.sha256), this.path(e, f));
    const plan = this.rules.planImportChunk(entries, {
      existing, recorded: this.files.filter((f) => ids.has(f.archive_id)), deleted: this.deleted, removed: this.removed, objects: this.objects, pathOf,
    });
    for (const e of plan.insert) if (!this.apps.has(e.import_key)) this.apps.set(e.import_key, { id: `a${this.next++}`, full_name: e.full_name });
    for (const r of plan.rename) { const a = [...this.apps.values()].find((x) => x.id === r.id); if (a.full_name === r.was) a.full_name = r.name; }
    for (const r of plan.replace) { this.backup.push(r); this.files = this.files.filter((f) => f.id !== r.id); this.objects.delete(r.storage_path); }
    for (const r of plan.record) {
      if (this.files.some((f) => f.file_key === r.file_key)) continue;
      this.files.push({ id: `f${this.next++}`, archive_id: this.apps.get(r.import_key).id, file_key: r.file_key, storage_path: r.storage_path, kind: r.file.kind });
    }
    return plan;
  }
  /** Importing the folders of some parts, as the window does: uploads, then every application in groups. */
  importParts(raw, parts, group = 5) {
    const entries = this.entries(raw);
    this.upload(entries, parts);
    const plans = [];
    for (let i = 0; i < entries.length; i += group) plans.push(this.importChunk(entries.slice(i, i + group)));
    return plans;
  }
  state() {
    return {
      apps: [...this.apps.entries()].map(([k, v]) => `${k}=${v.full_name}`).sort(),
      files: this.files.map((f) => f.file_key).sort(),
    };
  }
}

/** The package as the plan reads it, and what the store holds, as the function gives them to summarisePackage. */
const keysOf = (raw) => raw.map((a) => ({ key: a.import_key, round: a.round, files: a.files.map((f) => ({ sha256: f.sha256, part: f.part, kind: f.kind })) }));
const factsOf = (store) => ({
  kept: new Map([...store.apps].map(([k, a]) => [k, store.files.filter((f) => f.archive_id === a.id).map((f) => ({ key: f.file_key, kind: f.kind }))])),
  deleted: store.deleted, removed: store.removed,
});

test('the planner: each part alone, in every order, gives the same complete package, each thing once', async () => {
  const rules = await load(RULES, 'rules');
  const raw = rawPackage();
  const everyKey = raw.flatMap((a) => a.files.map((f) => `${a.import_key}:${f.sha256}`)).sort();
  const orders = [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]];
  let reference = null;
  for (const order of orders) {
    const store = new Store(rules);
    for (const part of order) store.importParts(raw, [part]);
    const st = store.state();
    assert.equal(st.apps.length, 12, `${order}: every application, once`);
    assert.deepEqual(st.files, everyKey, `${order}: every document, once`);
    assert.equal(new Set(store.files.map((f) => f.file_key)).size, store.files.length, 'no document recorded twice');
    reference ??= st;
    assert.deepEqual(st, reference, `${order}: the same final state whatever the order`);
    // Any part again, or all at once again: nothing new is decided.
    for (const parts of [[1], [2], [3], [1, 2, 3]]) {
      for (const plan of store.importParts(raw, parts)) {
        assert.equal(plan.insert.length + plan.record.length + plan.replace.length + plan.rename.length, 0, `${order} then ${parts}: nothing twice`);
        assert.equal(plan.missing.length, 0);
      }
    }
  }
});

test('the planner: a part chosen alone leaves the others waiting, never as failures of the folder chosen', async () => {
  const rules = await load(RULES, 'rules2');
  const lib = await load(LIB, 'lib');
  const raw = rawPackage();
  const store = new Store(rules);
  const plans = store.importParts(raw, [1]);
  const missing = plans.flatMap((p) => p.missing.map((m) => m.file_key));
  const part1 = new Set(raw.flatMap((a) => a.files.filter((f) => f.part === 1).map((f) => `${a.import_key}:${f.sha256}`)));
  assert.equal(missing.length, 24 - part1.size, 'the documents of parts 2 and 3 are not in storage yet');
  const split = lib.splitMissing(missing, part1);
  assert.deepEqual(split, { failed: [], elsewhere: 24 - part1.size }, 'none of them is a failure of the folder chosen');
  // A document of the folder chosen that did not upload is a failure.
  const lost = [...part1][0];
  assert.deepEqual(lib.splitMissing([lost, ...missing], part1).failed, [lost]);
  // An upload of an earlier run, its part not chosen now, is recorded all the same.
  const store2 = new Store(rules);
  const entries = store2.entries(raw);
  store2.upload(entries, [2]);
  store2.importParts(raw, [1]);
  const part2 = raw.flatMap((a) => a.files.filter((f) => f.part === 2).map((f) => `${a.import_key}:${f.sha256}`));
  assert.ok(part2.every((k) => store2.files.some((f) => f.file_key === k)));
});

test('the planner: an earlier copy is replaced once; deleted and removed stay out; sizes and names are honoured', async () => {
  const rules = await load(RULES, 'rules3');
  // The live case: an earlier edition kept a Word file the package now gives as PDF.
  const target = '2024-fall:form:test0002';
  const store = new Store(rules);
  store.importParts(rawPackage({ wordFor: target }), [1, 2, 3]);
  const wordKey = store.files.find((f) => f.file_key.startsWith(`${target}:`) && f.storage_path.endsWith('.docx'))?.file_key;
  assert.ok(wordKey, 'the Word copy was recorded by the earlier edition');
  const answerOf = () => store.files.filter((f) => f.archive_id === store.apps.get(target).id && f.kind === 'answer').map((f) => f.file_key);
  // A part that does not bring the PDF: the Word copy stays, so the answer is never missing.
  const early = store.importParts(rawPackage(), [2]);
  assert.equal(early.reduce((s, p) => s + p.replace.length, 0), 0);
  assert.equal(early.reduce((s, p) => s + p.waiting, 0), 1);
  assert.deepEqual(answerOf(), [wordKey], 'the Word answer stays until its PDF is kept');
  // The plan names the part that brings its replacement.
  const waiting = rules.summarisePackage(keysOf(rawPackage()), factsOf(store));
  assert.equal(waiting.replace, 0);
  assert.deepEqual(waiting.parts.map((p) => [p.part, p.replaces]), [[1, 1], [2, 0], [3, 0]]);
  // The part that brings the PDF: the Word copy goes, its record saved first.
  const plans = store.importParts(rawPackage(), [1]);
  assert.equal(plans.reduce((s, p) => s + p.replace.length, 0), 1, 'one earlier copy replaced');
  assert.equal(store.backup.length, 1, 'its record saved first');
  assert.ok(!store.files.some((f) => f.file_key === wordKey));
  assert.equal(answerOf().length, 1, 'the answer, once, as PDF');
  assert.notEqual(answerOf()[0], wordKey);
  const answers = store.files.filter((f) => f.archive_id === store.apps.get(target).id);
  assert.equal(answers.length, 2, 'the CV and the answer, each once');
  assert.deepEqual(rules.summarisePackage(keysOf(rawPackage()), factsOf(store)).parts.map((p) => p.replaces), [0, 0, 0]);
  // The PDF already kept when the import runs (the live case): replaced by the next import of any part.
  const live = new Store(rules);
  live.importParts(rawPackage({ wordFor: target }), [1, 2, 3]);
  live.upload(live.entries(rawPackage()), [1]);
  live.importParts(rawPackage(), []);
  assert.equal(live.backup.length, 1);
  // A document the package has no copy of: never removed.
  const extra = '2025-spring:form:test0009';
  const keep = new Store(rules);
  keep.importParts(rawPackage({ extraFor: extra }), [1, 2, 3]);
  const letter = keep.files.find((f) => f.kind === 'cover_letter')?.file_key;
  assert.ok(letter);
  assert.equal(rules.summarisePackage(keysOf(rawPackage()), factsOf(keep)).unlisted, 1);
  for (const parts of [[1], [2], [3], [1, 2, 3]]) keep.importParts(rawPackage(), parts);
  assert.ok(keep.files.some((f) => f.file_key === letter), 'left as it is');
  assert.equal(keep.backup.length, 0);
  for (const parts of [[1], [2], [3]]) store.importParts(rawPackage(), parts);
  assert.equal(store.backup.length, 1, 'never replaced twice');
  assert.equal(store.files.length, 24);

  // Deleted on request: never added again, nor its documents uploaded.
  const store2 = new Store(rules);
  const gone = '2025-spring:form:test0007';
  store2.deleted.add(gone);
  const p2 = store2.importParts(rawPackage(), [1, 2, 3]);
  assert.ok(!store2.apps.has(gone));
  assert.ok(!store2.files.some((f) => f.file_key.startsWith(gone)));
  const goneEntry = store2.entries(rawPackage()).find((e) => e.import_key === gone);
  assert.ok(goneEntry.files.every((f) => !store2.objects.has(store2.path(goneEntry, f))), 'no document of it uploaded');
  assert.deepEqual(p2.flatMap((p) => p.refusedDeleted), [gone]);
  // Removed by hand: never attached again.
  const store3 = new Store(rules);
  store3.importParts(rawPackage(), [1, 2, 3]);
  const victim = store3.files[3];
  store3.removed.add(victim.file_key);
  store3.files = store3.files.filter((f) => f.id !== victim.id);
  const p3 = store3.importParts(rawPackage(), [1, 2, 3]);
  assert.ok(!store3.files.some((f) => f.file_key === victim.file_key));
  assert.equal(p3.reduce((s, p) => s + p.skippedRemoved, 0), 1);
  // A document in storage at another size is never recorded.
  const store4 = new Store(rules);
  const entries = store4.entries(rawPackage());
  store4.upload(entries, [1, 2, 3]);
  const [firstPath] = store4.objects.keys();
  store4.objects.set(firstPath, 1);
  store4.importParts(rawPackage(), []);
  assert.ok(!store4.files.some((f) => f.storage_path === firstPath));
  assert.equal(store4.files.length, 23);
  // A name the package corrects: only where the stored name is still the old one, and once.
  const store5 = new Store(rules);
  store5.importParts(rawPackage(), [1]);
  const renamed = rawPackage().map((a, i) => (i === 0 ? { ...a, full_name: 'Person Sample', name_was: 'Sample Person 0', name_evidence: 'The order of the applicant’s own email address' } : a));
  const r1 = store5.importParts(renamed, []);
  assert.equal(r1.reduce((s, p) => s + p.rename.length, 0), 1);
  assert.equal(store5.importParts(renamed, []).reduce((s, p) => s + p.rename.length, 0), 0);
  store5.apps.get('2024-fall:form:test0000').full_name = 'Register Name';
  assert.equal(store5.importParts(renamed, []).reduce((s, p) => s + p.rename.length, 0), 0, 'a name the register wrote since is left alone');
});

test('the plan, part by part, and the editions', async () => {
  const rules = await load(RULES, 'rules4');
  const lib = await load(LIB, 'lib2');
  const raw = rawPackage();
  const store = new Store(rules);
  store.importParts(raw, [1]);
  const sum = rules.summarisePackage(keysOf(raw), factsOf(store));
  const counts = (p) => raw.flatMap((a) => a.files).filter((f) => f.part === p).length;
  assert.deepEqual(sum.parts.map((p) => [p.part, p.total, p.kept, p.to_add]), [[1, counts(1), counts(1), 0], [2, counts(2), 0, counts(2)], [3, counts(3), 0, counts(3)]]);
  assert.equal(sum.entries_new, 0);
  const rows = lib.partRows({ ...sum, joined_from_register: 0, applied_again_on_the_website: 0, refused: 0 }, { partCount: 3, partsChosen: [2] });
  assert.deepEqual(rows.map((r) => [r.part, r.chosen, r.complete]), [[1, false, true], [2, true, false], [3, false, false]]);
  assert.equal(lib.planHasWork({ ...sum, joined_from_register: 0, applied_again_on_the_website: 0, refused: 0 }, { partCount: 3, partsChosen: [1] }), false, 'part 1 again: nothing to do');
  assert.equal(lib.planHasWork({ ...sum, joined_from_register: 0, applied_again_on_the_website: 0, refused: 0 }, { partCount: 3, partsChosen: [3] }), true);
  // The earlier copies an import removes: those whose PDF is kept, and those whose PDF a part chosen brings.
  const withCopies = { ...sum, replace: 1, parts: sum.parts.map((p) => ({ ...p, replaces: p.part === 2 ? 3 : p.part === 3 ? 5 : 0 })) };
  assert.equal(lib.replaceCount(withCopies, { partCount: 3, partsChosen: [2] }), 4);
  assert.equal(lib.replaceCount(withCopies, { partCount: 3, partsChosen: [1] }), 1);
  assert.equal(lib.replaceCount(withCopies, { partCount: 3, partsChosen: [2, 3] }), 9);
  // Editions: the client's rule is the server's.
  for (const e of [undefined, null, '', '125', '125b', '125c', '125d', '126', '126a', 'x', ' 125C ']) {
    assert.equal(lib.editionRank(e), rules.editionRank(e), String(e));
    assert.equal(lib.editionAccepted(e), rules.editionAccepted(e), String(e));
  }
  assert.equal(lib.ARCHIVE_EDITION_MIN, rules.ARCHIVE_EDITION_MIN);
  assert.equal(lib.ARCHIVE_OLD_EDITION, rules.ARCHIVE_OLD_EDITION);
  assert.ok(!rules.editionAccepted(undefined) && !rules.editionAccepted('125b') && rules.editionAccepted('125c') && rules.editionAccepted('126'));
});

test('the window reads any part alone, and refuses an older edition', async () => {
  const lib = await load(LIB, 'lib3');
  const raw = rawPackage();
  const manifest = (edition) => JSON.stringify({
    kind: 'mims-application-archive', version: 1, edition, parts: 3, rounds: [], totals: { applications: raw.length, files: 24, bytes: 1 },
    applications: raw.map((a) => ({ import_key: a.import_key, round: a.round, round_label: a.round, email: null, bocconi_id: null, outcome: null,
      files: a.files.map((f, i) => ({ id: `f${a.import_key.slice(-4)}${i}`, kind: f.kind, path: `files/${a.round}/f${a.import_key.slice(-4)}${i}.${f.ext}`, name: f.name, bytes: f.bytes, sha256: f.sha256, part: f.part })) })),
  });
  const partFiles = (edition, part) => [
    new File([manifest(edition)], 'manifest.json'),
    ...raw.flatMap((a) => a.files.map((f, i) => ({ a, f, i })).filter(({ f }) => f.part === part).map(({ a, i, f }) => new File(['x'], `f${a.import_key.slice(-4)}${i}.${f.ext}`))),
  ];
  for (const part of [1, 2, 3]) {
    const r = await lib.readPackage(partFiles('125c', part));
    assert.deepEqual(r.partsChosen, [part]);
    assert.equal(r.partCount, 3);
    assert.equal(r.local.size, raw.flatMap((a) => a.files).filter((f) => f.part === part).length);
  }
  const both = await lib.readPackage([...partFiles('125c', 3), ...partFiles('125c', 1)]);
  assert.deepEqual(both.partsChosen, [1, 3]);
  await assert.rejects(lib.readPackage(partFiles('125b', 1)), (e) => e.message === lib.ARCHIVE_OLD_EDITION);
  await assert.rejects(lib.readPackage(partFiles(undefined, 1)), (e) => e.message === lib.ARCHIVE_OLD_EDITION);
  await assert.rejects(lib.readPackage([new File(['x'], 'f00010.pdf')]), (e) => e.message === lib.NO_MANIFEST);
});

// ── The function and the window ─────────────────────────────────────
test('application-archive: the plan decides, the editions are checked, nothing comes back', () => {
  const fn = read(FN);
  assert.equal((fn.match(/if \(!editionAccepted\(body\.edition\)\) return json\(\{ error: ARCHIVE_OLD_EDITION, old_edition: true \}, 409\);/g) ?? []).length, 3, 'plan, upload-urls and import');
  // Step 126b: told whether the package is the newest edition, the only one that changes or removes.
  assert.match(fn, /const plan = planImportChunk\(entries, \{ existing, recorded, deleted, removed, objects, pathOf, latest \}\);/);
  // Step 126: the plan also says what was attached, for the applications already kept.
  assert.match(fn, /const summary = summarisePackage\(entries, \{ kept, deleted, removed, attachedOf, valuesOf, latest: editionIsLatest\(body\.edition\) \}\);/);
  assert.match(fn, /\.select\('archive_id, file_key, kind'\)/, 'the plan knows the kind of each document kept');
  assert.match(fn, /storage_path: r\.storage_path, kind: r\.kind \}\)\);/, 'and so does the import');
  assert.match(fn, /if \(stored\.has\(w\.key\) \|\| gone\.has\(w\.import_key\) \|\| dropped\.has\(w\.key\)\) continue;/, 'no upload link for what was taken out');
  assert.match(fn, /if \(\['42P01', 'PGRST205'\]\.includes\(String\(e\?\.code \?\? ''\)\)\) return new Set\(\);/, 'before the migration, nothing taken out: the import still runs');
  const block = (name) => { const i = fn.indexOf(`if (action === '${name}')`); return fn.slice(i, fn.indexOf('\n    }\n', i)); };
  const del = block('delete');
  assert.ok(del.indexOf("from('application_archive_deleted')") > 0 && del.indexOf("from('application_archive_deleted')") < del.indexOf('.remove(paths)'), 'the key is kept before anything is deleted');
  const rm = block('remove-file');
  assert.ok(rm.indexOf("from('application_archive_removed_files')") > 0 && rm.indexOf("from('application_archive_removed_files')") < rm.indexOf('.remove([file.storage_path])'));
  const imp = block('import');
  assert.ok(imp.indexOf("from('data_backup')") > 0 && imp.indexOf("from('data_backup')") < imp.indexOf(".delete().in('id', part)"), 'the backup before the removal');
  assert.match(imp, /reason: 'Step 125c: an earlier copy the package replaced'/);
  assert.match(imp, /missing_keys: plan\.missing\.map\(\(m\) => m\.file_key\)/);
  assert.match(imp, /\.upsert\(fileRows, \{ onConflict: 'file_key', ignoreDuplicates: true \}\)/, 'a document once, even from two windows');
  assert.match(imp, /\.upsert\(fresh, \{ onConflict: 'import_key', ignoreDuplicates: true \}\)/, 'an application once, even from two windows');
});

test('the window: parts, what waits, and failures only for the folders chosen', () => {
  const win = read(IMPORT);
  assert.match(win, /data-parts-table/);
  assert.match(win, /Not chosen yet/);
  assert.match(win, /data-parts-waiting/);
  assert.match(win, /data-still-to-import/);
  assert.match(win, /data-package-complete/);
  assert.match(win, /const replacing = plan && read \? replaceCount\(plan, read\) : 0;/, 'the copies this import removes, counted for the parts chosen');
  assert.match(win, /data-unlisted-line/);
  assert.match(win, /\{result\.failed\.length > 0 && \(/, 'red only for a document of the folders chosen');
  assert.doesNotMatch(win, /result\.files_missing \+ result\.failed\.length/, 'the documents of other parts are never counted as failures');
  assert.match(win, /disabled=\{step === 'running' \|\| !planHasWork\(plan, read\)\}/);
  assert.match(win, /const another = \(\) => \{ reset\(\); input\.current\?\.click\(\); \};/, 'the picker opens inside the press');
  const lib = read(LIB);
  assert.match(lib, /const split = splitMissing\(\(r\.missing_keys \?\? \[\]\) as string\[\], local\);/);
  assert.match(lib, /action: 'import', edition, entries: chunk/);
});

// ── The database ────────────────────────────────────────────────────
test('migration: what was taken out kept by key, the check one at a time, safe twice', () => {
  const sql = read(MIGRATION);
  // Nothing deleted: the one TRUNCATE is the session's own temporary table, in the unchanged Step 125b body.
  assert.doesNotMatch(sql, /\bDELETE\s+FROM\b|\bDROP\s+TABLE\b/i);
  assert.deepEqual(sql.match(/\bTRUNCATE\s+\w+/gi), ['TRUNCATE applicant_person_keys']);
  assert.match(sql, /CREATE TEMP TABLE IF NOT EXISTS applicant_person_keys \(code text, key text\) ON COMMIT DROP;/);
  for (const t of ['application_archive_deleted', 'application_archive_removed_files']) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${t}`));
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY;`));
    assert.match(sql, new RegExp(`REVOKE ALL ON public\\.${t} FROM PUBLIC, anon, authenticated;`));
  }
  assert.equal((sql.match(/PERFORM pg_advisory_xact_lock\(hashtext\('mims:application_archive'\)\);/g) ?? []).length, 3);
  // The three functions are those of Step 125b with the lock alone added.
  const before = read('supabase/migrations/20270205090000_step125b_applicant_codes_register_check.sql');
  for (const name of ['applicant_codes_assign', 'application_archive_reconcile', 'application_archive_unlink']) {
    const grab = (src) => { const i = src.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`); return src.slice(i, src.indexOf('$$;\n', src.indexOf('AS $$', i)) + 3); };
    const now = grab(sql).replace(/  -- One run at a time \(Step 125c\)[^\n]*\n  PERFORM pg_advisory_xact_lock\(hashtext\('mims:application_archive'\)\);\n/, '');
    assert.equal(now, grab(before), name);
  }
});

test('migration on a database: twice, closed, keys checked, and two checks at once write each correction once', { skip: !PG && 'MIMS_PG not set' }, async () => {
  const release = await holdTestLock();
  try { await onDatabase(); } finally { await release(); }
});

async function onDatabase() {
  psql(['-q', '-f', join(ROOT, 'supabase/migrations/20270205090000_step125b_applicant_codes_register_check.sql')]);
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  const closed = psql(['-At', '-q'], `
SELECT bool_and(relrowsecurity) FROM pg_class WHERE relname IN ('application_archive_deleted', 'application_archive_removed_files');
SELECT NOT has_table_privilege('authenticated', 'public.application_archive_deleted', 'SELECT') AND NOT has_table_privilege('anon', 'public.application_archive_removed_files', 'INSERT');
SELECT bool_and(position('pg_advisory_xact_lock' in prosrc) > 0) FROM pg_proc WHERE proname IN ('applicant_codes_assign', 'application_archive_reconcile', 'application_archive_unlink');
`).trim().split('\n');
  assert.deepEqual(closed, ['t', 't', 't']);
  assert.throws(() => psql(['-q'], "BEGIN; INSERT INTO application_archive_deleted (import_key) VALUES ('not a key'); ROLLBACK;"), /check constraint/);
  assert.throws(() => psql(['-q'], "BEGIN; INSERT INTO application_archive_removed_files (file_key) VALUES ('2024-fall:form:abcd1234'); ROLLBACK;"), /check constraint/);
  // Two checks against the register at once, on made-up data committed for the moment of the test.
  const tag = Array.from({ length: 8 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
  const key = `2031-fall:form:${tag}`;
  try {
    psql(['-q'], `
INSERT INTO people (code, first_name, surname, name_key) VALUES ('', 'Quintessa', 'Ravelstone${tag}', '');
INSERT INTO roster_entries (person_id, semester_key, role_label, division_key) SELECT id, '2031-fall', 'Analyst', 'quant' FROM people WHERE surname = 'Ravelstone${tag}';
INSERT INTO application_archive (import_key, round_key, round_label, full_name, outcome, preferences, keep_until, source)
VALUES ('${key}', '2031-fall', 'Fall 2031', 'Ravelstone${tag} Quintessa', 'rejected', '{quant}', '2036-01-15', 'form');`);
    await Promise.all([1, 2, 3].map(() => psqlAsync('psql', [PG, '-v', 'ON_ERROR_STOP=1', '-At', '-c', 'SELECT public.application_archive_reconcile();'])));
    const out = psql(['-At'], `SELECT count(*), count(DISTINCT field) FROM application_archive_corrections c JOIN application_archive x ON x.id = c.archive_id WHERE x.import_key = '${key}';`).trim();
    assert.equal(out, '3|3', 'outcome, division and name, each once');
  } finally {
    psql(['-q'], `
DELETE FROM application_archive WHERE import_key = '${key}';
DELETE FROM people WHERE surname = 'Ravelstone${tag}';`);
  }
}

// ── Words ───────────────────────────────────────────────────────────
test('help panel, manual, How To Use and AGENTS say it; no em dash; nothing in the browser\'s storage', async () => {
  const guide = await load('src/lib/workspace-guide.ts', 'guide');
  const topic = guide.GUIDE.find((g) => g.key === 'applications-archive').topics.find((t) => t.id === 'import');
  assert.match(topic.body, /each part is imported on its own, in any order/);
  assert.match(topic.body, /never a failure: it waits for its part/);
  assert.match(topic.body, /never brought back by a later import/);
  assert.match(topic.body, /removed only once the PDF is kept/);
  const manual = await load('src/lib/workspace-manual.ts', 'manual');
  assert.match(manual.PAGE_DETAIL['applications-archive'].detail.join(' '), /Step 125c: each part of the package carries the whole manifest/);
  assert.match(read('src/components/admin/HowToUse.tsx'), /'Importing past rounds by parts \(Step 125c\): /);
  const agents = read('AGENTS.md');
  assert.match(agents, /since Step 125c every import decided by `planImportChunk`/);
  assert.match(agents, /`scripts\/step125c\.test\.mjs`/);
  for (const f of [MIGRATION, FN, RULES, LIB, IMPORT, 'scripts/step125c.test.mjs']) {
    const src = read(f);
    assert.ok(!src.includes(EM_DASH), f);
    if (f.startsWith('src/')) assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB/, f);
  }
});
