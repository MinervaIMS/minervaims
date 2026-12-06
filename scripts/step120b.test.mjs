// =====================================================================
// STEP 120b. After Lovable's security pass.
// ---------------------------------------------------------------------
// 1. The last four role probes answer only about the caller, or for the
//    server, as has_role, is_staff, is_full_access, is_board_member,
//    is_admin, member_division_read and members_full_read already do.
// 2. Alumni accounts do not read the alumni-call planning rows.
// 3. A library's one-minute links: a ZIP makes each file's link just
//    before fetching it, and a previewed video makes a new link when it
//    needs more of its file, then goes on from where it was.
//
//   node --test scripts/step120b.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step120b.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const PG = process.env.MIMS_PG;
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);
const MIGRATION = `supabase/migrations/${readdirSync(join(ROOT, 'supabase/migrations')).find((f) => f.endsWith('_step120b_role_probes_and_alumni_calls.sql'))}`;

test('the four role probes answer only about the caller, or for the server', () => {
  const sql = read(MIGRATION);
  for (const fn of ['can_manage_calendar(uid uuid)', 'sees_event_places(uid uuid)', 'ws_views(uid uuid, p_resource text)', 'ws_resource_file_open(uid uuid, p_path text)']) {
    const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}`);
    assert.ok(at >= 0, fn);
    const body = sql.slice(at, sql.indexOf('$function$;', at));
    assert.match(body, /\(uid = auth\.uid\(\) OR auth\.uid\(\) IS NULL\)/, `${fn} is guarded`);
    assert.match(body, /SECURITY DEFINER/);
    assert.match(body, /SET search_path TO 'public'/);
  }
  // Nobody signed out may call them; the workspace and the server may.
  for (const fn of ['can_manage_calendar(uuid)', 'sees_event_places(uuid)', 'ws_views(uuid, text)', 'ws_resource_file_open(uuid, text)']) {
    assert.ok(sql.includes(`REVOKE ALL ON FUNCTION public.${fn} FROM PUBLIC, anon;`), fn);
    assert.ok(sql.includes(`GRANT EXECUTE ON FUNCTION public.${fn} TO authenticated, service_role;`), fn);
  }
  // The role lists themselves are not touched here (data-access.test.mjs).
  assert.doesNotMatch(sql, /FUNCTION public\.ws_view_roles/);
});

test('alumni accounts do not read the alumni-call planning rows; every other reader does', () => {
  const sql = read(MIGRATION);
  for (const t of ['event_alumni_calls', 'event_alumni']) {
    assert.match(sql, new RegExp(`ON public\\.${t}\\s+FOR SELECT TO authenticated\\s+USING \\(\\(SELECT public\\.is_staff\\(auth\\.uid\\(\\)\\)\\) AND NOT \\(SELECT public\\.has_role\\(auth\\.uid\\(\\), 'alumni'::public\\.app_role\\)\\)\\);`), t);
  }
  assert.match(sql, /DROP POLICY IF EXISTS "alumni call planning readable by staff" ON public\.event_alumni_calls;/);
  assert.match(sql, /DROP POLICY IF EXISTS "alumni call guests readable by staff" ON public\.event_alumni;/);
});

test('a ZIP makes each link when its file is fetched; a video makes a new one when it needs it', () => {
  const zip = read('src/lib/zip.ts');
  assert.match(zip, /url: string \| \(\(\) => Promise<string>\)/);
  assert.match(zip, /const url = typeof f\.url === 'function' \? await f\.url\(\) : f\.url;/);
  const rm = read('src/components/admin/ResourceManager.tsx');
  assert.match(rm, /url: \(\) => signResourceFile\(session, files\[i\]\.path\)/);
  assert.doesNotMatch(rm, /Promise\.all\(files\.map\(\(f\) => signResourceFile/, 'no links made all at the start');
  assert.match(rm, /resign=\{\(value\) => signResourceFile\(session, value\)\}/);
  const fp = read('src/components/admin/library/FilePreview.tsx');
  assert.match(fp, /onError=\{\(\) => void onVideoError\(\)\}/);
  assert.match(fp, /onLoadedMetadata=\{onVideoReady\}/);
  assert.match(fp, /resume\.current = \{ at: v\.currentTime \|\| 0, playing: !v\.paused \}/);
  assert.match(fp, /Date\.now\(\) - madeAt\.current < 40000/);
  // The other ZIPs (CVs, form answers) keep passing plain addresses.
  for (const f of ['src/components/admin/CandidatesManagement.tsx', 'src/components/admin/forms/ExportDialog.tsx']) assert.match(read(f), /zipFromUrls\(/, f);
});

test('database: probes refused, own checks and the server unchanged, alumni without the call planning', { skip: !PG && 'MIMS_PG not set' }, () => {
  psql(['-q', '-f', join(ROOT, MIGRATION)]);
  const out = psql(['-At'], `
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-0000000d0001','p.s120b@example.org'),('00000000-0000-0000-0000-0000000d0002','a.s120b@example.org'),('00000000-0000-0000-0000-0000000d0003','al.s120b@example.org');
INSERT INTO public.user_roles (user_id, role, division) VALUES ('00000000-0000-0000-0000-0000000d0001','president',NULL),('00000000-0000-0000-0000-0000000d0002','analyst','equity'),('00000000-0000-0000-0000-0000000d0003','alumni',NULL);
SELECT 'server=' || public.ws_views('00000000-0000-0000-0000-0000000d0001','settings-activity') || public.can_manage_calendar('00000000-0000-0000-0000-0000000d0001') || public.sees_event_places('00000000-0000-0000-0000-0000000d0001');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000d0002","role":"authenticated"}', true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000d0002', true);
SELECT 'probe=' || public.ws_views('00000000-0000-0000-0000-0000000d0001','settings-activity') || public.can_manage_calendar('00000000-0000-0000-0000-0000000d0001') || public.sees_event_places('00000000-0000-0000-0000-0000000d0001');
SELECT 'own=' || public.ws_views(auth.uid(),'people-alumni');
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000d0001","role":"authenticated"}', true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000d0001', true);
SELECT 'president=' || public.ws_views(auth.uid(),'settings-activity') || public.can_manage_calendar(auth.uid()) || public.sees_event_places(auth.uid());
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000d0003","role":"authenticated"}', true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000d0003', true);
SELECT 'alumni_calls=' || (SELECT count(*) FROM public.event_alumni_calls) + (SELECT count(*) FROM public.event_alumni);
ROLLBACK;`);
  assert.match(out, /^server=truetruetrue$/m, 'the server still asks about anybody');
  assert.match(out, /^probe=falsefalsefalse$/m, 'an analyst learns nothing about the President');
  assert.match(out, /^own=true$/m, 'an analyst still reads their own pages');
  assert.match(out, /^president=truetruetrue$/m, 'the President keeps every answer');
  assert.match(out, /^alumni_calls=0$/m, 'an alumni account reads no alumni-call planning');
});

test('no em dash in what Step 120b wrote', () => {
  for (const f of [MIGRATION, 'src/components/admin/library/FilePreview.tsx', 'scripts/step120b.test.mjs']) assert.ok(!read(f).includes(EM_DASH), f);
  // zip.ts has one of its own from before; what Step 120b added has none.
  const zip = read('src/lib/zip.ts');
  const z = zip.indexOf('Step 120b');
  assert.ok(z > 0 && !zip.slice(z - 100, zip.indexOf('return { blob: createZip(entries), failed };')).includes(EM_DASH));
  const rm = read('src/components/admin/ResourceManager.tsx');
  const at = rm.indexOf('Step 120b');
  assert.ok(at > 0 && !rm.slice(at - 200, at + 400).includes(EM_DASH));
});
