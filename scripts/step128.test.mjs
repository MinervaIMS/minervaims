// Step 128: the security review's findings, addressed as the President
// decided them.
//
//   1. Two-step confirmation: a six-digit code by email before a role,
//      Role Permissions, an invitation, a deletion or an erasure goes
//      through; always on for the President, the Vice President and the
//      association account, on request for anyone else.
//   2. The security summary: one email an hour after the first role or
//      Role Permissions change, never one per change.
//   3. One alumni role: the advisors are alumni, with the President's list
//      of pages, the partner codes kept, and no place as members.
//   4. Who is a member: members-only events and forms, invitations.
//   5. The applicant reads their own application through my_application();
//      Not confirmed in Candidates Screening.
//   6. The browser: frames, passwords, the public alumni counts, the
//      Activity Log written only through the database.
//   7. The functions: addresses, names, errors, pinned imports, config.
//   8. The Privacy Policy wording, the help, the manual, How To Use, the
//      rules, and no em dash.
//   9. On a database: both migrations twice, the merge on synthetic rows,
//      and what each kind of account can read and do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step128-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node',
    alias: { '@': join(ROOT, 'src') }, define: { 'import.meta.env': '{"DEV":false,"PROD":true,"VITE_SUPABASE_URL":"https://example.supabase.co","VITE_SUPABASE_PUBLISHABLE_KEY":"test"}' },
    logLevel: 'silent',
  });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const PG = process.env.MIMS_PG;
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);

const M1 = 'supabase/migrations/20270312090000_step128_security.sql';
const M2 = 'supabase/migrations/20270312090100_step128_applicant_columns.sql';
const ASSOCIATION = 'as.minerva@unibocconi.it';
const FUNCTIONS = readdirSync(join(ROOT, 'supabase/functions')).filter((f) => f !== '_shared' && statSync(join(ROOT, 'supabase/functions', f)).isDirectory());

// ── 1. Two-step confirmation ────────────────────────────────────────

test('two-step: ten-minute codes, two-hour approvals, refused when unsure', () => {
  const shared = read('supabase/functions/_shared/step-up.ts');
  assert.match(shared, /export const STEP_UP_REQUIRED = 'step_up_required';/);
  assert.match(shared, /export const STEP_UP_GRANT_MINUTES = 120;/);
  assert.match(shared, /export const STEP_UP_CODE_MINUTES = 10;/);
  assert.match(shared, /rpc\('step_up_ok'/);
  // A failure to check is read as "a code is needed", never as "go ahead".
  assert.match(shared, /catch[\s\S]{0,200}return true;/);
  const fn = read('supabase/functions/step-up/index.ts');
  assert.match(fn, /audited\('step-up'/);
  assert.match(fn, /crypto\.getRandomValues/);
  assert.match(fn, /SHA-256/);
  assert.match(fn, /'ws_security_code'/);
  for (const action of ['status', 'send', 'verify', 'enable', 'disable']) assert.match(fn, new RegExp(`'${action}'`), action);
  // The code goes to the account's own address, never to one the request names.
  assert.doesNotMatch(fn, /body\.email|body\.to\b/);
});

test('two-step: every sensitive action asks for it on the server', () => {
  const users = read('supabase/functions/admin-users/index.ts');
  assert.match(users, /stepUpNeeded\(supabaseAdmin, requestingUser\.id, req\)/);
  assert.match(users, /'set-role'|"set-role"/);
  const members = read('supabase/functions/admin-members/index.ts');
  assert.equal((members.match(/if \(await needCode\(\)\) return stepUpResponse\(corsHeaders\);/g) || []).length, 3, 'delete, move to alumni and create');
  assert.match(members, /if \(\(roleChanged \|\| statusChanged\) && await needCode\(\)\) return stepUpResponse\(corsHeaders\);/);
  assert.match(read('supabase/functions/admin-invites/index.ts'), /if \(\(action === 'send' \|\| action === 'resend'\) && await stepUpNeeded\(supabase, user\.id, req\)\)/);
  assert.match(read('supabase/functions/application-archive/index.ts'), /if \(await stepUpNeeded\(supabase, user\.id, req\)\) return stepUpResponse\(corsHeaders\);/);
  const sql = read(M1);
  // Role Permissions are changed in the database, which asks for itself;
  // an undo is a change made through role_access_apply (Step 124), so it
  // asks too (shown on a database below).
  const at = sql.indexOf('CREATE OR REPLACE FUNCTION public.role_access_apply(');
  assert.ok(at > 0);
  assert.match(sql.slice(at, sql.indexOf('$$;', at)), /IF NOT public\.step_up_ok\(v_uid\) THEN\s+RAISE EXCEPTION 'STEP_UP_REQUIRED'/);
  assert.ok(!sql.includes('FUNCTION public.role_access_undo('), 'the undo is the one of Step 124');
  assert.match(read('supabase/migrations/20270122090000_step124_role_access.sql'), /RETURN public\.role_access_apply\(\s+jsonb_build_array\(jsonb_build_object\('role', h\.role, 'resource', h\.resource, 'level', h\.from_level\)\), h\.id\);/);
  // Always for the President, the Vice President and the association account.
  const required = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.step_up_required('));
  assert.match(required.slice(0, required.indexOf('$$;')), /'president', 'vice_president'/);
  assert.ok(required.slice(0, required.indexOf('$$;')).includes(ASSOCIATION));
});

test('two-step: the browser asks once, then sends the same request again', async () => {
  const errors = read('src/lib/errors.ts');
  assert.match(errors, /if \(opened\?\.code === STEP_UP_REQUIRED && !confirmed && await requestStepUp\(\)\) \{/);
  assert.match(read('src/pages/MinervaWorkspace.tsx'), /<StepUpHost \/>/);
  assert.match(read('src/components/admin/profile/PersonalInformation.tsx'), /<TwoStepCard/);
  assert.match(read('src/components/admin/RolePermissionsTable.tsx'), /withCode\(/);
  const S = await load('src/lib/step-up.ts', 'step-up');
  assert.equal(S.cleanCode(' 12 34-56x7 '), '123456');
  // No asker mounted: nothing is pretended.
  S.setStepUpAsker(null);
  assert.equal(await S.requestStepUp(), false);
  // One question at a time: two requests share the one dialog.
  let asked = 0;
  S.setStepUpAsker(async () => { asked += 1; return true; });
  const [a, b] = await Promise.all([S.requestStepUp(), S.requestStepUp()]);
  assert.deepEqual([a, b, asked], [true, true, 1]);
  assert.ok(S.isStepUpError({ code: 'step_up_required' }));
  assert.ok(!S.isStepUpError(new Error('Something else')));
});

// ── 2. The security summary ─────────────────────────────────────────

test('the summary: one email an hour after the first change, to the President, the VP and the association', async () => {
  const sql = read(M1);
  const at = sql.indexOf('CREATE OR REPLACE FUNCTION public.process_security_digest(');
  const fn = sql.slice(at, sql.indexOf('$$;', at));
  assert.match(fn, /interval '1 hour'/);
  assert.match(fn, /'president', 'vice_president'/);
  assert.ok(fn.includes(ASSOCIATION));
  assert.match(fn, /enqueue_app_email\('ws_security_digest'/);
  assert.match(sql, /cron\.schedule\('process_security_digest', '\*\/5 \* \* \* \*'/);
  assert.match(read('supabase/functions/_shared/security-notice.ts'), /rpc\('security_notice_add'/);
  for (const f of ['admin-users', 'admin-members']) assert.match(read(`supabase/functions/${f}/index.ts`), /securityNotice\(/, f);
  // The two emails: from the source, stored as rendered, needed (no unsubscribe), sent at once.
  const M = await load('supabase/functions/_shared/transactional-emails.ts', 'emails');
  const { withResponsiveShell } = await load('supabase/functions/_shared/email-responsive.ts', 'responsive');
  const { normalizeEmailLinks } = await load('supabase/functions/_shared/email-links.ts', 'links');
  for (const key of ['ws_security_code', 'ws_security_digest']) {
    const t = M.TRANSACTIONAL_TEMPLATES.find((x) => x.key === key);
    assert.ok(t, key);
    assert.ok(sql.includes(`$s128b$${withResponsiveShell(normalizeEmailLinks(t.body))}$s128b$`), `${key}: the stored copy is the source, rendered`);
    assert.doesNotMatch(t.body, /unsubscribe/i, key);
  }
  assert.equal((sql.match(/, true, NULL, \$s128t\$/g) || []).length, 2, 'both connected, with no unsubscribe topic');
  assert.equal((sql.match(/'immediate'\)\nON CONFLICT \(key\) DO NOTHING;/g) || []).length, 2, 'both sent at once, never over a copy edited in the workspace');
});

// ── 3. One alumni role ──────────────────────────────────────────────

test('one alumni role: the advisor names read as alumni and are offered nowhere', async () => {
  const R = await load('src/lib/roles.ts', 'roles');
  assert.equal(R.normalizeRole('advisor'), 'alumni');
  assert.equal(R.normalizeRole('silent_advisor'), 'alumni');
  assert.ok(R.isAlumniOnly(['alumni', 'member']));
  assert.ok(R.isAlumniOnly(['advisor']));
  assert.ok(!R.isAlumniOnly(['alumni', 'analyst']));
  assert.ok(!R.isAlumniOnly(['member']));
  const RA = await load('src/lib/access/role-access.ts', 'role-access');
  assert.ok(RA.EDITABLE_ROLES.includes('alumni'));
  assert.ok(!RA.EDITABLE_ROLES.includes('advisor'));
  for (const f of ['supabase/functions/admin-users/index.ts', 'supabase/functions/admin-members/index.ts']) {
    const list = /const ASSIGNABLE_ROLES[^=]*= \[([^\]]*)\]/.exec(read(f));
    assert.ok(list, f);
    assert.doesNotMatch(list[1], /'advisor'|'silent_advisor'/, f);
    assert.match(list[1], /'alumni'/, f);
  }
  assert.match(read('supabase/functions/admin-invites/index.ts'), /INVITABLE_ROLES[^=]*= \['alumni'\]/);
  assert.match(read('src/lib/invites-api.ts'), /export type InvitableRole = 'alumni';/);
  assert.doesNotMatch(read('src/components/shared/OrgChart.tsx'), />Advisors</, 'the website\'s Advisors box is gone');
  const sql = read(M1);
  assert.match(sql, /IF o_role IN \('advisor', 'silent_advisor'\) THEN o_role := 'alumni'; END IF;/);
  // Every row the merge changes is copied first, once.
  for (const source of ['members', 'user_roles', 'role_access_defaults']) {
    assert.match(sql, new RegExp(`INSERT INTO public\\.data_backup \\(source, row_id, reason, row_data\\)\\nSELECT '${source}'`), source);
  }
  assert.equal((sql.match(/'step128: one alumni role'/g) || []).length >= 6, true);
});

test('one alumni role: the President\'s list, the same in the browser and on the server', async () => {
  const A = await load('src/lib/access/matrix.ts', 'matrix');
  const S = await load('supabase/functions/_shared/access.ts', 'access');
  const level = (r) => A.resolveLevel(['alumni'], r);
  const full = ['dashboard', 'my-role', 'my-membership', 'career-cv', 'career-ib', 'career-brainteasers'];
  const read_ = ['calendar', 'reports-archive', 'events-archive', 'events-mine', 'people-members', 'people-alumni', 'people-rosters', 'people-network'];
  const none = ['my-commitment', 'smm-ig', 'smm-editorial', 'ops-fee', 'ops-treasury', 'ops-forms', 'website-pages', 'settings-users',
    'settings-roles', 'settings-activity', 'people-invites', 'applications-screening', 'events-forms', 'events-attendance', 'reports-upload'];
  for (const r of full) assert.ok(A.atLeast(level(r), 'view'), `alumni open ${r}`);
  for (const r of read_) assert.equal(level(r), 'view', `alumni read ${r}`);
  for (const r of none) assert.ok(!A.atLeast(level(r), 'view'), `alumni never open ${r}`);
  // The former advisors read exactly what the alumni read, on both layers.
  for (const r of [...full, ...read_, ...none]) {
    assert.equal(A.resolveLevel(['advisor'], r), level(r), `advisor ${r}`);
    // My Profile's pages share one permission in the browser; the server reads them through member-profile.
    if (!A.SHARED_RESOURCES[r]) assert.equal(S.resolveLevel(['alumni'], r), A.resolveLevel(['alumni'], r), `server ${r}`);
  }
  // Invitations: the President, the association account and Operations send them; the VP reads.
  assert.equal(A.resolveLevel(['vice_president'], 'people-invites'), 'view');
  for (const r of ['president', 'head_of_operations', 'operations_analyst']) assert.equal(A.resolveLevel([r], 'people-invites'), 'manage', r);
  // The partner codes: alumni keep them.
  const benefits = A.SPECIAL_RULES.find((x) => x.rule === 'member_benefits');
  assert.ok(benefits.roles.includes('alumni') && !benefits.roles.includes('advisor'));
  // Commitment leaves the menu for them.
  assert.match(read('src/lib/workspace-nav.ts'), /allowed: \(p\) => p\.can\('my-commitment'\)/);
});

test('one alumni role: never a member, never a fee', async () => {
  const F = await load('src/lib/membership-fee.ts', 'fee');
  assert.ok(F.isOutsideFee(['alumni']));
  assert.ok(F.isOutsideFee(['advisor']));
  assert.ok(F.isFeeExemptRole('advisor'), 'a stored advisor name is still outside the fee');
  assert.ok(!F.isOutsideFee(['analyst']));
  assert.ok(!F.isOutsideFee(['alumni', 'president']));
  assert.match(read('src/components/admin/WorkspaceCalendar.tsx'), /const feeExempt = isOutsideFee\(/);
  assert.match(read('src/components/admin/dashboard/useDashboardData.ts'), /const feeExempt = isOutsideFee\(/);
  assert.match(read('src/components/admin/profile/FeeStatusCard.tsx'), /const shown = onlyAlumni \? fees\.filter\(\(f\) => f\.paid \|\| !f\.open\) : fees;/);
  const sql = read(M1);
  // An alumnus who returns to an active role owes the fee again.
  assert.match(sql, /OR \(OLD\.role::text = 'alumni'\s+AND NEW\.role::text NOT IN \('alumni', 'admin', 'candidate', 'pending'\)\)\)/);
  // The register, the commitment, the reminders and the counts leave them out.
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.is_register_member\(/);
  for (const fn of ['commitment_launch', 'event_reminder_recipients', 'workspace_member_count']) {
    assert.match(sql, new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\(`), fn);
  }
});

// ── 4. Who is a member ──────────────────────────────────────────────

test('members-only events take the register, the Society\'s roles and the alumni; forms take the active register', () => {
  const reg = read('supabase/functions/register-event/index.ts');
  assert.match(reg, /const onRegister = !!me && REGISTER_STATUSES\.includes\(me\.membership_status \?\? 'active'\)\s+&& !NOT_REGISTER_ROLES\.includes\(me\.role\);/);
  assert.match(reg, /mayJoinMembersEvents = isMember \|\| roleNames\.some\(\(r: string\) => ALUMNI_ROLES\.includes\(r\)\);/);
  assert.match(reg, /if \(audience === 'members' && !mayJoinMembersEvents\) \{/);
  const forms = read('supabase/functions/internal-forms/index.ts');
  assert.match(forms, /const NOT_MEMBERS = \['candidate', 'pending', 'alumni', 'advisor', 'silent_advisor', 'admin'\];/);
  assert.match(forms, /me\.membership_status === 'active' && !NOT_MEMBERS\.includes\(normalizeRole\(me\.role \?\? ''\)\)/);
});

// ── 5. The applicant ────────────────────────────────────────────────

test('the applicant reads their application only through my_application()', () => {
  const api = read('src/lib/applications-api.ts');
  assert.match(api, /rpc\('my_application' as never\)/);
  const m2 = read(M2);
  assert.match(m2, /REVOKE ALL ON public\.applications FROM anon, authenticated;\nGRANT SELECT \(id, user_id\) ON public\.applications TO authenticated;/);
  // The one policy that looked into the row reads through a function now.
  assert.match(m2, /interview_slots\.division::text IN \(SELECT public\.applicant_slot_divisions\(auth\.uid\(\)\)\)/);
  assert.match(m2, /REVOKE ALL ON FUNCTION public\.applicant_slot_divisions\(uuid\) FROM PUBLIC, anon;/);
  // Nothing in the browser asks for more than whether an application exists.
  const walk = (dir) => readdirSync(join(ROOT, dir)).flatMap((f) => {
    const p = `${dir}/${f}`;
    return statSync(join(ROOT, p)).isDirectory() ? walk(p) : (/\.(ts|tsx)$/.test(f) ? [p] : []);
  });
  for (const p of walk('src')) {
    if (p.endsWith('integrations/supabase/types.ts')) continue;
    for (const m of read(p).matchAll(/from\('applications'\)\s*\.select\('([^']*)'/g)) assert.equal(m[1], 'id', p);
  }
  // Internal statuses never reach the applicant: they read as the stage before.
  const sql = read(M1);
  const at = sql.indexOf('CREATE OR REPLACE FUNCTION public.applicant_visible_status(');
  const fn = sql.slice(at, sql.indexOf('$$;', at));
  for (const s of ['on_hold_pre_interview', 'on_hold_post_interview', 'plausible_offer', 'to_be_rejected', 'call_on_hold']) assert.ok(fn.includes(`'${s}'`), s);
  assert.match(read('src/lib/applications-api.ts'), /call_review: 'Phone call held'/);
});

test('Not confirmed: marked in the table, on the phone and in the window', () => {
  const fn = read('supabase/functions/admin-applications/index.ts');
  assert.match(fn, /rpc\('applications_unconfirmed', \{ p_ids: ids \}\)/);
  assert.match(fn, /unconfirmed: unconfirmed\.has\(a\.id\),/);
  assert.match(fn, /applicant_code: applicantCode, unconfirmed \}/);
  const page = read('src/components/admin/CandidatesManagement.tsx');
  assert.equal((page.match(/\{a\.unconfirmed && <UnconfirmedMark/g) || []).length, 2, 'the table and the phone cards');
  assert.match(read('src/components/admin/recruiting/CandidateProfile.tsx'), /\{app\.unconfirmed && \(/);
  assert.match(read('src/components/admin/recruiting/UnconfirmedMark.tsx'), /Not confirmed/);
  const sql = read(M1);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.applications_unconfirmed\(uuid\[\]\) FROM PUBLIC, anon, authenticated;/);
});

// ── 6. The browser ──────────────────────────────────────────────────

test('frames: the workspace and the sign-in pages only on their own; the public site embeddable', async () => {
  const G = await load('src/lib/frame-guard.ts', 'frame-guard');
  for (const p of ['/workspace', '/workspace/people/members', '/auth', '/reset-password', '/pending-approval']) assert.ok(G.guardsPath(p), p);
  for (const p of ['/', '/events', '/join', '/archive/some-report', '/authors']) assert.ok(!G.guardsPath(p), p);
  const win = (framed, ancestors, referrer = '') => ({
    self: {}, top: framed ? { get location() { throw new Error('cross-origin'); } } : null,
    location: { origin: 'https://minervaims.org', ancestorOrigins: ancestors },
    document: { referrer },
  });
  const alone = { location: { origin: 'https://minervaims.org' }, document: { referrer: '' } };
  alone.self = alone; alone.top = alone;
  assert.ok(G.frameAllowed(alone));
  assert.ok(!G.frameAllowed(win(true, ['https://evil.example'])));
  assert.ok(!G.frameAllowed(win(true, [])), 'unknown surroundings are refused');
  assert.ok(G.frameAllowed(win(true, ['https://lovable.dev'])));
  assert.ok(G.frameAllowed(win(true, ['https://abc.lovableproject.com'])));
  assert.ok(!G.frameAllowed(win(true, ['http://lovable.dev'])), 'not over plain http');
  const app = read('src/App.tsx');
  for (const p of ['/auth', '/reset-password', '/pending-approval']) assert.ok(app.includes(`path="${p}"`), p);
  assert.ok((app.match(/<FrameGuard>/g) || []).length >= 4);
});

test('passwords: twelve characters everywhere one is chosen', async () => {
  const P = await load('src/lib/password-rule.ts', 'password-rule');
  assert.equal(P.PASSWORD_MIN, 12);
  for (const f of ['src/pages/Auth.tsx', 'src/pages/ResetPassword.tsx', 'src/pages/Apply.tsx']) {
    const s = read(f);
    assert.match(s, /from '@\/lib\/password-rule'/, f);
    assert.doesNotMatch(s, /\.min\((6|8)\b/, f);
  }
});

test('the public alumni counts: nothing below 3 when filtered, and the page says fewer than 3', () => {
  const sql = read(M1);
  for (const fn of ['public_alumni_filter_count', 'public_alumni_match_count']) {
    const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`);
    assert.match(sql.slice(at, sql.indexOf('$$;', at)), /AND c\.n < 3 THEN NULL ELSE c\.n END/, fn);
  }
  const page = read('src/pages/Alumni.tsx');
  assert.match(page, /setTotalMatches\(typeof data === 'number' \? data : 'few'\)/);
  assert.match(page, /Fewer than 3 people found across the alumni community/);
});

test('the Activity Log: written only through the database, a page held to 600 entries in ten minutes', () => {
  const sql = read(M1);
  assert.match(sql, /REVOKE INSERT, UPDATE, DELETE ON public\.activity_logs FROM anon, authenticated;/);
  assert.match(sql, /DROP POLICY IF EXISTS activity_logs_self_insert ON public\.activity_logs;/);
  assert.match(sql, /CASE WHEN pg_trigger_depth\(\) > 0 THEN 'database' ELSE 'browser' END/);
  assert.match(sql, /v_burst := CASE WHEN v_low THEN 120 WHEN v_browser THEN 600 ELSE 3000 END;/);
  assert.match(sql, /WHERE x\.n > 20000/);
  const lib = read('src/lib/activity-log.ts');
  assert.match(lib, /rpc\('log_activity'/);
  assert.doesNotMatch(lib, /from\('activity_logs'\)\.insert/);
});

// ── 7. The functions ────────────────────────────────────────────────

test('the functions: one address per caller, names from records, plain errors, pinned imports, config in step', () => {
  const rl = read('supabase/functions/_shared/rate-limit.ts');
  assert.match(rl, /cf-connecting-ip/);
  assert.match(rl, /x-real-ip/);
  assert.match(rl, /`\$\{bucket\}:all`/);
  assert.match(read('supabase/functions/membership-certificate/index.ts'), /overLimit\(supabase, req, 'certificate-verify', 120, 600\)/);
  assert.match(read('supabase/functions/_shared/display-name.ts'), /export async function actorName\(/);
  // Every import of the database client names an exact version.
  const floating = [];
  for (const f of FUNCTIONS) {
    const dir = join(ROOT, 'supabase/functions', f);
    for (const file of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const s = readFileSync(join(dir, file), 'utf8');
      for (const m of s.matchAll(/['"](?:https:\/\/esm\.sh\/|npm:)@supabase\/supabase-js(@[^'"/]*)?/g)) {
        if (!/^@\d+\.\d+\.\d+$/.test(m[1] || '')) floating.push(`${f}/${file}: ${m[0]}`);
      }
      for (const m of s.matchAll(/['"]npm:@lovable\.dev\/webhooks-js(@[^'"/]*)?/g)) {
        if (!/^@\d+\.\d+\.\d+$/.test(m[1] || '')) floating.push(`${f}/${file}: ${m[0]}`);
      }
    }
  }
  assert.deepEqual(floating, []);
  // config.toml lists exactly the function folders, and no temporary one is left.
  const config = read('supabase/config.toml');
  const listed = [...config.matchAll(/^\s*\[functions\.([a-z0-9-]+)\]/gm)].map((m) => m[1]).sort();
  assert.deepEqual(listed, [...FUNCTIONS].sort());
  assert.ok(!FUNCTIONS.some((f) => /^tmp|temp|macro-monitor/.test(f)), 'no temporary function folder');
  assert.match(config, /\[functions\.step-up\]\n\s*verify_jwt = false/);
});

test('dependencies: React Router and PostCSS past their advisories (same major versions)', () => {
  const pkg = JSON.parse(read('package.json'));
  const at = (range) => range.replace(/^[^0-9]*/, '').split('.').map(Number);
  const atLeast = (range, min) => { const v = at(range); for (let i = 0; i < 3; i += 1) { if (v[i] !== min[i]) return v[i] > min[i]; } return true; };
  const rr = pkg.dependencies['react-router-dom'];
  assert.ok(rr.startsWith('^7.') && atLeast(rr, [7, 18, 7]), rr);
  const postcss = (pkg.devDependencies ?? {}).postcss ?? pkg.dependencies.postcss;
  assert.ok(postcss.startsWith('^8.') && atLeast(postcss, [8, 5, 35]), postcss);
});

// ── 8. The Privacy Policy, the help, the rules ──────────────────────

test('the Privacy Policy says what alumni read, in the approved words', () => {
  const policy = read('src/pages/PrivacyPolicy.tsx').replace(/\s+/g, ' ');
  assert.ok(policy.includes('So that members and alumni can reach one another, every member on the current register, and every alumnus with a Workspace account, can see in the Workspace the name, photograph, division, role, telephone number, email address, LinkedIn profile and joining semester of the current members; alumni do not see the telephone number or the email address.'));
  assert.ok(policy.includes('members from Analyst upward can see the past rosters of their own division, and alumni with a Workspace account can see every past roster.'));
  assert.match(policy, /lastUpdated="December (11th|12th), 2026"/);
});

test('the help, the manual, How To Use, the tours and the rules', () => {
  const guide = read('src/lib/workspace-guide.ts');
  for (const id of ['two-step', 'not-confirmed', 'alumni-role', 'alumni-here', 'alumni-row', 'two-step-summary', 'sources', 'erase-code', 'what-you-see', 'alumni-readers', 'members-only', 'drafts']) {
    assert.match(guide, new RegExp(`id: '${id}'`), id);
  }
  assert.doesNotMatch(guide, /id: 'advisor-here'|id: 'advisor-row'/);
  const manual = read('src/lib/workspace-manual.ts');
  assert.match(manual, /id: 'two-step',/);
  assert.match(manual, /id: 'alumni-role',/);
  assert.match(manual, /term: 'Two-step confirmation'/);
  assert.match(manual, /term: 'Not confirmed'/);
  const how = read('src/components/admin/HowToUse.tsx');
  assert.ok((how.match(/\(Step 128\)/g) || []).length >= 6);
  assert.match(read('src/lib/workspace-tours.ts'), /Two-step confirmation, the code some actions ask for \(Step 128\)/);
  const agents = read('AGENTS.md');
  for (const phrase of ['Ask for the two-step code before changing a role', 'Record every role change and every Role Permissions change through `security_notice_add`',
    'Keep one alumni role', 'Decide who may take a members-only event place only in `register-event`', 'Let an applicant read their own application only through `my_application()`',
    'Keep the Workspace and the sign-in pages out of other sites\' frames', 'Read a caller\'s address only through `callerAddress`']) {
    assert.ok(agents.includes(phrase), phrase);
  }
});

// Files that held an em dash in an older comment before Step 128 are left
// out; nothing Step 128 wrote into them has one (checked on the diff).
test('no em dash in anything Step 128 added or changed', () => {
  for (const f of [
    M1, M2, 'scripts/step128.test.mjs', 'AGENTS.md', 'supabase/functions/_shared/AGENTS.md',
    'supabase/functions/step-up/index.ts', 'supabase/functions/_shared/step-up.ts', 'supabase/functions/_shared/security-notice.ts',
    'supabase/functions/_shared/display-name.ts', 'supabase/functions/_shared/transactional-emails.ts', 'supabase/functions/_shared/rate-limit.ts',
    'supabase/functions/admin-users/index.ts', 'supabase/functions/register-event/index.ts', 'supabase/functions/internal-forms/index.ts',
    'supabase/functions/application-archive/index.ts',
    'src/lib/step-up.ts', 'src/components/admin/StepUpHost.tsx', 'src/components/admin/profile/TwoStepCard.tsx',
    'src/lib/frame-guard.ts', 'src/components/FrameGuard.tsx', 'src/lib/password-rule.ts', 'src/lib/membership-fee.ts',
    'src/components/admin/recruiting/UnconfirmedMark.tsx', 'src/pages/Alumni.tsx', 'src/pages/PrivacyPolicy.tsx',
    'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx', 'src/lib/workspace-tours.ts',
    'src/lib/activity-log.ts',
  ]) {
    assert.ok(existsSync(join(ROOT, f)), f);
    assert.ok(!read(f).includes(EM_DASH), f);
  }
});

// ── 9. On a database ────────────────────────────────────────────────

test('on a database: both migrations twice; the merge, and what each account reads and does', { skip: !PG && 'MIMS_PG not set' }, () => {
  psql(['-q', '-f', join(ROOT, M1)]);
  psql(['-q', '-f', join(ROOT, M1)]);
  psql(['-q', '-f', join(ROOT, M2)]);
  psql(['-q', '-f', join(ROOT, M2)]);
  const id = (n) => `12800000-0000-0000-0000-${String(n).padStart(12, '0')}`;
  const out = psql(['-qAt'], `
BEGIN;
-- Synthetic accounts only (example.org).
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  ('${id(1)}', 's128adv@example.org', now()), ('${id(2)}', 's128alu@example.org', now()), ('${id(3)}', 's128self@example.org', now()),
  ('${id(4)}', 's128ana@example.org', now()), ('${id(5)}', 's128pres@example.org', now()), ('${id(6)}', 's128cand@example.org', NULL),
  ('${id(7)}', 's128head@example.org', now()), ('${id(8)}', 's128adv2@example.org', now());
INSERT INTO public.user_roles (user_id, role) VALUES ('${id(3)}', 'member'), ('${id(6)}', 'candidate'), ('${id(8)}', 'advisor') ON CONFLICT DO NOTHING;
INSERT INTO public.members (id, user_id, first_name, surname, email, role, division, membership_status, fee_status, phone) VALUES
  ('${id(0xa1)}', '${id(1)}', 'Test', 'Advisor', 's128adv@example.org', 'advisor', 'none', 'active', 'exempt', '+39 000 0000001'),
  ('${id(0xa2)}', '${id(2)}', 'Test', 'Alumna', 's128alu@example.org', 'alumni', 'none', 'active', 'unpaid', '+39 000 0000002'),
  ('${id(0xa4)}', '${id(4)}', 'Test', 'Analyst', 's128ana@example.org', 'analyst', 'equity', 'active', 'unpaid', '+39 000 0000004'),
  ('${id(0xa5)}', '${id(5)}', 'Test', 'President', 's128pres@example.org', 'president', 'board', 'active', 'unpaid', '+39 000 0000005'),
  ('${id(0xa7)}', '${id(7)}', 'Test', 'Head', 's128head@example.org', 'head_of_division', 'equity', 'active', 'unpaid', '+39 000 0000007');
-- The merge, on these rows, inside this transaction.
\\i ${join(ROOT, M1)}
CREATE TEMP TABLE out (n serial, k text, v text);
GRANT ALL ON out, out_n_seq TO authenticated, anon;
INSERT INTO out (k, v) SELECT 'advisor row', role || '/' || membership_status || '/' || fee_status FROM public.members WHERE id = '${id(0xa1)}';
INSERT INTO out (k, v) SELECT 'alumna row', role || '/' || membership_status FROM public.members WHERE id = '${id(0xa2)}';
INSERT INTO out (k, v) SELECT 'advisor account', string_agg(role::text, ',') FROM public.user_roles WHERE user_id = '${id(8)}';
INSERT INTO out (k, v) SELECT 'backups', (SELECT count(*) FROM public.data_backup WHERE reason = 'step128: one alumni role' AND row_id IN ('${id(0xa1)}', '${id(0xa2)}'))::text;

-- Fixtures.
INSERT INTO public.partnerships (id, name, category, published) VALUES ('${id(0xf1)}', 'S128 Partner', 'company', true);
INSERT INTO public.partnership_benefits (partner_id, code, details) VALUES ('${id(0xf1)}', 'S128CODE', 'Ten per cent');
INSERT INTO public.events (id, title, date, place, event_type, registration_enabled, registration_audience, show_on_website) VALUES
  ('${id(0xe1)}', 'S128 alumni call', current_date + 10, 'Room A', 'alumni_call', false, 'members', false),
  ('${id(0xe2)}', 'S128 members only', current_date + 10, 'Room B', 'meeting', true, 'members', false),
  ('${id(0xe3)}', 'S128 internal meeting', current_date + 10, 'Room C', 'meeting', false, 'members', false),
  ('${id(0xe4)}', 'S128 public talk', current_date + 10, 'Room D', 'guest', true, 'public', true);
INSERT INTO public.archive_files (id, title, file_url, date, division, status, created_by) VALUES
  ('${id(0xd1)}', 'S128 draft', 'https://example.org/d.pdf', current_date, 'equity', 'draft', '${id(7)}'),
  ('${id(0xd2)}', 'S128 published', 'https://example.org/p.pdf', current_date, 'equity', 'published', '${id(7)}');
INSERT INTO public.workspace_resources (id, category, title) VALUES ('${id(0xc1)}', 'reports_templates', 'S128 template'), ('${id(0xc2)}', 'smm_instagram', 'S128 instagram');
INSERT INTO public.applications (id, user_id, semester_label, first_name, surname, bocconi_id, email, phone, degree_course, academic_year, first_choice, status, call_outcome, cv_viewed_by)
  VALUES ('${id(0xb1)}', '${id(6)}', 'Spring 2027', 'Test', 'Candidate', '0000000', 's128cand@example.org', '+39 000', 'BIEF', 'bachelor_1', 'equity', 'to_be_rejected', 'decline', '${id(5)}');
INSERT INTO public.interview_slots (division, slot_date, start_time, end_time, is_active) VALUES ('equity', '2031-03-03', '10:00', '10:30', true), ('macro', '2031-03-03', '10:00', '10:30', true);
INSERT INTO public.alumni (id, name, surname, graduation_year, company, city) VALUES ('${id(0xaa)}', 'Test', 'Alumnus', 2020, 'S128 Bank', 'S128 City');

CREATE FUNCTION pg_temp.as_(p uuid) RETURNS void LANGUAGE sql AS $f$ SELECT set_config('request.jwt.claim.sub', p::text, true) $f$;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SET LOCAL ROLE authenticated;

-- The alumna (an alumnus whose row still read active).
SELECT pg_temp.as_('${id(2)}');
INSERT INTO out (k, v) SELECT 'A codes', jsonb_array_length(public.member_benefits())::text;
INSERT INTO out (k, v) SELECT 'A events', string_agg(title, ',' ORDER BY title) FROM public.events WHERE title LIKE 'S128%';
INSERT INTO out (k, v) SELECT 'A website events', string_agg(title, ',' ORDER BY title) FROM public.website_events WHERE title LIKE 'S128%';
INSERT INTO out (k, v) SELECT 'A reports', string_agg(title, ',' ORDER BY title) FROM public.archive_files WHERE title LIKE 'S128%';
INSERT INTO out (k, v) SELECT 'A directory', coalesce((SELECT x ->> 'phone' FROM jsonb_array_elements(public.member_directory()) x WHERE x ->> 'surname' = 'Analyst'), 'null')
  || '/' || coalesce((SELECT x ->> 'email' FROM jsonb_array_elements(public.member_directory()) x WHERE x ->> 'surname' = 'Analyst'), 'null')
  || '/' || ((SELECT count(*) FROM jsonb_array_elements(public.member_directory()) x WHERE x ->> 'surname' = 'Analyst'))::text;
INSERT INTO out (k, v) SELECT 'A resources', string_agg(title, ',' ORDER BY title) FROM public.workspace_resources WHERE title LIKE 'S128%';
INSERT INTO out (k, v) SELECT 'A time machine', public.time_machine() ->> 'scope';
INSERT INTO out (k, v) SELECT 'A views', public.ws_views(auth.uid(), 'reports-archive') || '/' || public.ws_views(auth.uid(), 'smm-ig') || '/' || public.ws_views(auth.uid(), 'ops-treasury');
-- The former advisor.
SELECT pg_temp.as_('${id(1)}');
INSERT INTO out (k, v) SELECT 'advisor codes', jsonb_array_length(public.member_benefits())::text;
-- A self-registered account.
SELECT pg_temp.as_('${id(3)}');
INSERT INTO out (k, v) SELECT 'B events', coalesce(string_agg(title, ',' ORDER BY title), '') FROM public.events WHERE title LIKE 'S128%';
INSERT INTO out (k, v) SELECT 'B codes', jsonb_array_length(public.member_benefits())::text;
-- An analyst on the register.
SELECT pg_temp.as_('${id(4)}');
INSERT INTO out (k, v) SELECT 'C events', string_agg(title, ',' ORDER BY title) FROM public.events WHERE title LIKE 'S128%';
INSERT INTO out (k, v) SELECT 'C reports', string_agg(title, ',' ORDER BY title) FROM public.archive_files WHERE title LIKE 'S128%';
INSERT INTO out (k, v) SELECT 'C codes', jsonb_array_length(public.member_benefits())::text;
INSERT INTO out (k, v) SELECT 'C directory phone', coalesce((SELECT x ->> 'phone' FROM jsonb_array_elements(public.member_directory()) x WHERE x ->> 'surname' = 'Head'), 'null');
DO $d$ BEGIN PERFORM public.ws_view_roles('ops-fee'); INSERT INTO out (k, v) VALUES ('C view roles', 'callable');
  EXCEPTION WHEN insufficient_privilege THEN INSERT INTO out (k, v) VALUES ('C view roles', 'refused'); END $d$;
DO $d$ BEGIN INSERT INTO public.activity_logs (user_id, user_email, user_role, action, entity_type) VALUES (auth.uid(), 'x', 'x', 'x', 'x'); INSERT INTO out (k, v) VALUES ('C direct log', 'allowed');
  EXCEPTION WHEN insufficient_privilege THEN INSERT INTO out (k, v) VALUES ('C direct log', 'refused'); END $d$;
DO $d$ BEGIN INSERT INTO public.user_roles (user_id, role) VALUES ('${id(3)}', 'admin'); INSERT INTO out (k, v) VALUES ('C role insert', 'allowed');
  EXCEPTION WHEN OTHERS THEN INSERT INTO out (k, v) VALUES ('C role insert', 'refused'); END $d$;
SELECT count(*) FROM (SELECT public.log_activity('update', 'item', 'flood ' || g) FROM generate_series(1, 700) g) x;
INSERT INTO out (k, v) SELECT 'C slots', string_agg(DISTINCT division::text, ',' ORDER BY division::text) FROM public.interview_slots WHERE slot_date = '2031-03-03';
-- The Head of Division reads the draft.
SELECT pg_temp.as_('${id(7)}');
INSERT INTO out (k, v) SELECT 'D reports', string_agg(title, ',' ORDER BY title) FROM public.archive_files WHERE title LIKE 'S128%';
INSERT INTO out (k, v) SELECT 'D slots', (SELECT count(*) FROM public.interview_slots WHERE slot_date = '2031-03-03')::text;
-- The applicant.
SELECT pg_temp.as_('${id(6)}');
INSERT INTO out (k, v) SELECT 'F status', (public.my_application() ->> 'status') || '/' || (public.my_application() ? 'call_outcome')::text || '/' || (public.my_application() ? 'cv_viewed_by')::text;
INSERT INTO out (k, v) SELECT 'F own id', (SELECT count(*) FROM public.applications)::text;
DO $d$ BEGIN PERFORM status FROM public.applications; INSERT INTO out (k, v) VALUES ('F status column', 'readable');
  EXCEPTION WHEN insufficient_privilege THEN INSERT INTO out (k, v) VALUES ('F status column', 'refused'); END $d$;
INSERT INTO out (k, v) SELECT 'F slots', string_agg(DISTINCT division::text, ',') FROM public.interview_slots WHERE slot_date = '2031-03-03';
-- The President: Role Permissions ask for the code.
SELECT pg_temp.as_('${id(5)}');
SELECT set_config('request.jwt.claims', '{"sub":"${id(5)}","role":"authenticated","session_id":"s128-session"}', true);
DO $d$ BEGIN PERFORM public.role_access_apply('[{"role":"analyst","resource":"calendar","level":"none"}]'::jsonb); INSERT INTO out (k, v) VALUES ('E without a code', 'applied');
  EXCEPTION WHEN insufficient_privilege THEN INSERT INTO out (k, v) VALUES ('E without a code', SQLERRM); END $d$;
RESET ROLE;
INSERT INTO out (k, v) SELECT 'C browser entries', count(*)::text FROM public.activity_logs WHERE user_id = '${id(4)}' AND source = 'browser';
INSERT INTO out (k, v) SELECT 'unconfirmed', (SELECT count(*) FROM public.applications_unconfirmed(ARRAY['${id(0xb1)}'::uuid]))::text;
INSERT INTO public.step_up_grants (user_id, session_id, expires_at) VALUES ('${id(5)}', 's128-session', now() + interval '2 hours');
SET LOCAL ROLE authenticated;
INSERT INTO out (k, v) SELECT 'E with a code', (public.role_access_apply('[{"role":"analyst","resource":"calendar","level":"none"}]'::jsonb) IS NOT NULL)::text;
RESET ROLE;
DELETE FROM public.step_up_grants WHERE user_id = '${id(5)}';
CREATE TEMP TABLE last_change AS SELECT max(id) AS id FROM public.role_access_history;
GRANT SELECT ON last_change TO authenticated;
SET LOCAL ROLE authenticated;
DO $d$ BEGIN PERFORM public.role_access_undo((SELECT id FROM last_change)); INSERT INTO out (k, v) VALUES ('E undo without a code', 'undone');
  EXCEPTION WHEN insufficient_privilege THEN INSERT INTO out (k, v) VALUES ('E undo without a code', SQLERRM); END $d$;
RESET ROLE;
INSERT INTO out (k, v) SELECT 'E notices', count(*)::text FROM public.security_notices WHERE actor_id = '${id(5)}';
UPDATE public.security_notices SET created_at = now() - interval '61 minutes' WHERE digest_sent_at IS NULL;
INSERT INTO out (k, v) SELECT 'E digest', (public.process_security_digest() > 0)::text;
INSERT INTO out (k, v) SELECT 'E digest again', public.process_security_digest()::text;
INSERT INTO out (k, v) SELECT 'E recipients', ((SELECT count(*) FROM public.email_send_log WHERE template_name = 'ws_security_digest' AND recipient_email IN ('s128pres@example.org', '${ASSOCIATION}')))::text;
-- A visitor.
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
INSERT INTO out (k, v) SELECT 'H counts', coalesce(public.public_alumni_filter_count(NULL, 'S128 Bank', NULL)::text, 'null') || '/' || coalesce(public.public_alumni_match_count(NULL, 'S128 Bank', NULL)::text, 'null') || '/' || (public.public_alumni_filter_count() > 0)::text;
INSERT INTO out (k, v) SELECT 'H website events', coalesce(string_agg(title, ',' ORDER BY title), '') FROM public.website_events WHERE title LIKE 'S128%';
RESET ROLE;
-- Last, since it changes the former advisor: an alumnus who returns to an active role owes the fee again.
UPDATE public.members SET role = 'analyst', division = 'equity', membership_status = 'active' WHERE id = '${id(0xa1)}';
INSERT INTO out (k, v) SELECT 'returned fee', fee_status FROM public.members WHERE id = '${id(0xa1)}';
SELECT k || '=' || coalesce(v, 'null') FROM out ORDER BY n;
ROLLBACK;`).trim().split('\n').filter((l) => l.includes('='));
  const got = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  // The merge.
  assert.equal(got['advisor row'], 'alumni/alumni/exempt');
  assert.equal(got['alumna row'], 'alumni/alumni');
  assert.ok(got['advisor account'].split(',').includes('alumni') && !/advisor/.test(got['advisor account']), got['advisor account']);
  assert.equal(got.backups, '2');
  assert.equal(got['returned fee'], 'unpaid');
  // The alumni.
  assert.equal(got['A codes'], '1', 'alumni keep the partner codes');
  assert.equal(got['advisor codes'], '1');
  assert.equal(got['A events'], 'S128 internal meeting,S128 members only,S128 public talk', 'never the alumni calls');
  assert.equal(got['A website events'], 'S128 internal meeting,S128 members only,S128 public talk');
  assert.equal(got['A reports'], 'S128 published', 'the published reports only');
  assert.equal(got['A directory'], 'null/null/1', 'the directory without the telephone and the email address');
  assert.equal(got['A resources'], 'S128 template');
  assert.equal(got['A time machine'], 'all');
  assert.equal(got['A views'], 'true/false/false');
  // A self-registered account.
  assert.equal(got['B events'], 'S128 public talk');
  assert.equal(got['B codes'], '0');
  // An analyst.
  assert.equal(got['C events'], 'S128 alumni call,S128 internal meeting,S128 members only,S128 public talk');
  assert.equal(got['C reports'], 'S128 published');
  assert.equal(got['C codes'], '1');
  assert.equal(got['C directory phone'], '+39 000 0000007');
  assert.equal(got['C view roles'], 'refused');
  assert.equal(got['C direct log'], 'refused');
  assert.equal(got['C role insert'], 'refused');
  assert.equal(got['C browser entries'], '600', 'a page is held to 600 entries in ten minutes');
  assert.equal(got['C slots'], 'null', 'an analyst reads no slot, and asking does not fail');
  // The Head of Division.
  assert.equal(got['D reports'], 'S128 draft,S128 published');
  assert.equal(got['D slots'], '2', 'a reader of Technical Interviews still reads every slot');
  // The applicant.
  assert.equal(got['F status'], 'interview_completed/false/false');
  assert.equal(got['F own id'], '1');
  assert.equal(got['F status column'], 'refused');
  assert.equal(got['F slots'], 'equity', 'the slots of their own division');
  assert.equal(got.unconfirmed, '1');
  // The President.
  assert.equal(got['E without a code'], 'STEP_UP_REQUIRED');
  assert.equal(got['E with a code'], 'true');
  assert.equal(got['E undo without a code'], 'STEP_UP_REQUIRED', 'an undo is a change too');
  assert.equal(got['E notices'], '1');
  assert.equal(got['E digest'], 'true');
  assert.equal(got['E digest again'], '0');
  assert.equal(got['E recipients'], '2');
  // A visitor.
  assert.equal(got['H counts'], 'null/null/true', 'no count below 3 once filtered');
  assert.equal(got['H website events'], 'S128 public talk');
});
