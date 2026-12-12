// =====================================================================
// STEP 124: Role Permissions changed by the President, one source for
// every layer; the tickets refined and the stub torn; a section's pages
// on a phone; Copied and Sent; the fixes of pages 1 to 7. Then pages 17
// to 23: the story's role screen and its card on Membership with Share on
// Instagram, Career inside Minerva redrawn, the Time Machine centred on a
// phone, and the commitment as one sentence with where the member is.
//
//   node --test scripts/step124.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step124.test.mjs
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
const CACHE = join(ROOT, 'node_modules', '.cache', 'step124-test');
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
const MIGRATION = 'supabase/migrations/20270122090000_step124_role_access.sql';
// Step 127 redefines the page rules and labels and adds the recruiting pages' defaults.
const ROLE_127 = 'supabase/migrations/20270305090100_step127_role_access_open.sql';
// Step 128 merges the advisors into the alumni: their defaults and the roles a change may name.
const M128 = 'supabase/migrations/20270312090000_step128_security.sql';
const sqlCase = (sql, fn) => {
  const i = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`);
  assert.ok(i > 0, `${fn} is defined`);
  return sql.slice(i, sql.indexOf('$$;', i));
};

// ── 1. Role Permissions: what may change, the same in the code and the database ──

test('the defaults the database keeps are the code\'s table, row for row, and none is Edit', async () => {
  const R = await load('src/lib/access/role-access.ts', 'role-access');
  const sql = read(MIGRATION);
  const from = sql.indexOf('WITH v(role, resource, level) AS (VALUES');
  const to = sql.indexOf('), gone AS (', from);
  assert.ok(from > 0 && to > from);
  const rowsOf = (text) => [...text.matchAll(/\('([a-z_]+)', '([a-z-]+)', '([a-z]+)'\)/g)].map((m) => [`${m[1]}|${m[2]}`, m[3]]);
  // Step 127 adds the recruiting pages' rows; a page no longer editable keeps its rows, unread.
  const s127 = read(ROLE_127);
  const added = s127.slice(s127.indexOf('INSERT INTO public.role_access_defaults'), s127.indexOf('ON CONFLICT (role, resource) DO UPDATE SET level = EXCLUDED.level;'));
  assert.ok(added.length > 100, 'Step 127 seeds the recruiting pages');
  const rows = new Map([...rowsOf(sql.slice(from, to)), ...rowsOf(added)]);
  // Step 128: the advisor rows go and the alumni rows are the President's list.
  const s128 = read(M128);
  assert.match(s128, /DELETE FROM public\.role_access_defaults WHERE role IN \('advisor', 'silent_advisor'\);/);
  const at128 = s128.indexOf('INSERT INTO public.role_access_defaults (role, resource, level) VALUES');
  const alumni128 = rowsOf(s128.slice(at128, s128.indexOf('ON CONFLICT (role, resource) DO UPDATE SET level = EXCLUDED.level;', at128)));
  assert.ok(alumni128.length > 10 && alumni128.every(([k]) => k.startsWith('alumni|')));
  for (const k of [...rows.keys()]) if (/^(advisor|silent_advisor)\|/.test(k)) rows.delete(k);
  for (const [k, l] of alumni128) rows.set(k, l);
  const seeded = [...rows].filter(([k]) => R.PAGE_RULES[k.split('|')[1]]).map(([k, l]) => `${k}|${l}`).sort();
  for (const [k] of rowsOf(added)) assert.match(k, /\|applications-(screening|interview-calendar|calls)$/, k);
  const expected = [];
  for (const role of R.EDITABLE_ROLES) {
    for (const res of Object.keys(R.PAGE_RULES)) {
      const level = R.defaultLevel(role, res);
      if (level !== 'none') expected.push(`${role}|${res}|${level}`);
    }
  }
  assert.deepEqual(seeded, expected.sort());
  assert.ok(seeded.length > 300, 'the whole table');
  assert.ok(!seeded.some((r) => r.endsWith('|edit')), 'Reset to the default always offers a level the window has');
});

test('the database checks the same rules: editable roles, page rules, labels', async () => {
  const R = await load('src/lib/access/role-access.ts', 'role-access');
  const L = await load('src/lib/roles.ts', 'roles');
  const sql = read(MIGRATION);
  // The page rules and labels as Step 127 last wrote them.
  const rule = sqlCase(read(ROLE_127), 'ws_page_rule');
  const byRule = {};
  for (const m of rule.matchAll(/WHEN p_resource IN \(([^)]*)\) THEN '([a-z_]+)'/g)) byRule[m[2]] = [...m[1].matchAll(/'([a-z-]+)'/g)].map((x) => x[1]).sort();
  const codeRules = {};
  for (const [k, v] of Object.entries(R.PAGE_RULES)) (codeRules[v] ??= []).push(k);
  for (const k of Object.keys(codeRules)) codeRules[k].sort();
  assert.deepEqual(byRule, codeRules);
  // Step 127: People > Members can be given any level.
  assert.deepEqual(byRule.hide, ['ops-newsletter', 'people-rosters', 'reports-archive', 'reports-divisions', 'reports-upload', 'website-pages']);
  assert.deepEqual(byRule.view_max, ['settings-roles']);
  // The page and role names the history and the Activity Log say.
  const labels = Object.fromEntries([...sqlCase(read(ROLE_127), 'ws_page_label').matchAll(/WHEN '([a-z-]+)' THEN '([^']+)'/g)].map((m) => [m[1], m[2]]));
  // Step 127: Invites is locked, but keeps its name for the changes already in the history.
  assert.deepEqual(labels, { ...R.PAGE_NAMES, 'people-invites': R.FIXED_NAMES['people-invites'] });
  for (const k of Object.keys(R.PAGE_RULES)) assert.ok(R.PAGE_NAMES[k], `${k} has a name`);
  const roles = Object.fromEntries([...sqlCase(sql, 'ws_role_label').matchAll(/WHEN '([a-z_]+)' THEN '([^']+)'/g)].map((m) => [m[1], m[2]]));
  // Step 128: the advisor's label stays, for the changes already in the history.
  assert.deepEqual(Object.keys(roles).filter((r) => r !== 'advisor'), R.EDITABLE_ROLES);
  for (const r of R.EDITABLE_ROLES) assert.equal(roles[r], L.roleLabel(r), r);
  // The roles role_access_apply accepts, as Step 128 last wrote it.
  const apply = sqlCase(read(M128), 'role_access_apply');
  const accepted = [...apply.match(/IF v_role <> ALL \(ARRAY\[([^\]]*)\]\)/)[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual(accepted, R.EDITABLE_ROLES);
  assert.deepEqual(Object.keys(R.LOCKED_ROLES).sort(), ['admin', 'candidate', 'member', 'pending', 'president']);
  for (const r of R.EDITABLE_ROLES) assert.ok(!(r in R.LOCKED_ROLES), `${r} is not both`);
  assert.match(apply, /IF NOT public\.role_access_can_edit\(v_uid\) THEN/);
  assert.match(apply, /IF v_rule = 'view_max' AND v_level = 'manage' THEN/);
  assert.match(apply, /IF public\.ws_level_rank\(v_level\) > public\.ws_level_rank\(v_default\) THEN/);
  assert.match(apply, /DELETE FROM public\.role_access_changes WHERE role = v_role AND resource = v_res;/, 'a cell set back to the default is no longer a change');
  // The grid shows exactly the roles there are: each editable or locked.
  const grid = read('src/components/admin/RolePermissionsTable.tsx');
  const shown = [...grid.match(/const ROLES: \{ key: AppRole; label: string \}\[\] = \[([\s\S]*?)\];/)[1].matchAll(/key: '([a-z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...shown].sort(), [...R.EDITABLE_ROLES, ...Object.keys(R.LOCKED_ROLES)].sort());
});

test('what a cell offers: any level, View at most, only down to hidden, nothing on a fixed page or a locked role', async () => {
  const R = await load('src/lib/access/role-access.ts', 'role-access');
  const order = { none: 0, view: 1, edit: 2, manage: 3 };
  for (const role of R.EDITABLE_ROLES) {
    for (const [res, rule] of Object.entries(R.PAGE_RULES)) {
      const offered = R.allowedLevels(role, res);
      if (rule === 'any') assert.deepEqual(offered, ['none', 'view', 'manage']);
      else if (rule === 'view_max') assert.deepEqual(offered, ['none', 'view']);
      else {
        const d = R.defaultLevel(role, res);
        assert.ok(offered.every((l) => order[l] <= order[d]), `${role} on ${res}: never above ${d}`);
        assert.ok(offered.includes('none'));
      }
    }
    // Step 127: the recruiting pages open; Invites and Declarations join the locked ones.
    for (const fixed of ['my-role', 'my-membership', 'my-commitment', 'dashboard', 'welcome', 'settings-users', 'settings-activity', 'people-invites', 'settings-declarations', 'applications-joiners', 'applications-archive']) {
      assert.deepEqual(R.allowedLevels(role, fixed), [], `${fixed} is fixed`);
    }
  }
  for (const locked of Object.keys(R.LOCKED_ROLES)) assert.deepEqual(R.allowedLevels(locked, 'calendar'), [], `${locked} is locked`);
  assert.deepEqual(R.allowedLevels('head_of_equity', 'calendar'), ['none', 'view', 'manage'], 'a stored alias is its role');
});

test('the menu and the edge functions read the same changes the same way', async () => {
  const M = await load('src/lib/access/matrix.ts', 'matrix');
  const R = await load('src/lib/access/role-access.ts', 'role-access');
  const E = await load('supabase/functions/_shared/access.ts', 'edge-access');
  const roles = ['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_division', 'head_of_equity', 'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'head_of_media', 'media_analyst', 'operations_analyst', 'head_of_operations', 'advisor', 'silent_advisor', 'alumni', 'member', 'pending', 'candidate'];
  const pages = [...new Set([...Object.keys(R.PAGE_RULES), 'my-role', 'dashboard', 'welcome', 'settings-users', 'settings-activity', 'applications-screening', 'nope'])];
  // No change: the client answers as before, with or without the argument.
  E.setAccessChanges([]);
  for (const a of roles) for (const p of pages) {
    assert.equal(M.resolveLevel([a], p, {}), M.resolveLevel([a], p), `${a} ${p}`);
    assert.equal(M.resolveLevel([a], p), E.resolveLevel([a], p), `client and edge, ${a} ${p}`);
  }
  // Random changes: the two layers agree.
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const keys = Object.keys(R.PAGE_RULES);
  let compared = 0;
  for (let trial = 0; trial < 40; trial += 1) {
    const rows = [];
    for (let k = 0; k < 20; k += 1) {
      const role = R.EDITABLE_ROLES[Math.floor(rnd() * R.EDITABLE_ROLES.length)];
      const resource = keys[Math.floor(rnd() * keys.length)];
      const lv = R.allowedLevels(role, resource);
      rows.push({ role, resource, level: lv[Math.floor(rnd() * lv.length)] });
    }
    E.setAccessChanges(rows);
    const ch = R.changesFromRows(rows);
    for (const a of roles) for (const b of [null, 'analyst', 'head_of_operations']) {
      const set = b ? [a, b] : [a];
      for (const p of pages) { compared += 1; assert.equal(M.resolveLevel(set, p, ch), E.resolveLevel(set, p), `${set} ${p}`); }
    }
  }
  assert.ok(compared > 50000);
  // A function's own list: today's list for a role nobody changed, the change for one that was.
  E.setAccessChanges([]);
  assert.equal(E.allowsWithDefaults(['analyst'], null, ['calendar'], 'manage', ['president']), false);
  assert.equal(E.allowsWithDefaults(['president'], null, ['calendar'], 'manage', ['president']), true);
  E.setAccessChanges([{ role: 'analyst', resource: 'calendar', level: 'manage' }, { role: 'vice_president', resource: 'calendar', level: 'view' }]);
  assert.equal(E.allowsWithDefaults(['analyst'], null, ['calendar'], 'manage', ['president']), true, 'given by the President');
  assert.equal(E.allowsWithDefaults(['vice_president'], null, ['calendar'], 'manage', ['vice_president']), false, 'taken by the President');
  assert.equal(E.allowsWithDefaults(['head_of_equity'], null, ['calendar'], 'manage', []), false, 'an alias follows its role');
  E.setAccessChanges([{ role: 'head_of_division', resource: 'calendar', level: 'manage' }]);
  assert.equal(E.allowsWithDefaults(['head_of_equity'], null, ['calendar'], 'manage', []), true);
  assert.deepEqual(E.rolesOnPage(['head_of_division', 'analyst'], 'calendar'), ['head_of_division', 'analyst']);
  E.setAccessChanges([{ role: 'analyst', resource: 'calendar', level: 'none' }]);
  assert.deepEqual(E.rolesOnPage(['analyst', 'member'], 'calendar'), ['member'], 'a page hidden from a role leaves it out');
  E.setAccessChanges([]);
});

test('every layer reads the changes: the menu, the functions and their own lists', () => {
  const auth = read('src/contexts/AuthContext.tsx');
  assert.match(auth, /rpc\('my_role_access'\)/);
  assert.match(read('src/hooks/useAccess.ts'), /resolveLevel\(roleValues, resource, accessChanges\)/);
  const activity = read('supabase/functions/_shared/activity.ts');
  assert.match(activity, /await primeAccessChanges\(\(\) => createClient\(/, 'every audited function reads the changes first');
  assert.match(read('supabase/functions/applicant-preview/index.ts'), /await primeAccessChanges\(supabase\);/);
  const access = read('supabase/functions/_shared/access.ts');
  assert.match(access, /export async function primeAccessChanges/);
  assert.match(access, /rpc\('my_role_access'\)|from\('role_access_changes'\)/);
  // The functions that kept a list of their own now let the President's changes decide.
  for (const [fn, page] of [
    ['admin-calendar', 'calendar'], ['admin-aod', 'events-on-display'], ['admin-funds', 'reports-funds'], ['admin-fees', 'ops-fee'],
    ['admin-treasury', 'ops-treasury'], ['admin-history', 'website-history'], ['admin-testimonials', 'website-testimonials'],
    ['admin-auto-emails', 'ops-auto-emails'], ['admin-alumni', 'people-alumni'], ['admin-readings', 'website-readings'], ['admin-members', 'people-members'],
  ]) {
    const src = read(`supabase/functions/${fn}/index.ts`);
    assert.match(src, new RegExp(`allowsWithDefaults\\([\\s\\S]{0,160}?\\['${page}'\\]`), `${fn} lets a change on ${page} decide`);
  }
  const files = read('supabase/functions/admin-files/index.ts');
  assert.match(files, /scopeFrom\(onPage\('reports-upload'\)\)/);
  assert.match(files, /'Upload Report is not open to your role'/);
  // Who may change, and the record of it.
  const reg = read('supabase/functions/_shared/activity-registry.ts');
  assert.match(reg, /role_access_apply: 'role_access_history'/);
  assert.match(reg, /role_access_undo: 'role_access_history'/);
  for (const f of ['src/lib/activity-sentences.ts', 'supabase/functions/_shared/activity-sentences.ts']) {
    assert.match(read(f), /'table:role_access_history:create': \['Changed what a role can do: \{n\}', 'Changed what a role can do'\]/, f);
  }
  const sql = read(MIGRATION);
  assert.match(sql, /CREATE TRIGGER role_access_history_audit\s+AFTER INSERT ON public\.role_access_history\s+FOR EACH ROW EXECUTE FUNCTION public\.audit_client_write\('Settings', 'Role Permissions', 'role_access_history', 'summary'\);/);
  for (const fn of ['role_access_apply(jsonb, bigint)', 'role_access_undo(bigint)', 'role_access_overview()', 'my_role_access()']) {
    assert.ok(sql.includes(`REVOKE ALL ON FUNCTION public.${fn} FROM PUBLIC, anon;`), `${fn} is closed to visitors`);
  }
  for (const t of ['role_access_defaults', 'role_access_changes', 'role_access_history']) {
    assert.ok(sql.includes(`REVOKE ALL ON public.${t} FROM PUBLIC, anon, authenticated;`), `${t} is closed to the browser`);
  }
  // A SECURITY DEFINER function answers about its caller only, or for the
  // server, with the guard its live version has (drizzle 0041, 0055, 0060).
  for (const [fn, guard] of [
    ['can_manage_calendar', '(uid = auth.uid() OR auth.uid() IS NULL)'],
    ['sees_event_places', '(uid = auth.uid() OR auth.uid() IS NULL)'],
    ['member_division_read', '(_user_id = auth.uid() OR auth.uid() IS NULL)'],
    ['members_full_read', "(_user_id = auth.uid() OR auth.role() = 'service_role')"],
  ]) {
    assert.ok(sqlCase(sql, fn).includes(guard), `${fn} keeps its guard`);
  }
});

test('Role Permissions: a cell opens a window; History has Undo; the page fits a phone', () => {
  const page = read('src/components/admin/RolePermissionsTable.tsx');
  assert.match(page, /data-cell=\{`\$\{c\.role\}:\$\{it\.key\}`\}/);
  assert.match(page, /data-cell-window/);
  assert.match(page, /rpc\('role_access_apply'/);
  assert.match(page, /rpc\('role_access_undo'/);
  assert.match(page, /const canEdit = !!overview\?\.can_edit && access\.canManage\('settings-roles'\);/);
  assert.match(page, /Reset to \{LEVEL_NAMES\[def\]\}/);
  assert.match(read('src/lib/mobile-policy.ts'), /'settings-roles'/, 'checked at 360 and 390 pixels');
});

test('on a database: refused unless the President, the rules held, every layer follows, Undo', { skip: !PG && 'MIMS_PG not set' }, () => {
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  const out = psql(['-qAt'], `
BEGIN;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
CREATE TEMP TABLE tu (uid uuid, role text, division text);
INSERT INTO tu VALUES
 (gen_random_uuid(), 'president', 'board'), (gen_random_uuid(), 'vice_president', 'board'), (gen_random_uuid(), 'analyst', 'equity'),
 (gen_random_uuid(), 'head_of_operations', 'operations'), (gen_random_uuid(), 'alumni', 'none'), (gen_random_uuid(), 'media_analyst', 'media'),
 (gen_random_uuid(), 'head_of_division', 'equity'), (gen_random_uuid(), 'head_of_equity', 'equity');
INSERT INTO auth.users (id, email) SELECT uid, role || '@t.example' FROM tu;
INSERT INTO public.user_roles (user_id, role, division) SELECT uid, role::public.app_role, division::public.org_division FROM tu ON CONFLICT DO NOTHING;
CREATE TEMP TABLE out (n serial, k text, v text);
CREATE FUNCTION pg_temp.as_user(p_role text) RETURNS void LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub', (SELECT uid::text FROM tu WHERE role = p_role), true); $$;
CREATE FUNCTION pg_temp.uid(p_role text) RETURNS uuid LANGUAGE sql AS $$ SELECT uid FROM tu WHERE role = p_role $$;
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE p_sql; RETURN 'ok'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE; END $$;
SELECT pg_temp.as_user('head_of_operations'); INSERT INTO out (k, v) SELECT 'hoo treasury before', public.ws_views(pg_temp.uid('head_of_operations'), 'ops-treasury')::text;
SELECT pg_temp.as_user('vice_president'); INSERT INTO out (k, v) SELECT 'vp calendar before', public.can_manage_calendar(pg_temp.uid('vice_president'))::text;
SELECT pg_temp.as_user('head_of_division'); INSERT INTO out (k, v) SELECT 'hod members before', public.members_full_read(pg_temp.uid('head_of_division'))::text;
SELECT pg_temp.as_user('vice_president');
INSERT INTO out (k, v) SELECT 'vp apply', pg_temp.try($q$SELECT public.role_access_apply('[{"role":"analyst","resource":"events-archive","level":"view"}]')$q$);
INSERT INTO out (k, v) SELECT 'vp overview', pg_temp.try($q$SELECT public.role_access_overview()$q$);
SELECT pg_temp.as_user('analyst');
INSERT INTO out (k, v) SELECT 'analyst overview', pg_temp.try($q$SELECT public.role_access_overview()$q$);
SELECT pg_temp.as_user('president');
INSERT INTO out (k, v) SELECT 'locked role', pg_temp.try($q$SELECT public.role_access_apply('[{"role":"president","resource":"ops-fee","level":"none"}]')$q$);
INSERT INTO out (k, v) SELECT 'fixed page', pg_temp.try($q$SELECT public.role_access_apply('[{"role":"analyst","resource":"my-role","level":"none"}]')$q$);
INSERT INTO out (k, v) SELECT 'recruiting', pg_temp.try($q$SELECT public.role_access_apply('[{"role":"analyst","resource":"applications-screening","level":"view"}]')$q$);
INSERT INTO out (k, v) SELECT 'roles in full', pg_temp.try($q$SELECT public.role_access_apply('[{"role":"vice_president","resource":"settings-roles","level":"manage"}]')$q$);
INSERT INTO out (k, v) SELECT 'raise hide-only', pg_temp.try($q$SELECT public.role_access_apply('[{"role":"analyst","resource":"people-members","level":"manage"}]')$q$);
INSERT INTO out (k, v) SELECT 'one bad, none applied', pg_temp.try($q$SELECT public.role_access_apply('[{"role":"analyst","resource":"events-archive","level":"view"},{"role":"analyst","resource":"my-role","level":"none"}]')$q$);
INSERT INTO out (k, v) SELECT 'changes after refusals', (SELECT count(*)::text FROM public.role_access_changes);
INSERT INTO out (k, v) SELECT 'apply', pg_temp.try($q$SELECT public.role_access_apply('[
  {"role":"analyst","resource":"events-archive","level":"view"},
  {"role":"head_of_operations","resource":"ops-treasury","level":"none"},
  {"role":"alumni","resource":"ops-fee","level":"view"},
  {"role":"analyst","resource":"calendar","level":"manage"},
  {"role":"vice_president","resource":"calendar","level":"view"},
  {"role":"media_analyst","resource":"events-attendance","level":"none"},
  {"role":"head_of_division","resource":"people-members","level":"none"},
  {"role":"vice_president","resource":"people-rosters","level":"view"},
  {"role":"vice_president","resource":"settings-roles","level":"none"}
]')$q$);
INSERT INTO out (k, v) SELECT 'changes', (SELECT count(*)::text FROM public.role_access_changes);
INSERT INTO out (k, v) SELECT 'history', (SELECT count(*)::text FROM public.role_access_history);
INSERT INTO out (k, v) SELECT 'summary', (SELECT summary FROM public.role_access_history WHERE role = 'analyst' AND resource = 'events-archive');
INSERT INTO out (k, v) SELECT 'activity', (SELECT count(*)::text FROM public.activity_logs WHERE entity_type = 'role_access_history');
INSERT INTO out (k, v) SELECT 'back to default', pg_temp.try($q$SELECT public.role_access_apply('[{"role":"analyst","resource":"calendar","level":"view"}]')$q$);
INSERT INTO out (k, v) SELECT 'changes after default', (SELECT count(*)::text FROM public.role_access_changes);
SELECT pg_temp.as_user('head_of_operations'); INSERT INTO out (k, v) SELECT 'hoo treasury after', public.ws_views(pg_temp.uid('head_of_operations'), 'ops-treasury')::text;
SELECT pg_temp.as_user('alumni'); INSERT INTO out (k, v) SELECT 'alumni fee after', public.ws_views(pg_temp.uid('alumni'), 'ops-fee')::text;
SELECT pg_temp.as_user('vice_president'); INSERT INTO out (k, v) SELECT 'vp calendar after', public.can_manage_calendar(pg_temp.uid('vice_president'))::text;
SELECT pg_temp.as_user('media_analyst'); INSERT INTO out (k, v) SELECT 'media places after', public.sees_event_places(pg_temp.uid('media_analyst'))::text;
SELECT pg_temp.as_user('head_of_division'); INSERT INTO out (k, v) SELECT 'hod members after', public.members_full_read(pg_temp.uid('head_of_division'))::text;
SELECT pg_temp.as_user('head_of_equity'); INSERT INTO out (k, v) SELECT 'legacy head after', public.members_full_read(pg_temp.uid('head_of_equity'))::text;
SELECT pg_temp.as_user('analyst'); INSERT INTO out (k, v) SELECT 'analyst own changes', public.my_role_access()::text;
SELECT pg_temp.as_user('vice_president'); INSERT INTO out (k, v) SELECT 'vp roles page after', public.ws_views(pg_temp.uid('vice_president'), 'settings-roles')::text;
SELECT set_config('request.jwt.claim.sub', '', true);
INSERT INTO out (k, v) SELECT 'vp roster after', (public.roster_access(pg_temp.uid('vice_president')) ->> 'can_edit');
INSERT INTO out (k, v) SELECT 'fee list', array_to_string(public.ws_view_roles('ops-fee'), ',');
SELECT pg_temp.as_user('president');
INSERT INTO out (k, v) SELECT 'undo', pg_temp.try(format('SELECT public.role_access_undo(%s)', (SELECT id FROM public.role_access_history WHERE role = 'head_of_operations' AND resource = 'ops-treasury')));
SELECT pg_temp.as_user('head_of_operations'); INSERT INTO out (k, v) SELECT 'hoo treasury after undo', public.ws_views(pg_temp.uid('head_of_operations'), 'ops-treasury')::text;
INSERT INTO out (k, v) SELECT 'undo row', (SELECT (undo_of IS NOT NULL)::text || ' ' || summary FROM public.role_access_history ORDER BY id DESC LIMIT 1);
SELECT k || '=' || v FROM out ORDER BY n;
ROLLBACK;
`);
  const got = Object.fromEntries(out.trim().split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  assert.equal(got['hoo treasury before'], 'true');
  assert.equal(got['vp calendar before'], 'true');
  assert.equal(got['hod members before'], 'true');
  assert.equal(got['vp apply'], '42501', 'only the President and the association account');
  assert.equal(got['vp overview'], 'ok', 'the Vice-President reads the page');
  assert.equal(got['analyst overview'], '42501');
  for (const k of ['locked role', 'fixed page', 'recruiting', 'roles in full', 'raise hide-only', 'one bad, none applied']) assert.equal(got[k], '22023', k);
  assert.equal(got['changes after refusals'], '0', 'all or nothing');
  assert.equal(got.apply, 'ok');
  assert.equal(got.changes, '9');
  assert.equal(got.history, '9');
  assert.equal(got.summary, 'Analyst · Events > Event Archive: Hidden to View');
  assert.equal(got.activity, '9', 'each change in the Activity Log');
  assert.equal(got['back to default'], 'ok');
  assert.equal(got['changes after default'], '8', 'the default is no change');
  assert.equal(got['hoo treasury after'], 'false');
  assert.equal(got['alumni fee after'], 'true');
  assert.equal(got['vp calendar after'], 'false');
  assert.equal(got['media places after'], 'false');
  assert.equal(got['hod members after'], 'false');
  assert.equal(got['legacy head after'], 'false', 'a stored alias follows its role');
  assert.match(got['analyst own changes'], /"resource": "events-archive"/);
  assert.doesNotMatch(got['analyst own changes'], /ops-treasury/, 'only the caller\'s own roles');
  assert.equal(got['vp roles page after'], 'false');
  assert.equal(got['vp roster after'], 'false', 'View on Time Machine: no corrections');
  assert.match(got['fee list'], /(^|,)alumni(,|$)/);
  assert.equal(got.undo, 'ok');
  assert.equal(got['hoo treasury after undo'], 'true');
  assert.match(got['undo row'], /^true Head of Operations · Operations > Treasury: Hidden to Full$/);
});

// ── 2. The tickets ──────────────────────────────────────────────────

test('tickets: notches cut out, the shadow from the frame, the light that moves, the print on the frame', () => {
  const ticket = read('src/components/admin/events/EventTicket.tsx');
  assert.match(ticket, /<div ref=\{frame\} className="ticket-frame relative flex w-full flex-1 flex-col" data-ticket-frame data-motion>/);
  assert.match(ticket, /useTiltLight\(frame, true\);/);
  assert.match(ticket, /className="ticket-paper ticket-notched /);
  assert.match(ticket, /style=\{\{ '--stub': STUB \} as CSSProperties\}/);
  assert.match(ticket, /<span aria-hidden className="lit lit--gloss">/);
  assert.doesNotMatch(ticket, /ticket-glare/, 'the old glare read variables nobody writes any more');
  assert.doesNotMatch(ticket, /rounded-full bg-background/, 'no white discs');
  assert.match(ticket, /function Perforation\(\) \{/);
  const css = read('src/index.css');
  assert.match(css, /\.ticket-notched \{\s*--notch: 0\.7rem;\s*-webkit-mask:/);
  assert.match(css, /\.ticket-frame \{\s*filter:\s*drop-shadow/);
  assert.doesNotMatch(css, /\.ticket-glare \{/);
  assert.match(css, /\[data-print-wait\] > \.ticket-frame \{ opacity: 0; \}/);
  assert.match(css, /\[data-printing\] > \.ticket-frame \{ animation: ticket-print/);
  assert.doesNotMatch(css, /\[data-printing\] > article/);
  // The workspace takes box shadows off anything named *shadow*: the frame's is a filter.
  assert.doesNotMatch(css.match(/\.ticket-frame \{[^}]*\}/)[0], /box-shadow/);
});

test('the stub is torn: the newest ticket only, within two weeks, once a session, in memory', () => {
  const ticket = read('src/components/admin/events/EventTicket.tsx');
  assert.match(ticket, /const ARRIVE_LAND_MS = 1980;/);
  assert.match(ticket, /function ArrivingTicket\(/);
  assert.match(ticket, /className="ticket-stub-torn /);
  assert.match(ticket, /if \(!w \|\| !s \|\| prefersLessMotion\(\)\) \{ cb\.current\.onDone\(\); return undefined; \}/);
  assert.match(ticket, /visibility: arrivingTicket\?\.id === t\.id \? 'hidden' : undefined,/);
  const page = read('src/components/admin/events/MyEvents.tsx');
  assert.match(page, /const TORN = new Set<string>\(\);/);
  assert.match(page, /const FRESH_DAYS = 14;/);
  assert.match(page, /const newest = collection\?\.attended\[0\] \?\? null;/);
  assert.match(page, /onArrived=\{\(\) => \{ if \(arriving\) TORN\.add\(arriving\); setArriving\(null\); \}\}/);
  assert.doesNotMatch(page, /localStorage|sessionStorage/);
  const css = read('src/index.css');
  assert.match(css, /\.ticket-stub-torn \{\s*-webkit-mask:/);
  // The story's pictures draw the same torn ticket: its words are unchanged.
  const used = ticket.slice(ticket.indexOf('export function UsedTicket'), ticket.indexOf('export function AwaitingTicket'));
  assert.match(used, /className="ticket-torn ticket-paper ticket-paper--torn /);
  assert.doesNotMatch(used, /No\. /, 'no number added to a collected ticket');
});

// ── 3. A section's pages on a phone or a tablet ─────────────────────

test('the marker glides: leading edge first, never thinner than the smaller page, lands exactly', async () => {
  const C = await load('src/lib/mobile-chips.ts', 'chips');
  assert.equal(C.MOBILE_CHIP_LOOK, 'line');
  for (const look of ['line', 'capsule']) {
    for (const [a, b] of [[{ x: 10, w: 60 }, { x: 220, w: 90 }], [{ x: 300, w: 120 }, { x: 12, w: 48 }], [{ x: 40, w: 80 }, { x: 140, w: 30 }]]) {
      assert.deepEqual(C.chipSpanAt(a, b, 0, look), a);
      assert.deepEqual(C.chipSpanAt(a, b, 1, look), b);
      let prev = a;
      for (let i = 1; i <= 40; i += 1) {
        const s = C.chipSpanAt(a, b, i / 40, look);
        assert.ok(s.w >= Math.min(a.w, b.w) - 1e-9, 'never thinner');
        const right = b.x > a.x;
        // Both edges travel one way only.
        if (right) { assert.ok(s.x >= prev.x - 1e-9 && s.x + s.w >= prev.x + prev.w - 1e-9); }
        else { assert.ok(s.x <= prev.x + 1e-9 && s.x + s.w <= prev.x + prev.w + 1e-9); }
        prev = s;
      }
      // Across a real gap it stretches on its way.
      const gap = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
      if (gap > Math.max(a.w, b.w)) assert.ok(C.chipSpanAt(a, b, 0.4, look).w > Math.max(a.w, b.w), 'it stretches across the gap on its way');
    }
  }
});

test('the phone shell: words with no boxes, one marker moved with transform, the row slides itself', () => {
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.match(shell, /useChipGlide\(chipRow, chipMarker, MOBILE_CHIP_LOOK, activeChipKey, activeSectionKey\);/);
  assert.doesNotMatch(shell, /useGlideTab|data-glide-pill/);
  assert.match(shell, /className=\{`ws-chip relative z-\[1\] inline-flex items-center whitespace-nowrap px-3 h-11 font-body text-sm /);
  assert.doesNotMatch(shell, /whitespace-nowrap px-3 h-11 border/, 'no boxes');
  assert.match(shell, /row\.scrollLeft = Math\.max\(0, chip\.offsetLeft - \(row\.clientWidth - chip\.offsetWidth\) \/ 2\);/);
  assert.match(shell, /row\.scrollLeft = from \+ \(to - from\) \* \(1 - Math\.pow\(1 - u, 3\)\);/);
  assert.doesNotMatch(shell, /\.scrollIntoView\(/);
  const hook = read('src/components/admin/motion/useChipGlide.ts');
  assert.doesNotMatch(hook, /style\.width|style\.left|width:/, 'transform only');
  assert.match(hook, /el\.animate\(frames, \{ duration: ms, easing: 'linear' \}\)/);
  assert.match(hook, /prefersLessMotion\(\)/);
  const css = read('src/index.css');
  const block = css.slice(css.indexOf("A SECTION'S PAGES ON A PHONE OR A TABLET (Step 124"));
  assert.ok(block.length > 100);
  assert.doesNotMatch(block, /transition:[^;]*width/);
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{\s*\.ws-chip \{ transition: none; \}/);
});

// ── 4. Copied and Sent ──────────────────────────────────────────────

test('Copied: every copy button of the workspace answers on the button pressed', () => {
  const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : d.name.endsWith('.tsx') ? [`${dir}/${d.name}`] : []));
  const copying = walk('src/components/admin').filter((f) => /navigator\.clipboard\.writeText/.test(read(f)));
  assert.ok(copying.length >= 5);
  for (const f of copying) {
    if (f.endsWith('ResourceManager.tsx')) continue; // its buttons are QuickCopy and SheetCopy (library/)
    assert.match(read(f), /CopyMark/, `${f} answers a copy with CopyMark`);
  }
  for (const f of ['src/components/admin/library/LibraryParts.tsx', 'src/components/admin/library/ItemSheet.tsx']) assert.match(read(f), /<CopyMark /, f);
  const forms = read('src/components/admin/forms/InternalForms.tsx');
  assert.equal((forms.match(/<CopyMark /g) ?? []).length, 2, 'the row and the open form');
  assert.match(read('src/components/admin/ResourceManager.tsx'), /const ok = await copyText\(text\);/, 'a tick only for a copy that worked');
});

test('Sent: the event registration and the newsletter answer with the moment, the same for every address', () => {
  const reg = read('src/pages/EventRegister.tsx');
  for (const kind of ['waitlist', 'registered']) assert.match(reg, new RegExp(`<div className="sent-in text-center" role="status" data-event-sent="${kind}">`));
  assert.equal((reg.match(/className="sent-stamp /g) ?? []).length, 2);
  assert.equal((reg.match(/className="sent-line /g) ?? []).length, 2);
  const footer = read('src/components/layout/Footer.tsx');
  assert.match(footer, /data-newsletter-sent/);
  assert.match(footer, /<span className="sent-line">Thank you for subscribing\.<\/span>/);
  assert.doesNotMatch(footer, /already subscribed/i, 'the form never tells a stranger who subscribed');
  assert.match(footer, /if \(error && error\.code !== '23505'\) \{/);
  assert.match(read('src/pages/InternalFormPage.tsx'), /className="sent-in mb-6 /);
});

// ── 5. Pages 1 to 7 ─────────────────────────────────────────────────

test('pages 1 to 7: spacing, the light, the band, fewer words, the email kind, the white band, My Events', async () => {
  // 1. The Alumni page's sections at the site's usual spacing.
  for (const f of ['src/pages/Alumni.tsx', 'src/components/alumni/AlumniCallsCarousel.tsx', 'src/components/AlumniGlobe.tsx']) {
    assert.doesNotMatch(read(f), /mb-section-wide/, f);
  }
  // 2. The certificate's light is felt, not painted on.
  const tilt = read('src/components/admin/motion/useTiltLight.ts');
  assert.doesNotMatch(tilt, /--glare-[xyo]|setProperty/);
  assert.match(tilt, /const TILT_MS = 140;/);
  assert.match(read('src/components/admin/profile/CertificatePreview.tsx'), /className="lit lit--paper"/);
  assert.match(read('src/components/admin/motion/MemberCard.tsx'), /lit lit--pearl/);
  // 3. The section menu's band lives inside the item chosen.
  const glide = read('src/components/admin/motion/useGlideMarker.ts');
  assert.match(glide, /band\.animate\(/);
  assert.match(read('src/pages/MinervaWorkspace.tsx'), /\{isActive && glide && \(\s*<span aria-hidden="true" className="ws-glide" data-ws-glide data-motion>/);
  // 4. Brainteasers: one button, then two.
  const bt = read('src/components/admin/career/brainteasers/ProblemPanel.tsx');
  assert.match(bt, /Show the solution/);
  assert.match(bt, /aria-label="How did it go"/);
  assert.doesNotMatch(bt, /Give it a real try first|Be honest with yourself/);
  // 5. The report emails are Reports.
  const K = await load('src/lib/email-kinds.ts', 'kinds');
  assert.equal(K.emailKind('ws_report_media_coverage'), 'reports');
  assert.equal(K.emailKind('ws_report_upload_thanks'), 'reports');
  assert.ok(K.EMAIL_KINDS.some((k) => k.key === 'reports' && k.label === 'Reports'));
  // 6. The phone menu's white layer is mounted only while it is open.
  const header = read('src/components/layout/Header.tsx');
  assert.match(header, /\{overlayMounted && \(/);
  // 7. My Events: the title alone, and no count.
  const mine = read('src/components/admin/events/MyEvents.tsx');
  // Step 127: in the body font (`quiet`).
  assert.match(mine, /<EmptyState icon=\{<CalendarCheck className="h-5 w-5" \/>\} title="Nothing open for registration right now" quiet \/>/);
  assert.doesNotMatch(mine, /data-ticket-count/);
});

test('O: into the archive, after the server has published, with no seal', () => {
  const o = read('src/components/admin/motion/IntoTheArchive.tsx');
  assert.match(o, /\[data-glide="reports-archive"\], \[data-glide-tab="reports-archive"\]/);
  assert.doesNotMatch(o, /import [^;]*(seal|logo)|SealGathers/i, 'no seal is drawn');
  assert.match(o, /<img src=\{cover\} alt="" /, 'the cover the page showed is what travels');
  assert.match(o, /if \(prefersLessMotion\(\)\) \{ done\.current\(\); return undefined; \}/);
  assert.match(read('src/components/admin/ReportUpload.tsx'), /\{pressed && <IntoTheArchive /);
});

// ── 6. Words ────────────────────────────────────────────────────────

test('help, manual, How To Use and rules say what changed; no em dash in what this step wrote', () => {
  const guide = read('src/lib/workspace-guide.ts');
  for (const id of ["id: 'change'", "id: 'what-follows'", "id: 'fixed'", "id: 'hide-only'", "id: 'history'", "id: 'into-the-archive'"]) assert.ok(guide.includes(id), id);
  assert.match(guide, /Events, Fees, Membership, Reports and Recruiting/);
  const manual = read('src/lib/workspace-manual.ts');
  assert.match(manual, /Step 124: the President and the association account change the table here/);
  const how = read('src/components/admin/HowToUse.tsx');
  for (const w of ['Role Permissions (Step 124)', 'Your tickets, refined (Step 124)', 'The pages of a section on a phone or a tablet (Step 124)', 'Copied (Step 124)', 'Sent (Step 124)']) assert.ok(how.includes(w), w);
  const agents = read('AGENTS.md');
  for (const w of ['role_access_apply', 'primeAccessChanges', 'allowsWithDefaults', '.ticket-notched', 'useChipGlide', 'MOBILE_CHIP_LOOK', 'CopyMark', 'sent-stamp']) assert.ok(agents.includes(w), w);
  for (const f of [
    MIGRATION, 'src/lib/access/role-access.ts', 'src/components/admin/RolePermissionsTable.tsx', 'src/hooks/useAccess.ts',
    'src/components/admin/events/EventTicket.tsx', 'src/components/admin/events/MyEvents.tsx', 'src/lib/mobile-chips.ts',
    'src/components/admin/motion/useChipGlide.ts', 'src/components/admin/MobileWorkspaceShell.tsx', 'src/components/admin/motion/CopyMark.tsx',
    'src/components/admin/motion/IntoTheArchive.tsx', 'src/components/admin/motion/MemberCard.tsx', 'src/components/admin/motion/useTiltLight.ts',
    'src/components/admin/motion/useGlideMarker.ts', 'src/pages/EventRegister.tsx', 'src/components/layout/Footer.tsx',
    'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx', 'AGENTS.md', 'scripts/step124.test.mjs',
  ]) {
    assert.ok(!read(f).includes(EM_DASH), `${f}: no em dash`);
  }
  // Older files that already held a few in their comments: this step added none.
  const count = (f) => read(f).split(EM_DASH).length - 1;
  for (const [f, before] of [['src/lib/access/matrix.ts', 6], ['supabase/functions/_shared/access.ts', 1], ['src/contexts/AuthContext.tsx', 1], ['src/index.css', 20]]) {
    assert.ok(count(f) <= before, `${f}: no em dash added`);
  }
  const css = read('src/index.css');
  assert.ok(!css.slice(css.indexOf('STEP 124: THE MOMENTS SHIPPED')).includes(EM_DASH));
});

// ── 7. Pages 17 to 23 ───────────────────────────────────────────────

const COMMIT_MIGRATION = 'supabase/migrations/20270122090100_step124_commitment_status_story.sql';

test('the commitment: one sentence, a new version, the first wording still read', async () => {
  const T = await load('src/lib/declaration-text.ts', 'declaration-text');
  const now = T.commitmentText('Fall 2027', 'confirmed');
  assert.equal(now.version, 'semester-commitment-2027-2');
  assert.equal(now.agreement, 'I have read the above and I confirm my commitment for this semester to the activities of Minerva Investment Management Society.');
  assert.deepEqual(now.clauses, [], 'no numbered points');
  assert.equal(now.intro, '');
  // Declining keeps its own words, the first wording's, and its version.
  assert.equal(T.commitmentText('Fall 2027', 'declined').version, 'semester-commitment-2027-1');
  const first = T.textOfSignature('semester-commitment-2027-1', 'Fall 2026', 'confirmed');
  assert.equal(first.version, 'semester-commitment-2027-1');
  assert.ok(first.clauses.length > 0, 'an answer given on the first wording still reads it');
  assert.equal(read('src/lib/declaration-text.ts'), read('supabase/functions/_shared/declaration-text.ts'), 'one file, mirrored');
  // The words shown around it are never part of what is signed.
  const words = read('src/lib/declaration-text.ts');
  for (const w of ['not to a particular role', 'stepping back later', 'holding a place']) assert.ok(!words.includes(w), w);
});

test('where the member is: three answers, mirrored, recorded and set only among themselves', async () => {
  assert.equal(read('src/lib/commitment-presence.ts'), read('supabase/functions/_shared/commitment-presence.ts'), 'one file, mirrored');
  const P = await load('src/lib/commitment-presence.ts', 'presence');
  assert.deepEqual([...P.PRESENCE], ['active', 'one_semester_pause', 'on_exchange'], 'in the order the President put them');
  assert.deepEqual(P.PRESENCE.map((p) => P.PRESENCE_LABEL[p]), ['Active', 'On one-semester leave', 'On exchange']);
  for (const no of ['alumni', 'expelled', '', null, 'ACTIVE']) assert.equal(P.isPresence(no), false, String(no));
  const fn = read('supabase/functions/declarations/index.ts');
  assert.match(fn, /typeof body\.status === 'string' && \(PRESENCE as readonly string\[\]\)\.includes\(body\.status\)/);
  assert.match(fn, /return json\(\{ error: 'Choose active, on one-semester leave or on exchange\.' \}, 400\);/);
  assert.match(fn, /\.update\(\{ membership_status: presence \}\)\.eq\('id', member\.id\)\.in\('membership_status', \[\.\.\.PRESENCE\]\)/, 'never over alumni or expelled');
  assert.match(fn, /if \(\(PRESENCE as readonly string\[\]\)\.includes\(member\.membership_status\) && member\.membership_status !== presence\)/);
  assert.match(fn, /you confirm your commitment\$\{presence \? `, \$\{PRESENCE_RECEIPT\[presence\]\}` : ''\}/, 'the receipt says it');
  assert.match(read('src/components/admin/CommitmentBoard.tsx'), /data-commitment-presence/);
});

test('the commitment page: one tick, the status before the name, the role apart, a quiet decline', () => {
  const panel = read('src/components/admin/CommitmentPanel.tsx');
  assert.doesNotMatch(panel, /Armchair|PLACE_HOLD|data-commitment-hold/, 'no sofa, no line beside I confirm');
  assert.match(panel, /data-commitment-tick[\s\S]{0,400}<span>\{text\.agreement\}<\/span>/);
  assert.doesNotMatch(panel.slice(panel.indexOf('data-commitment-tick') - 300, panel.indexOf('data-commitment-tick')), /border p-3/, 'no box around the tick');
  const order = ['data-commitment-tick', 'data-commitment-status', 'data-commitment-role-note', 'data-commitment-sign', 'data-commitment-decline'].map((w) => panel.indexOf(w));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'tick, status, the role apart, the name, then the quiet link');
  assert.match(panel, /Sign by writing your full name/);
  assert.match(panel, /\(decision === 'declined' \|\| presence !== ''\)/, 'confirming needs the status');
  assert.match(panel, /I cannot commit this semester/);
  assert.match(panel, /Back to confirming my commitment/);
  assert.match(read('src/components/shared/DeclarationBody.tsx'), /text\.clauses\.length > 0 &&/);
});

test('the story: the role of the semester alone, with a warm word for it', async () => {
  const S = await load('src/lib/semester-review.ts', 'semester-review');
  const say = (role, division = 'board') => S.roleThanks([{ role, division }]);
  assert.equal(say('President'), 'Thank you for setting our direction and the path ahead.');
  assert.equal(say('Vice President'), 'Thank you for coordinating the Society and contributing to its growth.');
  assert.equal(say('Media Analyst', 'media'), 'Thank you for developing the social media coverage of our activities.');
  assert.equal(say('Operations Analyst', 'operations'), 'Thank you for making our events possible.');
  assert.match(say('Head of Equity Research', 'equity'), /^Thank you for coordinating our work in /);
  assert.equal(S.roleThanks([{ role: 'President', division: 'board' }, { role: 'Equity Research Analyst', division: 'equity' }]), say('President'), 'the most senior role speaks');
  const scenes = S.storyScenes({ label: 'Fall 2026', firstName: 'Anna', roles: [{ role: 'Media Analyst', division: 'media' }], attended: [], mine: [], stats: null });
  const role = scenes.find((x) => x.kind === 'role');
  assert.deepEqual(role.roles, ['Media Analyst']);
  assert.equal(role.thanks, say('Media Analyst', 'media'));
  for (const f of ['src/lib/semester-review.ts', 'src/components/admin/motion/SemesterReview.tsx', 'src/components/admin/profile/SemesterStoryCard.tsx']) assert.doesNotMatch(read(f), /previousRoles/, `${f}: never the role before`);
  assert.match(read('src/components/admin/motion/SemesterReview.tsx'), /data-story-role-thanks/);
});

test('the story card: on Membership, no description, Share on Instagram where files can be shared', () => {
  const card = read('src/components/admin/profile/SemesterStoryCard.tsx');
  assert.doesNotMatch(card, /night sky over Milan|in a short story/i, 'no description on the card');
  // Step 127: the Instagram mark on its share button, and rounded like the cards around it.
  assert.match(card, /<Instagram className=/, 'the Instagram icon');
  assert.match(card, /className="semester-story-card relative overflow-hidden rounded-2xl /);
  assert.match(card, /stories\.label/);
  const share = read('src/components/admin/motion/useStoryShare.ts');
  assert.match(share, /const label = shareable \? 'Share on Instagram' : 'Download Instagram stories';/);
  assert.match(share, /nav\.canShare\(\{ files: \[/);
  assert.match(share, /if \(name === 'NotAllowedError'\)/, 'a sheet that comes too late keeps the pictures');
  assert.match(share, /made\.current = \{ key, files, title \};/);
  assert.match(read('src/components/admin/motion/SemesterReview.tsx'), /useStoryShare\(\)/, 'the story does the same');
  assert.doesNotMatch(share, /localStorage|sessionStorage/);
  const membership = read('src/components/admin/profile/MembershipPage.tsx');
  assert.ok(membership.indexOf('<WelcomeCard') < membership.indexOf('<SemesterStoryCard'), 'under the welcome');
  const commitment = read('src/components/admin/profile/CommitmentPage.tsx');
  assert.doesNotMatch(commitment, /<SemesterStoryCard/);
  assert.match(commitment, /params\.get\('story'\) === '1'[\s\S]{0,200}workspacePath\('my-role', 'my-membership'\)\}\?story=1/, 'the old link forwards to Membership');
  assert.match(read('src/components/admin/MyProfile.tsx'), /<MembershipPage[\s\S]{0,900}canPreview=\{primaryRole === 'president' \|\| primaryRole === 'vice_president'\}/);
});

test('the story email: Membership, the stored copy the source rendered, behind a backup', async () => {
  const M = await load('supabase/functions/_shared/transactional-emails.ts', 'emails');
  const { withResponsiveShell } = await load('supabase/functions/_shared/email-responsive.ts', 'responsive');
  const { normalizeEmailLinks } = await load('supabase/functions/_shared/email-links.ts', 'links');
  const t = M.TRANSACTIONAL_TEMPLATES.find((x) => x.key === 'ws_semester_story');
  assert.match(t.body, /\/workspace\/my-profile\/membership\?story=1/);
  assert.match(t.body, /Instagram stories/);
  const sql = read(COMMIT_MIGRATION);
  assert.ok(sql.includes(`$s124$${withResponsiveShell(normalizeEmailLinks(t.body))}$s124$`), 'the stored copy is the source, rendered');
  assert.match(sql, /INSERT INTO public\.auto_email_templates_backup[\s\S]{0,300}'step124'/, 'a backup first');
  assert.match(sql, /AND t\.body IS DISTINCT FROM v\.body;/, 'written only when it differs');
});

test('the migration: the presence column with its check, idempotent', { skip: !PG && 'MIMS_PG not set' }, () => {
  const file = join(ROOT, COMMIT_MIGRATION);
  psql(['-q', '-f', file]);
  psql(['-q', '-f', file]);
  const q = (x) => psql(['-At', '-c', x]).trim();
  assert.equal(q("select data_type from information_schema.columns where table_schema = 'public' and table_name = 'commitment_requests' and column_name = 'presence'"), 'text');
  assert.match(q("select pg_get_constraintdef(oid) from pg_constraint where conname = 'commitment_requests_presence_check'"), /active.*one_semester_pause|active.*on_exchange/);
  assert.equal(q("select count(*) from public.auto_email_templates_backup where key = 'ws_semester_story' and reason = 'step124'") !== '0', true);
  assert.match(q("select body from public.auto_email_templates where key = 'ws_semester_story'"), /membership\?story=1/);
});

test('Career inside Minerva: chapters first to now, their reports, a line to remember each', async () => {
  const J = await load('src/lib/career-journey.ts', 'career-journey');
  const e = (semester, role, division) => ({ semester, label: `${semester.endsWith('fall') ? 'Fall' : 'Spring'} ${semester.slice(0, 4)}`, role, division, team: null });
  const g = (semester, role, division, current = false) => ({ semester, label: e(semester).label, roles: [e(semester, role, division)], current });
  const groups = [
    g('2026-fall', 'President', 'board', true), g('2026-spring', 'Vice President', 'board'), g('2025-fall', 'Head of Equity Research', 'equity'),
    g('2025-spring', 'Equity Research Team Leader', 'equity'), g('2024-fall', 'Equity Research Team Leader', 'equity'),
    g('2023-fall', 'Equity Research Analyst', 'equity'), g('2023-spring', 'Equity Research Analyst', 'equity'),
  ];
  const r = (id, date, status = 'published') => ({ id, title: id, slug: id, date, division: 'equity', report_type: null, status, role: null });
  const chapters = J.journeyChapters(groups, [r('b', '2025-01-10'), r('a', '2023-05-12'), r('c', '2026-11-15', 'draft'), r('d', null)]);
  assert.deepEqual(chapters.map((c) => c.title), ['Equity Research Analyst', 'Equity Research Team Leader', 'Head of Equity Research', 'Vice President', 'President']);
  assert.equal(chapters[0].semesters, 2, 'consecutive semesters in one role are one chapter');
  assert.equal(J.chapterSpan(chapters[0]), 'Spring 2023 to Fall 2023');
  assert.ok(chapters[4].current && !chapters[3].current);
  // Step 127: more personal, naming the division and how long.
  assert.equal(chapters[0].memory, 'Where it all began: 2 semesters in Equity Research.');
  assert.equal(chapters[1].memory, 'The day you managed your own team.');
  assert.equal(chapters[2].memory, 'And then, leading Equity Research.');
  assert.equal(chapters[3].memory, 'Steering the Society, side by side with the President.');
  assert.equal(chapters[4].memory, 'Leading the Society you once joined.');
  assert.deepEqual(chapters[0].reports.map((x) => x.id), ['a']);
  assert.equal(chapters[0].firstReportId, 'a', 'the first report is still known (Step 127: no longer labelled)');
  assert.deepEqual(chapters[1].reports.map((x) => x.id), ['b'], 'a report in the chapter of its semester');
  assert.deepEqual(chapters[4].reports.map((x) => x.id), ['c', 'd'], 'and one with no date in the last');
  assert.equal(J.journeyHeadline(chapters), 'From Equity Research Analyst to President');
  // A gap breaks a chapter: the record says nothing about the semester missing.
  const gap = J.journeyChapters([g('2025-fall', 'Equity Research Analyst', 'equity'), g('2024-fall', 'Equity Research Analyst', 'equity')]);
  assert.equal(gap.length, 2);
  // One semester, one chapter, no "From".
  const one = J.journeyChapters([g('2026-fall', 'Media Analyst', 'media', true)]);
  assert.equal(J.journeyHeadline(one), 'Media Analyst');
  assert.equal(one[0].memory, "Telling the Society's story.");
  assert.equal(J.chapterMemory([{ role: 'Head of Macro Research', division: 'macro' }], 0, 1), 'Leading Macro Research.', 'no "And then" at the start');
  // Step 127: the Head of Asset Management oversees the research, the reports and the funds of
  // every division, and helps the Heads; two published reports or more are counted.
  assert.equal(J.chapterMemory([{ role: 'Head of Asset Management', division: 'board' }], 2, 4, { semesters: 1, reports: 3 }),
    'The research of every division and every fund in your care, and a hand for every Head who needs one, with 3 reports to show for it.');
});

test('Career inside Minerva: one card, its motion once a session, nothing under reduced motion', () => {
  const card = read('src/components/admin/profile/CareerJourney.tsx');
  assert.match(card, /let PLAYED = false;/);
  assert.match(card, /useState\(\(\) => !PLAYED && !prefersLessMotion\(\)\)/);
  assert.match(card, /className="career-journey overflow-hidden rounded-2xl/);
  for (const cls of ['cj-step', 'cj-seg', 'cj-dot']) assert.match(card, new RegExp(`className=\\{?["\`][^"\`]*${cls}[^"\`]*["\`]\\}?[\\s\\S]{0,260}data-motion`), cls);
  // Step 127: no figures row and no "Remember your first report."; titles in the body font.
  assert.doesNotMatch(card, /Remember your first report/);
  assert.doesNotMatch(card, /<Figure /);
  assert.doesNotMatch(card, /New role|localStorage|sessionStorage/);
  const css = read('src/index.css');
  const block = css.slice(css.indexOf('CAREER INSIDE MINERVA (Step 124'));
  assert.ok(block.length > 100);
  for (const m of block.matchAll(/@keyframes cj-[\w-]+ \{[^@]*?\}\s*\}/g)) assert.doesNotMatch(m[0], /width|height|top:|left:|box-shadow|clip-path/, 'transform and opacity only');
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*animation: none !important/);
  const page = read('src/components/admin/profile/MembershipPage.tsx');
  assert.doesNotMatch(page, /RolePath|title="Your publications"/);
  assert.ok(page.indexOf('<MemberBenefits />') < page.indexOf('<CareerJourney'), 'the career after the benefits');
});

test('the Time Machine: no People line, the dial centred on a phone only', () => {
  const page = read('src/components/admin/TimeMachine.tsx');
  assert.doesNotMatch(page, />People<\/p>/);
  const c = read('src/components/admin/TimeMachineConsole.tsx');
  assert.match(c, /if \(phoneLayout\(\) && isDocumentScroller\(scroller\)\) \{/);
  assert.match(c, /document\.documentElement\.hasAttribute\('data-ws-mobile'\)/);
  assert.match(c, /getPropertyValue\('--ws-mobile-top'\)/);
  assert.match(c, /querySelector<HTMLElement>\('\.ws-dock'\)/);
  assert.match(c, /scroller\.scrollTo\(\{ top: scroller\.scrollTop \+ shift, behavior: 'smooth' \}\)/);
  assert.match(c, /\/\/ A computer: the trip is watched from the top of the pane \(Step 113\)\.\n\s+if \(scroller\.scrollTop > 0\) scroller\.scrollTo\(\{ top: 0, behavior: 'auto' \}\);/, 'the computer as before');
  assert.match(c, /canvas\.style\.top = `\$\{top\}px`;/);
  assert.match(c, /const cy = engine\.current\.cy - top;/);
  assert.match(c, /if \(reducedMotion\(\)\) \{ arrive\(dest\); return; \}/, 'no trip, so no glide, under reduced motion');
});

test('pages 17 to 23: help, manual, How To Use, rules, and no em dash', () => {
  const guide = read('src/lib/workspace-guide.ts');
  assert.match(guide, /\{ id: 'semester-story', title: 'Your semester, in review', body: 'From midnight in Rome[^\n]*here since Step 124, on Commitment before[^\n]*Share on Instagram/);
  assert.match(guide, /Since Step 124 your career and your reports are one card/);
  assert.match(guide, /Since Step 124 confirming is one tick, on one sentence/);
  assert.match(guide, /the page glides as a trip starts until the dial sits in the middle of the screen/);
  const manual = read('src/lib/workspace-manual.ts');
  assert.match(manual, /Step 124: confirming is one tick, on one sentence/);
  assert.match(manual, /Then your career inside Minerva \(Step 124: redrawn from scratch\)/);
  assert.match(manual, /Step 124: on a phone or a tablet, the page glides as a trip starts/);
  const how = read('src/components/admin/HowToUse.tsx');
  for (const w of ['Your career inside Minerva (Step 124)', 'Your semester in review (Step 124)', 'Your commitment (Step 124)', 'The Time Machine on a phone (Step 124)']) assert.ok(how.includes(w), w);
  const agents = read('AGENTS.md');
  for (const w of ['COMMITMENT_SENTENCE', 'commitment-presence.ts', 'useStoryShare', 'roleThanks', 'CareerJourney', 'centreShift']) assert.ok(agents.includes(w), w);
  for (const f of [
    COMMIT_MIGRATION, 'src/lib/commitment-presence.ts', 'src/lib/career-journey.ts', 'src/components/admin/profile/CareerJourney.tsx',
    'src/components/admin/profile/career-semesters.ts', 'src/components/admin/motion/useStoryShare.ts', 'src/components/admin/CommitmentPanel.tsx',
    'src/components/admin/profile/CommitmentPage.tsx', 'src/components/admin/profile/MembershipPage.tsx', 'src/components/admin/profile/SemesterStoryCard.tsx',
    'src/components/admin/TimeMachine.tsx', 'src/components/admin/TimeMachineConsole.tsx', 'src/lib/semester-review.ts', 'src/lib/declaration-text.ts',
    'supabase/functions/declarations/index.ts',
  ]) assert.ok(!read(f).includes(EM_DASH), `${f}: no em dash`);
});
