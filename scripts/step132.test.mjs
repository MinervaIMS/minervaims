// Step 132: the three things the President's recording showed.
// Each test fails if its fix is undone.
//
//   1  A tab older than the latest publication recovers on the loader:
//      the error screen is never drawn while the reload is on its way
//      (the app's boundary and the Workspace's page boundary alike).
//   2  One look behind the white cards a visit: the beams on the page's
//      own dark colour, or the still stripes where the beams cannot run,
//      never one after the other; and the scene can fail without taking
//      the page with it.
//   3  Log Out lands on the website, with no sign-in page on the way.
//
// And two things the check of Step 131 on main found:
//   4  Settings, System health timed out on the live data: its function
//      now reads the scheduler's log once, and no further than 60,000
//      lines;
//   5  the error log's function keeps Lovable Cloud's CORS helper at the
//      pinned version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step132-test');
mkdirSync(CACHE, { recursive: true });
let n = 0;
/** A fresh copy of a module each time: the recovery keeps state between calls. */
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', packages: 'external',
    alias: { '@': join(ROOT, 'src') }, define: { 'import.meta.env': '{"DEV":false,"PROD":true}' }, logLevel: 'silent',
  });
  n += 1;
  return import(`${pathToFileURL(out).href}?${Date.now()}-${n}`);
};
const PG = process.env.MIMS_PG;
const psql = (input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', '-At'], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
const DIST = process.env.DIST ? (process.env.DIST.startsWith('/') ? process.env.DIST : join(ROOT, process.env.DIST)) : null;

/** A browser's worth of globals for the recovery: a tab's storage and its address. */
const tab = ({ href = 'https://example.org/workspace/dashboard', stored = null, storage = true } = {}) => {
  const kept = new Map(stored === null ? [] : [['__module_reload_attempted__', String(stored)]]);
  const replaced = [];
  const sessionStorage = storage
    ? { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } }
    : { getItem: () => { throw new Error('storage is closed'); }, setItem: () => { throw new Error('storage is closed'); }, removeItem: () => { throw new Error('storage is closed'); } };
  const state = { href };
  const window = {
    location: { get href() { return state.href; }, replace: (u) => { replaced.push(u); } },
    history: { state: null, replaceState: (_s, _t, u) => { state.href = String(u); } },
  };
  globalThis.window = window;
  globalThis.sessionStorage = sessionStorage;
  delete globalThis.caches;
  return { kept, replaced, state };
};
const STALE = new Error('Failed to fetch dynamically imported module: https://example.org/assets/MinervaWorkspace-abc123.js');
const ORDINARY = new TypeError("Cannot read properties of undefined (reading 'name')");

// ---------------------------------------------------------------- 1
test('a stale tab is recognised, reloaded once per call and at most twice in all', async () => {
  // The first failure: a reload is still possible, and starting it replaces the address once.
  let t = tab();
  let R = await load('src/lib/module-recovery.ts', 'recovery');
  assert.equal(R.recoveryFor(STALE), true, 'a missing file is a stale tab while a reload can still be tried');
  assert.equal(R.recoveryFor(ORDINARY), false, 'an ordinary error is not');
  assert.equal(R.reloadPending(), false, 'asking starts nothing');
  assert.equal(t.replaced.length, 0);
  assert.equal(R.recover(STALE), true);
  assert.equal(R.reloadPending(), true);
  assert.equal(t.replaced.length, 1);
  assert.match(t.replaced[0], /^https:\/\/example\.org\/workspace\/dashboard\?module-reload=\d+$/);
  assert.equal(t.kept.get('__module_reload_attempted__'), '1');
  assert.equal(R.recover(STALE), true, 'a second caller is told one is on its way');
  assert.equal(t.replaced.length, 1, 'and no second reload is started');
  assert.equal(R.recover(ORDINARY), false, 'an ordinary error never reloads');

  // Two reloads did not help: the tries are used up, so the reader is told.
  t = tab({ stored: 2 });
  R = await load('src/lib/module-recovery.ts', 'recovery');
  assert.equal(R.recoveryFor(STALE), false, 'after two reloads the loader would wait for nothing');
  assert.equal(R.recover(STALE), false);
  assert.equal(t.replaced.length, 0);

  // Storage closed: the address counts instead, so there is still no loop.
  t = tab({ storage: false });
  R = await load('src/lib/module-recovery.ts', 'recovery');
  assert.equal(R.recoveryFor(STALE), true);
  assert.equal(R.recover(STALE), true);
  assert.equal(t.replaced.length, 1);
  t = tab({ storage: false, href: 'https://example.org/auth?module-reload=1797000000000' });
  R = await load('src/lib/module-recovery.ts', 'recovery');
  assert.equal(R.recoveryFor(STALE), false, 'a page that is already a recovery reload has had its try');
  assert.equal(R.recover(STALE), false);

  // Once the app has drawn: the counter starts again and the address is clean.
  t = tab({ stored: 1, href: 'https://example.org/auth?module-reload=1797000000000&next=1' });
  R = await load('src/lib/module-recovery.ts', 'recovery');
  R.recoveryDone();
  assert.equal(t.kept.has('__module_reload_attempted__'), false);
  assert.equal(t.state.href, 'https://example.org/auth?next=1');
  delete globalThis.window;
  delete globalThis.sessionStorage;
});

test('while the reload is on its way the app draws the loader, never the error screen', () => {
  const main = read('src/main.tsx');
  // Chosen while the fallback is being picked, so not even one frame of the error screen is drawn.
  assert.match(main, /static getDerivedStateFromError\(error: unknown\): ModuleRecoveryBoundaryState \{\s*return \{ failed: true, recovering: recoveryFor\(error\) \};\s*\}/);
  const render = main.slice(main.indexOf('  render() {'), main.indexOf('// Suspend viewport scaling'));
  const loader = render.indexOf('if (this.state.recovering) {');
  const screen = render.indexOf('data-app-error');
  assert.ok(loader > 0 && screen > loader, 'the loader is answered before the error screen');
  assert.match(render, /<div data-recovering>\s*<PageLoader \/>\s*<\/div>/);
  // The reload is started once the error is committed; if it never arrives the reader is told after all.
  assert.match(main, /const onItsWay = recover\(error, info\.componentStack \?\? ""\);/);
  assert.match(main, /this\.giveUp = window\.setTimeout\(\(\) => this\.setState\(\{ recovering: false \}\), RECOVERY_WAIT_MS\);/);
  assert.match(main, /componentWillUnmount\(\) \{\s*window\.clearTimeout\(this\.giveUp\);/);
  // A failure nobody caught reloads without changing what is on screen.
  assert.match(main, /window\.addEventListener\("error", \(e\) => \{\s*if \(isRecoverableModuleError\(/);
  assert.match(main, /window\.addEventListener\("unhandledrejection", \(e\) => \{\s*if \(isRecoverableModuleError\(errorDetails\(e\.reason\)\)\) tryReload\(\);/);
  // The recovery's rules are in one file.
  assert.doesNotMatch(main, /sessionStorage|MAX_RELOADS|location\.replace/);
  const recovery = read('src/lib/module-recovery.ts');
  assert.match(recovery, /export const RECOVERY_WAIT_MS = 8000;/);
});

test('a Workspace page whose code is gone waits on the Workspace loader, then reloads', () => {
  const page = read('src/components/admin/WorkspacePageBoundary.tsx');
  assert.match(page, /import \{ recover, recoveryFor, RECOVERY_WAIT_MS \} from '@\/lib\/module-recovery';/);
  assert.match(page, /return \{ failed: true, recovering: recoveryFor\(error\) \};/);
  assert.match(page, /if \(recover\(error, info\.componentStack \?\? ''\)\) \{\s*this\.giveUp = window\.setTimeout\(\(\) => this\.setState\(\{ recovering: false \}\), RECOVERY_WAIT_MS\);\s*return;\s*\}/, 'a stale tab is reloaded and not reported as an error');
  const render = page.slice(page.indexOf('  render() {'));
  assert.ok(render.indexOf('if (this.state.recovering) return <div data-recovering>{this.props.waiting ?? null}</div>;') < render.indexOf('data-page-error'), 'the loader is answered before the panel');
  assert.match(page, /props\.resetKey !== state\.key \? \{ failed: false, recovering: false, key: props\.resetKey \} : null/, 'a new page starts clean');
  const ws = read('src/pages/MinervaWorkspace.tsx');
  assert.equal((ws.match(/<WorkspacePageBoundary resetKey=.* waiting=\{<WorkspaceLoader \/>\}>\n/g) ?? []).length, 2, 'the computer and the phone layouts both pass the loader');
});

// ---------------------------------------------------------------- 2
test('one look behind a card a visit: the beams or the stripes, never both, never neither', async () => {
  const G = await load('src/lib/card-ground.ts', 'card-ground');
  assert.equal(G.CARD_GROUND_LOOK, 'beams', 'the original beams are shipped; the stripes are the alternative kept ready');
  let cases = 0;
  for (const look of ['beams', 'stripes']) {
    for (const motion of [true, false]) for (const webgl of [true, false]) for (const light of [true, false]) for (const failed of [true, false]) {
      const g = G.cardGround(look, { motion, webgl, light, failed });
      assert.notEqual(g.scene, g.stripes, `exactly one look: ${JSON.stringify({ look, motion, webgl, light, failed })}`);
      assert.equal(g.scene, look === 'beams' && motion && webgl && !light && !failed);
      cases += 1;
    }
  }
  assert.equal(cases, 32);
  assert.equal(G.SCENE_WAIT_MS, 6000);

  const bg = read('src/components/shared/BeamsBackground.tsx');
  // Asked on the first render, so the first frame is already the right ground.
  assert.match(bg, /const \[motion, setMotion\] = useState\(\(\) => !reducedMotion\(\)\);/);
  assert.match(bg, /webgl: CARD_GROUND_LOOK === 'beams' && webglAvailable\(\),\s*light: perfMode\(\) === 'lite',/);
  assert.match(bg, /const ground = cardGround\(CARD_GROUND_LOOK, \{ motion, webgl: able\.webgl, light: able\.light, failed \}\);/);
  // The stripes are drawn only as the look itself, never under the scene.
  assert.equal((bg.match(/<AmbientGround /g) ?? []).length, 1);
  assert.match(bg, /\{ground\.stripes && \(\s*<div className=\{stillFromTheStart \? 'absolute inset-0' : 'card-ground-late absolute inset-0'\}>\s*<AmbientGround kind="beams" \/>\s*<\/div>\s*\)\}/);
  assert.match(bg, /\{ground\.scene && show && \(\s*<SceneBoundary onFail=\{\(\) => setFailed\(true\)\}>\s*<Suspense fallback=\{null\}>/);
  // A scene that has not drawn in time is not coming: the stripes stand in for good.
  assert.match(bg, /if \(!paintedRef\.current\) setFailed\(true\); \}, MOUNT_DELAY_MS \+ SCENE_WAIT_MS\);/);
  // Where the beams cannot run, their code is never fetched: the import sits behind ground.scene.
  assert.match(bg, /const Beams = lazy\(\(\) => import\('\.\/Beams'\)\);/);
  assert.match(bg, /data-card-ground=\{ground\.scene \? 'beams' : 'stripes'\}/);

  const css = read('src/index.css');
  assert.match(css, /@keyframes card-ground-late \{ from \{ opacity: 0; \} to \{ opacity: 1; \} \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.card-ground-late \{ animation: none; \}\s*\}/);
});

test('the scene can fail without taking the page with it', () => {
  const bg = read('src/components/shared/BeamsBackground.tsx');
  const boundary = bg.slice(bg.indexOf('class SceneBoundary'), bg.indexOf('export function BeamsBackground'));
  assert.match(boundary, /static getDerivedStateFromError\(\) \{\s*return \{ failed: true \};/);
  assert.match(boundary, /componentDidCatch\(error: Error\) \{\s*this\.props\.onFail\(\);/);
  assert.match(boundary, /reportError\(error, 'error'\);/, 'a renderer that throws is logged; a removed file is left out by the reporter');
  assert.match(boundary, /return this\.state\.failed \? null : this\.props\.children;/);
  // Scenery never reloads the page under the reader.
  assert.doesNotMatch(bg, /module-recovery|tryReload|location\.(reload|replace)/);
  // The reporter leaves a removed file out unless a boundary of the app caught it.
  assert.match(read('src/lib/error-reporter.ts'), /if \(MODULE_FAILURE\.test\(message\) && kind !== 'render'\) return;/);
});

test('the scene needs three.js and its renderer and nothing else', () => {
  const beams = read('src/components/shared/Beams.tsx');
  const imports = [...beams.matchAll(/^import [^;]*? from '([^']+)';/gm)].map((m) => m[1]);
  const outside = imports.filter((i) => !i.startsWith('.') && !i.startsWith('@/'));
  assert.deepEqual(outside.sort(), ['@react-three/fiber', 'react', 'three']);
  assert.match(beams, /const CAMERA = \{ position: \[0, 0, 20\] as \[number, number, number\], fov: 30 \};/);
  assert.match(beams, /<Canvas\s+dpr=\{\[1, 1\.5\]\}\s+camera=\{CAMERA\}/);
  // Step 133: the scene's own elements are made by a call, never written as tags (see step133.test.mjs).
  assert.match(beams, /\{three\('group', \{ rotation: \[0, 0, THREE\.MathUtils\.degToRad\(rotation\)\] \},/);
  assert.match(beams, /import \{ webglAvailable \} from '@\/lib\/card-ground';/);
  // Nothing else in the app reaches for the helper library or a file inside three.js.
  const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []));
  for (const f of walk('src')) {
    const s = read(f);
    assert.doesNotMatch(s, /from ['"]@react-three\/drei['"]|from ['"]three\/src\//, `${f} keeps to three.js and its renderer`);
  }
  // The preview's development server knows the scene's two libraries from the start.
  assert.match(read('vite.config.ts'), /include: \["react", "react-dom", "react-dom\/client", "react\/jsx-runtime", "react\/jsx-dev-runtime", "three", "@react-three\/fiber"\],/);
});

// ---------------------------------------------------------------- 3
test('Log Out lands on the website, with no sign-in page on the way', () => {
  const ws = read('src/pages/MinervaWorkspace.tsx');
  // The address first; the account is signed out as the Workspace leaves the screen.
  assert.match(ws, /const logOut = useCallback\(\(\) => \{\s*leavingRef\.current = true;\s*resetMyApplication\(\);\s*navigate\('\/'\);\s*\}, \[navigate\]\);/);
  assert.match(ws, /useLayoutEffect\(\(\) => \(\) => \{\s*if \(leavingRef\.current\) void signOutRef\.current\(\);\s*\}, \[\]\);/);
  // The gate that sends a signed-out reader to sign-in stands down while Log Out is under way.
  assert.match(ws, /if \(!user\) \{\s*\/\/ Log Out is already taking the reader to the website\.\s*if \(leavingRef\.current\) return;\s*navigate\('\/auth', \{ state: \{ from: wantedPathRef\.current \} \}\);/);
  assert.equal((ws.match(/onSignOut=\{logOut\}/g) ?? []).length, 1, 'the phone layout');
  assert.equal((ws.match(/onClick=\{logOut\}/g) ?? []).length, 1, 'the computer layout');
  assert.doesNotMatch(ws, /await signOut\(\); navigate\('\/'\)/, 'never the account first and the address second');
  // An expired session still goes to sign-in, as it always has.
  assert.match(ws, /signOut\(\)\.then\(\(\) => navigate\('\/auth', \{ state: \{ from: WORKSPACE_BASE, sessionExpired: true \} \}\)\);/);
});

// ---------------------------------------------------------------- 4
const HEALTH = 'supabase/migrations/20270326090000_step132_system_health_fast.sql';

test('System health reads the scheduler\'s log once, a bounded way, and builds no command from text', () => {
  const sql = read(HEALTH);
  const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.system_health()'));
  // One walk of the primary key from the newest line, and no further than 60,000 lines.
  assert.match(fn, /WITH recent AS MATERIALIZED \(\s*SELECT r\.runid, r\.jobid, r\.status, r\.start_time\s*FROM cron\.job_run_details r\s*ORDER BY r\.runid DESC\s*LIMIT 60000\s*\)/);
  assert.equal((fn.match(/FROM cron\.job_run_details/g) ?? []).length, 1, 'the log is named once: no pass per job');
  assert.doesNotMatch(fn, /LATERAL/);
  assert.doesNotMatch(fn, /WHERE r2?\.jobid = j\.jobid/, 'never a search of the log by job: it has no index for one');
  // Where the reading stopped, so the page never claims a week it did not see.
  assert.match(fn, /'jobs_since', CASE WHEN v_jobs_whole THEN NULL ELSE v_jobs_since END/);
  // The email log once, not twice.
  assert.equal((fn.match(/FROM public\.email_send_log/g) ?? []).length, 1);
  // No command built from text in a function that runs with the owner's rights.
  assert.doesNotMatch(fn.replace(/GRANT EXECUTE/g, ''), /\bEXECUTE\b|format\(/);
  // As before: the four roles, no recipient, no job's error text, closed to visitors.
  assert.match(fn, /r\.role::text IN \('admin', 'president', 'vice_president', 'head_of_operations'\)/);
  assert.match(fn, /USING ERRCODE = '42501';/);
  assert.doesNotMatch(fn.replace(/^\s*--.*$/gm, ''), /return_message|recipient_email|user_id\s*,|metadata|\.command\b/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.system_health\(\) FROM PUBLIC, anon;\nGRANT EXECUTE ON FUNCTION public\.system_health\(\) TO authenticated;/);
  // It replaces a function and touches no table.
  assert.doesNotMatch(sql.replace(/^--.*$/gm, ''), /\b(DROP|DELETE|TRUNCATE|ALTER TABLE|CREATE TABLE|INSERT|UPDATE)\b/);
});

test('the page says how far back the log was read', async () => {
  // The reader's helpers, with the database client stood in for.
  const stub = join(CACHE, 'client-stub.mjs');
  writeFileSync(stub, 'export const supabase = { rpc: async () => ({ data: null, error: null }) };\n');
  const out = join(CACHE, 'system-health.mjs');
  buildSync({
    entryPoints: [join(ROOT, 'src/lib/system-health.ts')], bundle: true, outfile: out, format: 'esm', platform: 'node', packages: 'external',
    alias: { '@/integrations/supabase/client': stub, '@': join(ROOT, 'src') }, define: { 'import.meta.env': '{"DEV":false,"PROD":true}' }, logLevel: 'silent',
  });
  const H = await import(`${pathToFileURL(out).href}?${Date.now()}`);
  const now = '2026-12-12T12:00:00.000Z';
  const job = { name: 'weekly', schedule: '0 7 * * 1', active: true, last_run: null, last_status: null, runs_24h: 0, failed_24h: 0, failed_7d: 0 };
  // The whole week was read: the old words.
  assert.deepEqual(H.jobsWindow({ jobs_since: null, generated_at: now }), { since: null, label: 'Failed, 7 days' });
  assert.deepEqual(H.jobsWindow({ jobs_since: '2026-11-20T08:00:00.000Z', generated_at: now }), { since: null, label: 'Failed, 7 days' }, 'read further back than a week');
  assert.equal(H.jobResult(job), 'No run in 7 days');
  // Three days were read: the column and the job say since when.
  const short = H.jobsWindow({ jobs_since: '2026-12-09T07:57:44.000Z', generated_at: now });
  assert.deepEqual(short, { since: '2026-12-09T07:57:44.000Z', label: 'Failed since 9 Dec' });
  assert.equal(H.jobResult(job, short.since), 'No run since 9 Dec');
  assert.equal(H.jobResult({ ...job, last_status: 'failed' }, short.since), 'Failed');
  assert.equal(H.jobResult({ ...job, active: false }, short.since), 'Paused');
  assert.equal(H.readHealth({ jobs_since: '2026-12-09T07:57:44.000Z' }).jobs_since, '2026-12-09T07:57:44.000Z');
  assert.equal(H.readHealth({}).jobs_since, null);
  const page = read('src/components/admin/SettingsSystemHealth.tsx');
  assert.match(page, /const logWindow = jobsWindow\(health\);/);
  assert.match(page, /\{logWindow\.label\}<\/th>/);
  assert.match(page, /\{jobResult\(j, logWindow\.since\)\}/);
  assert.match(page, /\{logWindow\.since && \(\s*<p className="mt-3 text-xs text-muted-foreground" data-health-window>/);
});

test('on a log of 70,000 lines the function answers, counts and stops where it says', { skip: !PG && 'set MIMS_PG to check the database' }, () => {
  psql(read(HEALTH));
  psql(read(HEALTH));
  // A stand-in for the scheduler's two tables inside one transaction, undone at the end.
  const out = psql(`BEGIN;
CREATE SCHEMA IF NOT EXISTS cron;
CREATE TABLE IF NOT EXISTS cron.job (jobid bigserial PRIMARY KEY, schedule text, command text, jobname text UNIQUE, active boolean DEFAULT true);
DELETE FROM cron.job;
CREATE TABLE cron.job_run_details (jobid bigint, runid bigserial PRIMARY KEY, job_pid int, database text, username text, command text, status text, return_message text, start_time timestamptz, end_time timestamptz);
INSERT INTO cron.job (jobid, schedule, command, jobname) VALUES (9001, '5 seconds', 'SELECT 1', 'queue'), (9002, '0 8 * * *', 'SELECT 2', 'daily'), (9003, '0 7 * * 1', 'SELECT 3', 'weekly'), (9004, '0 3 * * *', 'SELECT 4', 'never');
-- Oldest first, as a log is written: one weekly run eight days ago, then five-second and daily runs up to now.
INSERT INTO cron.job_run_details (jobid, command, status, return_message, start_time) VALUES (9003, 'SELECT 3', 'succeeded', '1 row', now() - interval '8 days');
INSERT INTO cron.job_run_details (jobid, command, status, return_message, start_time)
SELECT CASE WHEN g % 17280 = 0 THEN 9002 ELSE 9001 END, 'SELECT 1',
       CASE WHEN g % 17280 = 0 THEN 'failed' WHEN g > 69990 THEN 'failed' ELSE 'succeeded' END,
       'ERROR: synthetic text naming someone@example.org', now() - (70000 - g) * interval '5 seconds'
  FROM generate_series(1, 70000) g;
INSERT INTO auth.users (id, email) VALUES ('13200000-0000-4000-8000-0000000000c1','p132@example.org'), ('13200000-0000-4000-8000-0000000000c2','a132@example.org') ON CONFLICT DO NOTHING;
INSERT INTO public.user_roles (user_id, role) VALUES ('13200000-0000-4000-8000-0000000000c1','president'), ('13200000-0000-4000-8000-0000000000c2','analyst');
SET LOCAL role authenticated;
SET LOCAL statement_timeout = '8s';
SELECT set_config('request.jwt.claim.sub','13200000-0000-4000-8000-0000000000c1', true);
CREATE TEMP TABLE h ON COMMIT DROP AS SELECT public.system_health() AS j;
SELECT 'known=' || (j->>'jobs_known') || ' jobs=' || jsonb_array_length(j->'jobs') FROM h;
SELECT 'since_set=' || ((j->>'jobs_since') IS NOT NULL) || ' since_recent=' || ((j->>'jobs_since')::timestamptz > now() - interval '4 days') FROM h;
SELECT 'job=' || (x->>'name') || ' last=' || coalesce(x->>'last_status', 'none') || ' f24=' || (x->>'failed_24h') || ' f7=' || (x->>'failed_7d') || ' runs24=' || (x->>'runs_24h') FROM h, jsonb_array_elements(j->'jobs') x ORDER BY x->>'name';
SELECT 'leaks=' || (j::text LIKE '%example.org%') FROM h;
SELECT set_config('request.jwt.claim.sub','13200000-0000-4000-8000-0000000000c2', true);
DO $$ BEGIN PERFORM public.system_health(); RAISE NOTICE 'analyst=open'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'analyst=refused'; END $$;
RESET role;
ROLLBACK;`);
  assert.match(out, /known=true jobs=4/);
  assert.match(out, /since_set=true since_recent=true/, '60,000 of the 70,001 lines were read, and the answer says so');
  // The queue: its last ten runs failed; a day holds 17,280 of its runs.
  assert.match(out, /job=queue last=failed f24=10 f7=10 runs24=1727\d/);
  // The daily job: the four runs within the lines read all failed, one of them in the last 24 hours.
  assert.match(out, /job=daily last=failed f24=1 f7=4 runs24=1/);
  // The weekly job ran before the lines read, and a job that never ran: no run, no failure, no error.
  assert.match(out, /job=weekly last=none f24=0 f7=0 runs24=0/);
  assert.match(out, /job=never last=none f24=0 f7=0 runs24=0/);
  assert.match(out, /leaks=false/, 'a job\'s error text never leaves the database');
});

// ---------------------------------------------------------------- the error log's function
test('the error log takes its CORS headers from the pinned client, as Lovable Cloud asks', () => {
  // Lovable Cloud deploys a function only with the client's own CORS helper.
  // When it applied Step 131 it added that import at a floating version;
  // the rule is an exact one (AGENTS.md, scripts/step128.test.mjs).
  const fn = read('supabase/functions/client-errors/index.ts');
  assert.match(fn, /import \{ corsHeaders \} from 'npm:@supabase\/supabase-js@2\.119\.2\/cors';/);
  assert.doesNotMatch(fn, /supabase-js@2\/cors/);
  assert.doesNotMatch(fn, /const corsHeaders = \{/);
  assert.match(fn, /if \(req\.method === 'OPTIONS'\) return new Response\('ok', \{ headers: corsHeaders \}\);/);
});

// ---------------------------------------------------------------- the build
test('the built site carries the quiet recovery and the one ground', { skip: DIST && existsSync(DIST) ? false : 'set DIST to a production build' }, () => {
  const assets = readdirSync(join(DIST, 'assets'));
  const js = (name) => readFileSync(join(DIST, 'assets', name), 'utf8');
  const entry = assets.filter((f) => /^index-.*\.js$/.test(f)).map(js).join('\n');
  assert.ok(entry.includes('data-recovering'), 'the entry draws the loader while it recovers');
  assert.ok(entry.includes('module-reload'));
  const ground = assets.filter((f) => /^BeamsBackground-.*\.js$/.test(f));
  assert.equal(ground.length, 1);
  assert.ok(js(ground[0]).includes('data-card-ground'));
  const scene = assets.filter((f) => /^Beams-.*\.js$/.test(f));
  assert.equal(scene.length, 1, 'the scene is still a file of its own, fetched after the card');
  assert.ok(!js(ground[0]).includes('WebGLRenderer'), 'three.js is not in the file the card pages start with');
});

// ---------------------------------------------------------------- house rules
test('Step 132 adds no em dash, keeps its rules and tells members what changed', () => {
  for (const f of [
    'scripts/step132.test.mjs', 'src/lib/module-recovery.ts', 'src/lib/card-ground.ts', 'src/main.tsx',
    'src/components/shared/BeamsBackground.tsx', 'src/components/shared/Beams.tsx', 'src/components/admin/WorkspacePageBoundary.tsx',
  ]) {
    assert.ok(!read(f).includes(String.fromCharCode(0x2014)), `${f} has no em dash`);
  }
  const agents = read('AGENTS.md');
  assert.match(agents, /scripts\/step132\.test\.mjs/);
  assert.match(agents, /src\/lib\/module-recovery\.ts/);
  assert.match(agents, /src\/lib\/card-ground\.ts/);
  assert.match(agents, /CARD_GROUND_LOOK/);
  const how = read('src/components/admin/HowToUse.tsx');
  assert.match(how, /Step 132/);
});
