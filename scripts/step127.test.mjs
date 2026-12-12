// Step 127: the President's fixes and improvements.
//
//   1. Report pages: Cite this report under the preview and the buttons;
//      a shorter dotted hero that fades into the white.
//   2. Division Fit: the new question, Back, no ticks and no arrows, the
//      result named "at Minerva"; the lion's new line, measured on a phone.
//   3. The history timeline: sideways on a phone, the 2021 figure fixed.
//   4. People > Network Analysis: the name, the tabs, the header row's
//      sorting and filters, the map on the whole screen, How it works in a
//      window, and the successful referrals as a tie (0.75).
//   5. Role Permissions: most pages open (the recruiting pages applied by
//      their functions), the access pages locked, a change counting only
//      on a page that can still be changed.
//   6. People > Members as the member directory; Settings > Users with the
//      details, the Emails column and the advisors and alumni.
//   7. My Profile > Membership: the welcome on the Milan sky, the story
//      card, the fee, the benefits and Career inside Minerva.
//   8. Recruiting: ticks for the downloads; Past Rounds erases only on
//      request. My Events and the person record.
//   9. The help, the manual, How To Use, the rules and the Privacy Policy
//      wording the President approved.
//  10. On a database: the four migrations, twice, and what each answers.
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
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step127-test');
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

const M_NETWORK = 'supabase/migrations/20270305090000_step127_network_referrals.sql';
const M_ROLES = 'supabase/migrations/20270305090100_step127_role_access_open.sql';
const M_DIRECTORY = 'supabase/migrations/20270305090200_step127_member_directory.sql';
const M_CIRCLE = 'supabase/migrations/20270305090300_step127_my_circle.sql';
const MIGRATIONS = [M_NETWORK, M_ROLES, M_DIRECTORY, M_CIRCLE];

// ── 1. Report pages ─────────────────────────────────────────────────

test('report pages: Cite this report after the preview and its buttons; a shorter hero that fades', () => {
  const page = read('src/pages/ReportPage.tsx');
  const cite = page.indexOf('data-report-cite');
  assert.ok(cite > 0, 'the citation has its own block');
  assert.ok(page.indexOf('</article>') > 0 && page.indexOf('</article>') < cite, 'after the report and its buttons');
  assert.match(page, /<div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-background\/0 to-background md:h-36" aria-hidden="true" data-hero-fade \/>/);
  assert.match(page, /<PageIntroduction\s+title=\{r\.title\}\s+transparentBackground\s+compact/);
  const intro = read('src/components/shared/PageIntroduction.tsx');
  assert.match(intro, /compact\?: boolean/);
  // The static page already reads Open and Download, then the details, then Cite.
  const statics = read('src/lib/static/render.ts');
  assert.ok(statics.includes('Cite this report'));
});

// ── 2. Division Fit and the lion ────────────────────────────────────

test('Division Fit: the question, Back beside Continue, no ticks and no arrows, the line on its own', async () => {
  const P = await load('src/lib/division-fit-progress.ts', 'progress');
  assert.equal(P.FIT_INTRO_TITLE, 'What division in Minerva suits you best?');
  assert.equal(P.FIT_RESULT_TITLE, P.FIT_INTRO_TITLE);
  assert.equal(P.fitPlaceTitle('Investment Research'), 'Investment Research at Minerva');
  const page = read('src/pages/DivisionFit.tsx');
  assert.match(page, /data-fit-back/);
  assert.match(page, /seen\.current\.push\(/, 'the screens already seen are kept in memory');
  assert.doesNotMatch(page, /ArrowRight/, 'no arrow on Let’s begin or Continue');
  assert.match(page, /<span className="block">Find the division that fits the way you think\.<\/span>/);
  assert.doesNotMatch(page, /only the preference stated in the application form is/);
  assert.match(page, /\{phase\.kind === 'result' && <h1 className="sr-only" data-fit-title>\{FIT_RESULT_TITLE\}<\/h1>\}/, 'no title over the result');
  assert.doesNotMatch(read('src/components/division-fit/FitOptions.tsx'), /\bCheck\b/, 'no tick at the end of an answer');
  const result = read('src/components/division-fit/FitResultView.tsx');
  assert.match(result, /fitPlaceTitle\(/);
  assert.doesNotMatch(result, /ArrowRight/);
  assert.ok(result.includes('Here’s where we think you’d feel at home'));
  // The engine stays on the server: the page holds no scoring.
  assert.doesNotMatch(page, /network-engine|division-fit-engine|scoreFit/);
});

test('the lion asks "Which division in Minerva is yours?", and it fits a 360-pixel phone', async () => {
  const L = await load('src/lib/division-fit-launcher.ts', 'launcher');
  assert.equal(L.FIT_LAUNCHER_LINES[0], 'Which division in Minerva is yours?');
  const css = read('src/index.css');
  assert.match(css, /@media \(max-width: 389px\) \{\s*\.fit-launcher__text \{ font-size: 1rem; \}[\s\S]*?\.fit-launcher__pill \{ padding-left: 1rem; \}\s*\}/);
});

// ── 3. The history timeline ─────────────────────────────────────────

test('Our History: the timeline moves sideways on a phone; a set figure stays as it was set', () => {
  const css = read('src/index.css');
  assert.match(css, /\.tl-scroller \{[^}]*touch-action: pan-x pan-y pinch-zoom;/);
  const tl = read('src/components/shared/HistoryTimeline.tsx');
  assert.match(tl, /const registry = media\.value > 0 \? undefined : counterFigure\(media\.label, snap\);/);
});

// ── 4. Network Analysis ─────────────────────────────────────────────

test('Network Analysis: the name everywhere, at the same address', async () => {
  assert.match(read('src/lib/workspace-nav.ts'), /\{ key: 'people-network', slug: 'network', label: 'Network Analysis',/);
  assert.match(read('src/lib/workspace-sections.ts'), /\{ key: 'people-network', label: 'Network Analysis' \}/);
  assert.match(read('src/lib/seo/share-cards.ts'), /\['network', 'Network Analysis'\]/);
  const R = await load('src/lib/access/role-access.ts', 'role-access-names');
  assert.equal(R.PAGE_NAMES['people-network'], 'People > Network Analysis');
  assert.match(read('src/lib/workspace-guide.ts'), /key: 'people-network', section: 'People', label: 'Network Analysis',/);
});

test('a successful referral ties the two people at 0.75, and the page shows the weight it applies', async () => {
  const E = await load('supabase/functions/_shared/network-engine.ts', 'engine');
  assert.equal(E.TIE_WEIGHTS.referral, 0.75);
  const groups = [
    { kind: 'referral', key: 'referral:a1:r1', semester: '2024-fall', members: ['a', 'r'] },
    { kind: 'report', key: 'rep1', semester: '2024-fall', members: ['a', 'b'] },
    { kind: 'division', key: 'div1', semester: '2024-fall', members: ['a', 'b', 'c'] },
  ];
  const res = E.analyseNetwork(groups, { ties: true });
  const tie = res.tieList.find((t) => (t.a === 'a' && t.b === 'r') || (t.a === 'r' && t.b === 'a'));
  assert.ok(tie, 'the referrer and the person who joined are tied');
  assert.equal(tie.weight, 0.75);
  assert.equal(res.groups.referral, 1);
  const a = res.scores.find((s) => s.id === 'a');
  assert.equal(a.groups.referral, 1);
  // The fingerprint moves with a new referral.
  assert.notEqual(E.inputFingerprint(groups, null), E.inputFingerprint(groups.slice(1), null));
  const V = await load('src/components/admin/people/network/network-view.ts', 'view');
  const row = V.TIE_TABLE.find((t) => t.label.startsWith('A successful referral'));
  assert.equal(Number(row.weight), E.TIE_WEIGHTS.referral);
  assert.equal(V.groupsLine({ report: 0, board: 0, division: 0, referral: 1 }), '1 successful referral');
  assert.match(V.sharedLine([0, 1, 0.75, 0, 0, 0, 0, 0, 1]), /one referred the other, who joined/);
  const api = read('src/lib/people-network-api.ts');
  assert.match(api, /export type NetworkTieRow = \[number, number, number, number, number, number, number, number\?, number\?\];/);
});

test('the referrals come from the past rounds, a referrer matched only by a name one person carries', () => {
  const sql = read(M_NETWORK);
  assert.match(sql, /ALTER TABLE public\.network_ties ADD COLUMN IF NOT EXISTS referral integer NOT NULL DEFAULT 0;/);
  assert.match(sql, /register_check = 'joined'/);
  assert.match(sql, /CASE WHEN ex\.n = 1 THEN ex\.node END/, 'exactly one person by the exact name');
  assert.match(sql, /'referral', 'referral:' \|\|/);
  // Its only deletions are network_store's own, copied unchanged from Step 112: no row is deleted by the migration.
  const before = read('supabase/migrations/20261129090000_step112_people_network.sql');
  for (const m of sql.matchAll(/^\s*(DELETE FROM [^\n]*)$/gm)) assert.ok(before.includes(m[1].trim()), m[1]);
  assert.doesNotMatch(sql, /\bTRUNCATE\b|\bDROP TABLE\b/);
});

test('the page: two tabs, How it works in a window, the map on the whole screen, a header row that sorts and filters', async () => {
  const page = read('src/components/admin/people/PeopleNetwork.tsx');
  assert.match(page, /\{ value: 'people', label: 'Well connected', icon: Users \},\s*\{ value: 'time', label: 'Over time', icon: LineChart \},/);
  assert.match(page, /role="tablist" aria-label="Network Analysis"[^>]*data-network-tabs/);
  assert.match(page, /data-network-how>/);
  assert.match(page, /data-network-how-window/);
  for (const k of ['position', 'name', 'period', 'division', 'degree', 'reports', 'boards']) assert.match(page, new RegExp(`aria-sort=\\{sortState\\(sort, '${k}'\\)\\}`), k);
  assert.match(page, /<ColumnFilter label="In the Society" options=\{PRESENCE\}/);
  assert.match(page, /useLatestSession\(\)/, 'loaded once per signed-in user');
  assert.doesNotMatch(page, /useAuth\(\)/);
  const map = read('src/components/admin/people/network/NetworkMap.tsx');
  assert.match(map, /data-network-fullscreen/);
  const S = await load('src/components/admin/kit/sort.ts', 'sort');
  assert.deepEqual(S.nextSort({ key: 'name', dir: 'asc' }, 'degree', 'desc'), { key: 'degree', dir: 'desc' });
  assert.deepEqual(S.nextSort({ key: 'degree', dir: 'desc' }, 'degree', 'desc'), { key: 'degree', dir: 'asc' });
  assert.equal(S.sortState({ key: 'name', dir: 'asc' }, 'name'), 'ascending');
  assert.equal(S.sortState({ key: 'name', dir: 'asc' }, 'degree'), 'none');
  assert.match(read('src/components/admin/people/network/PersonPanel.tsx'), /a successful referral 0\.75/);
});

// ── 5. Role Permissions ─────────────────────────────────────────────

test('Role Permissions: the recruiting pages and Members open, the access pages locked, one list on every layer', async () => {
  const R = await load('src/lib/access/role-access.ts', 'role-access');
  for (const k of ['applications-screening', 'applications-interview-calendar', 'applications-calls', 'people-members']) assert.equal(R.PAGE_RULES[k], 'any', k);
  for (const k of ['people-invites', 'settings-declarations', 'settings-users', 'settings-activity', 'applications-joiners', 'applications-archive', 'my-role', 'dashboard']) {
    assert.equal(R.PAGE_RULES[k], undefined, `${k} is locked`);
    assert.deepEqual(R.allowedLevels('analyst', k), [], `${k} offers nothing`);
  }
  assert.ok(R.FIXED_NAMES['people-invites'] && R.FIXED_NAMES['settings-declarations']);
  // A change saved on a page since locked is applied nowhere.
  const changes = R.changesFromRows([
    { role: 'analyst', resource: 'people-invites', level: 'manage' },
    { role: 'media_analyst', resource: 'applications-screening', level: 'view' },
  ]);
  assert.deepEqual(changes, { media_analyst: { 'applications-screening': 'view' } });
  // The functions read the same list, and so does the database.
  const E = await load('supabase/functions/_shared/access.ts', 'edge-access');
  assert.deepEqual([...E.EDITABLE_PAGES].sort(), Object.keys(R.PAGE_RULES).sort());
  E.setAccessChanges([{ role: 'analyst', resource: 'people-invites', level: 'manage' }]);
  assert.equal(E.roleChange('analyst', 'people-invites'), null, 'a locked page ignores a stored change');
  E.setAccessChanges([]);
  const sql = read(M_ROLES);
  const rule = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.ws_page_rule('), sql.indexOf('$$;', sql.indexOf('CREATE OR REPLACE FUNCTION public.ws_page_rule(')));
  const byRule = {};
  for (const m of rule.matchAll(/WHEN p_resource IN \(([^)]*)\) THEN '([a-z_]+)'/g)) byRule[m[2]] = [...m[1].matchAll(/'([a-z-]+)'/g)].map((x) => x[1]).sort();
  const codeRules = {};
  for (const [k, v] of Object.entries(R.PAGE_RULES)) (codeRules[v] ??= []).push(k);
  for (const k of Object.keys(codeRules)) codeRules[k].sort();
  assert.deepEqual(byRule, codeRules);
  for (const fn of ['ws_role_level', 'ws_role_changed', 'ws_role_hidden', 'ws_view_roles', 'my_role_access']) {
    const i = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`);
    assert.ok(i > 0, fn);
    assert.match(sql.slice(i, sql.indexOf('$$;', i)), /ws_page_rule\([a-z]+\.resource\) IS NOT NULL|ws_page_rule\(p_resource\) IS NULL/, `${fn} reads changes on editable pages only`);
  }
  // The recruiting pages' defaults, written from the code's table.
  const seed = sql.slice(sql.indexOf('INSERT INTO public.role_access_defaults'), sql.indexOf('ON CONFLICT (role, resource) DO UPDATE SET level = EXCLUDED.level;'));
  const rows = [...seed.matchAll(/\('([a-z_]+)', '([a-z-]+)', '([a-z]+)'\)/g)].map((m) => `${m[1]}|${m[2]}|${m[3]}`).sort();
  const expected = [];
  for (const role of R.EDITABLE_ROLES) for (const res of ['applications-screening', 'applications-interview-calendar', 'applications-calls']) {
    const l = R.defaultLevel(role, res);
    if (l !== 'none') expected.push(`${role}|${res}|${l}`);
  }
  // Step 128 removed the advisor's rows when the advisors became alumni (copied first).
  assert.deepEqual(rows.filter((r) => !r.startsWith('advisor|')), expected.sort());
  assert.doesNotMatch(sql, /DELETE FROM public\.role_access_defaults/, 'nothing deleted');
});

test('the recruiting functions apply a change through one helper; a role never changed keeps its list', async () => {
  const E = await load('supabase/functions/_shared/access.ts', 'edge-access-2');
  const H = await load('supabase/functions/_shared/recruiting-access.ts', 'recruiting-access');
  // Each bundle has its own copy of the changes: prime the helper's.
  const rows = [{ role: 'media_analyst', division: 'media' }, { role: 'analyst', division: 'equity' }, { role: 'head_of_division', division: 'macro' }];
  assert.deepEqual(H.raisedRows(rows, 'applications-screening', ['head_of_division']), [], 'nothing raised without a change');
  assert.equal(H.intakeOfRow({ role: 'media_analyst', division: 'media' }), H.intakeOfRow({ role: 'operations_analyst', division: 'operations' }), 'one joint intake');
  assert.equal(H.actsOnPage({ role: 'head_of_division' }, 'applications-screening', () => true), true);
  void E;
  for (const f of ['admin-applications', 'admin-interviews', 'recruiting-calls', 'application-archive']) {
    assert.match(read(`supabase/functions/${f}/index.ts`), /from '\.\.\/_shared\/recruiting-access\.ts'/, f);
  }
  const helper = read('supabase/functions/_shared/recruiting-access.ts');
  assert.match(helper, /sending or withdrawing an\s+\/\/ offer/);
  const screening = read('src/lib/applications-api.ts');
  assert.match(screening, /export function reviewerDivisionsOf\(\s*roles[\s\S]{0,700}changeOf: \(role: string\) =>/);
});

// ── 6. The member directory and Settings > Users ────────────────────

test('People, Members: the directory for every member, the whole record for the Board and Operations', async () => {
  const sql = read(M_DIRECTORY);
  const dir = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.member_directory()'), sql.indexOf('$$;', sql.indexOf('CREATE OR REPLACE FUNCTION public.member_directory()')));
  const keys = [...dir.matchAll(/'([a-z_]+)', (?:m\.|coalesce)/g)].map((m) => m[1]);
  assert.deepEqual(keys, ['id', 'first_name', 'surname', 'photo_url', 'division', 'role', 'phone', 'email', 'linkedin_url', 'since'], 'the shared details and nothing else');
  assert.match(dir, /m\.role::text NOT IN \('advisor', 'silent_advisor', 'alumni', 'admin', 'pending', 'candidate'\)/);
  assert.match(dir, /NOT IN \('alumni', 'expelled'\)/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.member_directory\(\) TO authenticated, service_role;/);
  assert.match(sql, /CREATE POLICY "members readable by staff" ON public\.members\s+FOR SELECT TO authenticated\s+USING \(public\.members_full_read\(auth\.uid\(\)\)\);/);
  assert.match(sql, /_user_id = auth\.uid\(\) OR auth\.role\(\) = 'service_role'/, 'a role question answered only for the caller (Step 120b)');
  const M = await load('src/lib/access/matrix.ts', 'matrix');
  assert.deepEqual([...M.MEMBERS_FULL_READ_ROLES].sort(), ['admin', 'head_of_asset_management', 'head_of_division', 'head_of_media', 'head_of_operations', 'operations_analyst', 'president', 'vice_president'].sort());
  assert.equal(M.readsMembersInFull(['analyst'], {}), false);
  assert.equal(M.readsMembersInFull(['head_of_division'], {}), true);
  assert.equal(M.readsMembersInFull(['analyst'], { analyst: { 'people-members': 'manage' } }), true, 'Full in Role Permissions reads it all');
  const page = read('src/components/admin/MembersManagement.tsx');
  assert.match(page, /scope\?: 'members' \| 'advisors'/);
  assert.match(page, /memberDirectory\(/);
  assert.doesNotMatch(page, /MemberEmailsDialog|memberEmailRegister/, 'the Emails column moved to Users');
  assert.match(read('src/hooks/useWorkspaceContentSearch.ts'), /member_directory/, 'the search reads the directory too');
});

test('Settings, Users: the details of each account, the Emails column and the advisors and alumni', () => {
  const page = read('src/components/admin/UserManagement.tsx');
  for (const h of ['Name', 'Email', 'Phone', 'In', 'Membership']) assert.match(page, new RegExp(`>${h}</th>`), h);
  assert.match(page, /<span className="sr-only">Photo<\/span>/);
  assert.match(page, /<MembersManagement scope="advisors" \/>/);
  assert.match(page, /data-users-advisors/);
  assert.match(page, /memberEmailRegister\(sessionRef\.current, memberIds, /);
  const fn = read('supabase/functions/admin-users/index.ts');
  assert.match(fn, /members/);
});

// ── 7. My Profile > Membership ──────────────────────────────────────

test('the welcome: a line of the reader\'s own path a day, three figures taking turns, the Milan sky', async () => {
  const H = await load('src/lib/membership-hero.ts', 'hero');
  const g = (semester, label, current, role) => ({ semester, label, current, roles: [{ role }] });
  const input = {
    firstName: 'Anna', reports: 3, people: 24, today: new Date(2026, 11, 10),
    semesters: [g('2026-fall', 'Fall 2026', true, 'Head of Macro Research'), g('2026-spring', 'Spring 2026', false, 'Macro Research Analyst'), g('2025-fall', 'Fall 2025', false, 'Macro Research Analyst')],
  };
  const lines = H.heroLines(input);
  assert.ok(lines.some((l) => l.startsWith("It's your Society, Anna")), 'it is their Society');
  assert.ok(lines.includes(H.heroLine(input)));
  assert.equal(H.heroLine(input), H.heroLine({ ...input }), 'the same all day');
  for (const l of lines) assert.doesNotMatch(l, /Your fifth semester with Minerva|semester with Minerva, as/, 'never the old headline');
  assert.equal(H.daysWithMinerva(input), Math.round((new Date(2026, 11, 10) - new Date(2025, 8, 1)) / 86400000) + 1);
  const facts = H.heroFacts(input);
  assert.deepEqual(facts.map((f) => f.key), ['since', 'days', 'semesters', 'reports', 'people', 'roles']);
  const t0 = H.heroTiles(facts, 0).map((f) => f.key);
  const t1 = H.heroTiles(facts, 1).map((f) => f.key);
  assert.deepEqual(t0, ['since', 'days', 'semesters']);
  assert.equal(new Set(t1).size, 3, 'three different figures at every turn');
  assert.notDeepEqual(t1, t0);
  const page = read('src/components/admin/profile/MembershipPage.tsx');
  assert.match(page, /lazy\(\(\) => import\('@\/components\/admin\/motion\/HeroSky'\)\)/);
  assert.match(page, /myCircle\(/);
  assert.doesNotMatch(page, /journeyLine/, 'not the old line');
  const turns = read('src/components/admin/motion/useTakingTurns.ts');
  assert.match(turns, /prefersLessMotion|reducedMotion/);
  const css = read('src/index.css');
  const block = css.slice(css.indexOf('.mh-turn'));
  for (const m of block.matchAll(/@keyframes mh-[\w-]+ \{[^@]*?\}\s*\}/g)) assert.doesNotMatch(m[0], /width|height|top:|left:|box-shadow|clip-path/, 'transform and opacity only');
  assert.match(css, /prefers-reduced-motion: reduce\)[^{]*\{[^}]*\.mh-turn[^}]*animation: none/);
});

test('my_circle counts for the caller alone and returns three numbers, never a name', () => {
  const sql = read(M_CIRCLE);
  assert.match(sql, /v_person := public\.my_person_id\(\);/);
  assert.match(sql, /RETURN jsonb_build_object\('teammates', v_team, 'coauthors', v_authors, 'people', v_people\);/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.my_circle\(\) FROM PUBLIC, anon;/);
  assert.match(read('src/lib/profile-api.ts'), /rpc\('my_circle'\)/);
});

test('the story card, the fee, the benefits and Career inside Minerva', async () => {
  const story = read('src/components/admin/profile/SemesterStoryCard.tsx');
  assert.match(story, /rounded-2xl bg-black/);
  assert.match(story, /<Instagram className="h-4 w-4"/);
  const fee = read('src/components/admin/profile/FeeStatusCard.tsx');
  assert.match(fee, /Your payment went through and was recorded on \$\{longDate\(f\.paidAt\)\}\. Thank you for supporting the Society\./);
  assert.doesNotMatch(fee, /Your payment\$\{amount/);
  const ben = read('src/components/admin/profile/MemberBenefits.tsx');
  assert.doesNotMatch(ben, /What our partner companies offer you as a member\./, 'no line of introduction');
  assert.match(ben, /max-h-14 max-w-\[82%\]/, 'the logos larger');
  assert.match(ben, /data-benefit-details/);
  const card = read('src/components/admin/profile/CareerJourney.tsx');
  assert.doesNotMatch(card, /Remember your first report/);
  assert.match(card, /font-body text-sm leading-snug/, 'report titles in the body font');
  const J = await load('src/lib/career-journey.ts', 'career');
  assert.equal(J.chapterMemory([{ role: 'Head of Asset Management', division: 'board' }], 1, 3),
    'The research of every division and every fund in your care, and a hand for every Head who needs one.');
  assert.equal(J.chapterMemory([{ role: 'Equity Research Analyst', division: 'equity' }], 0, 3, { semesters: 2, reports: 2 }),
    'Where it all began: 2 semesters in Equity Research, with 2 reports to show for it.');
});

// ── 8. Recruiting, My Events and the person record ─────────────────

test('Candidates Screening: tick the candidates whose documents you want', () => {
  const page = read('src/components/admin/CandidatesManagement.tsx');
  assert.match(page, /data-screening-pick-all/);
  assert.match(page, /data-screening-pick\b/);
  assert.match(page, /data-screening-picked/);
  assert.match(page, /downloadRows/);
  assert.doesNotMatch(page, /Earlier rounds<\/Button>|>Earlier rounds</, 'no Earlier rounds button');
});

test('Past Rounds: no Delete in the window; erased only on request, with the day it arrived', () => {
  const win = read('src/components/admin/earlier-rounds/ArchiveEntryDialog.tsx');
  assert.doesNotMatch(win, /Delete application/);
  assert.doesNotMatch(win, /deleteArchiveEntry/);
  assert.match(win, /data\.can_keep && !e\.person_id && \(/, 'in the window only for an applicant with no person file');
  assert.match(win, /<EraseOnRequestDialog/);
  const erase = read('src/components/admin/earlier-rounds/EraseOnRequest.tsx');
  assert.match(erase, /deleteArchiveEntry\(sessionRef\.current, target\.id, requestedOn\)/);
  assert.match(erase, /disabled=\{!requestedOn \|\| requestedOn > today \|\| busy\}/);
  assert.match(read('src/components/admin/people/PersonJoining.tsx'), /<EraseOnRequestDialog/);
  const fn = read('supabase/functions/application-archive/index.ts');
  assert.match(fn, /if \(!requestedOn && !due\) \{/, 'the server asks for the request unless the four years are over');
  assert.match(read('src/lib/application-archive.ts'), /export async function deleteArchiveEntry\(session: SessionSource, id: string, requestedOn: string\)/);
});

test('My Events: a quiet empty line, a calendar, no totals, and earlier semesters under the table', () => {
  const kit = read('src/components/admin/calendar/CalendarKit.tsx');
  assert.match(kit, /quiet\?: boolean/);
  const mine = read('src/components/admin/events/MyEvents.tsx');
  assert.match(mine, /title="Nothing open for registration right now" quiet \/>/);
  assert.match(mine, /CalendarDays/);
  assert.match(mine, /data-my-events-earlier/);
});

test('the person record: the LinkedIn icon beside the name, the code under it, no Profile section', () => {
  const rec = read('src/components/admin/PersonRecord.tsx');
  assert.match(rec, /data-person-linkedin/);
  assert.match(rec, /safeLinkedInUrl\(/);
  assert.match(rec, /data-person-code/);
  assert.match(rec, /data-person-figures/);
  assert.doesNotMatch(rec, /Open the profile|'After Minerva' : 'Profile'/);
  assert.match(rec, />After Minerva<\/h3>/);
});

// ── 9. Help, manual, How To Use, rules, Privacy Policy ─────────────

test('the help, the manual, How To Use, the tours and the rules say what changed', () => {
  const guide = read('src/lib/workspace-guide.ts');
  for (const s of ["{ id: 'directory', title: 'The directory, and the whole record'", "{ id: 'recruiting', title: 'Recruiting: Screening, Technical and Phone Interviews'", "{ id: 'advisors-alumni', title: 'Alumni'", "{ id: 'downloads', title: 'Downloading the CVs and the answers'", 'Erase on request', 'a successful referral, the member who referred somebody', 'on the night sky over Milan']) {
    assert.ok(guide.includes(s), s);
  }
  const manual = read('src/lib/workspace-manual.ts');
  for (const s of ['Step 127: the member directory and the association register', 'Network Analysis (Network until Step 127', 'What division in Minerva suits you best?', 'Erase on request']) assert.ok(manual.includes(s), s);
  const how = read('src/components/admin/HowToUse.tsx');
  const recent = how.slice(how.indexOf('const RECENT_IMPROVEMENTS = ['));
  assert.ok(recent.indexOf('(Step 127)') > 0 && recent.indexOf('(Step 127)') < recent.indexOf('(Step 126b)'), 'Step 127 first');
  assert.match(read('src/lib/workspace-tours.ts'), /title: 'Network Analysis'/);
  const agents = read('AGENTS.md');
  for (const w of ['member_directory()', 'EraseOnRequestDialog', 'membership-hero.ts', 'TIE_WEIGHTS.referral', 'recruiting-access.ts', 'EDITABLE_PAGES', 'fitPlaceTitle']) assert.ok(agents.includes(w), w);
  assert.ok(read('supabase/AGENTS.md').includes('the successful referrals of the past rounds (Step 127'));
});

test('the Privacy Policy carries the two paragraphs the President approved', () => {
  const policy = read('src/pages/PrivacyPolicy.tsx').replace(/\s+/g, ' ');
  assert.ok(policy.includes('the Workspace analyses the records it already keeps about participation in the Society&apos;s activities, including which member referred a person who then joined the Society, and computes statistical indicators'));
  assert.ok(policy.includes('Member directory.'));
  // Step 128: alumni read the directory too, without the telephone and the email address (approved wording).
  assert.ok(policy.includes('every member on the current register, and every alumnus with a Workspace account, can see in the Workspace the name, photograph, division, role, telephone number, email address, LinkedIn profile and joining semester of the current members; alumni do not see the telephone number or the email address'));
  assert.ok(policy.includes('is visible only to the Board of Directors and Operations'));
  assert.match(policy, /lastUpdated="December (10th|11th|12th), 2026"/);
});

test('no em dash in anything Step 127 added or changed', () => {
  for (const f of [
    ...MIGRATIONS, 'scripts/step127.test.mjs', 'AGENTS.md', 'supabase/AGENTS.md',
    'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx', 'src/lib/workspace-tours.ts',
    'src/components/admin/people/PeopleNetwork.tsx', 'src/components/admin/kit/SortHeader.tsx', 'src/components/admin/kit/sort.ts',
    'src/lib/membership-hero.ts', 'src/components/admin/motion/HeroSky.tsx', 'src/components/admin/motion/useTakingTurns.ts',
    'src/components/admin/profile/MembershipPage.tsx', 'src/components/admin/profile/CareerJourney.tsx', 'src/lib/career-journey.ts',
    'src/components/admin/earlier-rounds/EraseOnRequest.tsx', 'src/components/admin/PersonRecord.tsx', 'src/components/admin/UserManagement.tsx',
    'src/components/admin/MembersManagement.tsx', 'supabase/functions/_shared/recruiting-access.ts', 'src/pages/DivisionFit.tsx', 'src/pages/PrivacyPolicy.tsx',
  ]) assert.ok(!read(f).includes(EM_DASH), f);
});

// ── 10. On a database ───────────────────────────────────────────────

test('on a database: the four migrations twice; the directory, the full record, the circle, referrals and locked pages', { skip: !PG && 'MIMS_PG not set' }, () => {
  // Step 124's test writes its own versions of the role functions on the
  // replica: run Step 127's after it, twice each.
  for (const m of MIGRATIONS) { psql(['-q', '-f', join(ROOT, m)]); psql(['-q', '-f', join(ROOT, m)]); }
  const out = psql(['-qAt'], `
BEGIN;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
CREATE TEMP TABLE tu (uid uuid, role text, division text);
INSERT INTO tu VALUES
 (gen_random_uuid(), 'analyst', 'equity'), (gen_random_uuid(), 'head_of_division', 'equity'), (gen_random_uuid(), 'media_analyst', 'media'),
 (gen_random_uuid(), 'operations_analyst', 'operations'), (gen_random_uuid(), 'alumni', 'none'), (gen_random_uuid(), 'advisor', 'none');
INSERT INTO auth.users (id, email) SELECT uid, role || '@t127.example' FROM tu;
INSERT INTO public.user_roles (user_id, role, division) SELECT uid, role::public.app_role, division::public.org_division FROM tu ON CONFLICT DO NOTHING;
CREATE TEMP TABLE out (n serial, k text, v text);
GRANT ALL ON out, out_n_seq, tu TO authenticated;
CREATE FUNCTION pg_temp.as_user(p_role text) RETURNS void LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub', (SELECT uid::text FROM tu WHERE role = p_role), true); $$;
CREATE FUNCTION pg_temp.uid(p_role text) RETURNS uuid LANGUAGE sql AS $$ SELECT uid FROM tu WHERE role = p_role $$;

-- The directory: every current member, only the shared details.
SELECT pg_temp.as_user('analyst');
INSERT INTO out (k, v) SELECT 'directory keys', (SELECT string_agg(k, ',' ORDER BY k) FROM (SELECT DISTINCT jsonb_object_keys(e) AS k FROM jsonb_array_elements(public.member_directory()) e) x);
INSERT INTO out (k, v) SELECT 'directory count matches', (jsonb_array_length(public.member_directory()) = (SELECT count(*) FROM public.members m WHERE m.role::text NOT IN ('advisor','silent_advisor','alumni','admin','pending','candidate') AND coalesce(m.membership_status::text,'active') NOT IN ('alumni','expelled') AND lower(btrim(coalesce(m.email,''))) <> 'as.minerva@unibocconi.it'))::text;
INSERT INTO out (k, v) SELECT 'directory has no advisor', (NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.member_directory()) e WHERE e->>'role' IN ('advisor','silent_advisor','alumni')))::text;
SELECT pg_temp.as_user('alumni');
INSERT INTO out (k, v) SELECT 'alumni directory', public.member_directory()::text;

-- The whole record: the Board and Operations only, on every layer, each asked as themselves.
CREATE FUNCTION pg_temp.full_read_as(p_role text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT uid::text FROM tu WHERE role = p_role), true);
  RETURN public.members_full_read((SELECT uid FROM tu WHERE role = p_role))::text;
END $$;
INSERT INTO out (k, v) SELECT 'full read ' || role, pg_temp.full_read_as(role) FROM tu ORDER BY role;
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('analyst');
INSERT INTO out (k, v) SELECT 'analyst reads members table', (SELECT count(*) FROM public.members)::text;
SELECT pg_temp.as_user('head_of_division');
INSERT INTO out (k, v) SELECT 'head reads members table', ((SELECT count(*) FROM public.members) > 0)::text;
SELECT pg_temp.as_user('analyst');
INSERT INTO out (k, v) SELECT 'analyst asks about another', public.members_full_read((SELECT uid FROM tu WHERE role = 'head_of_division'))::text;
RESET ROLE;

-- My circle: the caller's own counts, zeros for a person not on record.
SELECT pg_temp.as_user('advisor');
INSERT INTO out (k, v) SELECT 'circle nobody', public.my_circle()::text;
UPDATE public.members SET user_id = pg_temp.uid('media_analyst')
 WHERE id = (SELECT m.id FROM public.members m JOIN public.person_records pr ON pr.record_type = 'member' AND pr.record_id = m.id
              JOIN public.roster_entries e ON e.person_id = pr.person_id GROUP BY m.id ORDER BY count(*) DESC, m.id LIMIT 1);
SELECT pg_temp.as_user('media_analyst');
INSERT INTO out (k, v) SELECT 'circle keys', (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(public.my_circle()) k);
INSERT INTO out (k, v) SELECT 'circle counts someone', ((public.my_circle()->>'people')::int > 0)::text;

-- Referrals: one tie for a name one person carries, none for an unknown name.
CREATE TEMP TABLE pick AS
  SELECT (SELECT p.id FROM public.people p WHERE EXISTS (SELECT 1 FROM public.roster_entries e WHERE e.person_id = p.id) ORDER BY p.id LIMIT 1) AS joined,
         (SELECT p.id FROM public.people p WHERE EXISTS (SELECT 1 FROM public.roster_entries e WHERE e.person_id = p.id)
             AND (SELECT count(*) FROM public.people q WHERE q.name_key = p.name_key) = 1 ORDER BY p.id DESC LIMIT 1) AS referee;
INSERT INTO public.application_archive (import_key, round_key, round_label, full_name, keep_until, person_id, register_check, referred_by)
SELECT 'step127-test-a', '2024-fall', 'Fall 2024', 'Test Joined', '2029-01-15', joined, 'joined', (SELECT first_name || ' ' || surname FROM public.people WHERE id = referee) FROM pick;
INSERT INTO public.application_archive (import_key, round_key, round_label, full_name, keep_until, person_id, register_check, referred_by)
SELECT 'step127-test-b', '2024-fall', 'Fall 2024', 'Test Joined Again', '2029-01-15', joined, 'joined', 'Nobody Withthisname Atall' FROM pick;
INSERT INTO out (k, v) SELECT 'referral groups', (SELECT count(*) FROM jsonb_array_elements(public.network_input()->'groups') g WHERE g->>'kind' = 'referral')::text;
INSERT INTO out (k, v) SELECT 'referral pair', (SELECT bool_and((g->'members') @> to_jsonb(ARRAY[(SELECT joined::text FROM pick), (SELECT referee::text FROM pick)])) FROM jsonb_array_elements(public.network_input()->'groups') g WHERE g->>'kind' = 'referral')::text;

-- Role Permissions: a change on a locked page counts nowhere; a recruiting change everywhere.
INSERT INTO public.role_access_changes (role, resource, level) VALUES ('analyst', 'people-invites', 'manage'), ('media_analyst', 'applications-screening', 'view')
  ON CONFLICT (role, resource) DO UPDATE SET level = EXCLUDED.level;
INSERT INTO out (k, v) SELECT 'locked page level', public.ws_role_level('analyst', 'people-invites');
INSERT INTO out (k, v) SELECT 'recruiting level', public.ws_role_level('media_analyst', 'applications-screening');
INSERT INTO out (k, v) SELECT 'recruiting view roles', ('media_analyst' = ANY (public.ws_view_roles('applications-screening')))::text;
INSERT INTO out (k, v) SELECT 'invites view roles', ('analyst' = ANY (public.ws_view_roles('people-invites')))::text;
INSERT INTO out (k, v) SELECT 'recruiting defaults', (SELECT count(*) FROM public.role_access_defaults WHERE resource IN ('applications-screening','applications-interview-calendar','applications-calls'))::text;
INSERT INTO out (k, v) SELECT 'head default', public.ws_role_level('head_of_division', 'applications-screening');

SELECT k || '=' || coalesce(v, 'null') FROM out ORDER BY n;
ROLLBACK;`).trim().split('\n').filter((l) => l.includes('='));
  const got = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  assert.equal(got['directory keys'], 'division,email,first_name,id,linkedin_url,phone,photo_url,role,since,surname');
  assert.equal(got['directory count matches'], 'true');
  assert.equal(got['directory has no advisor'], 'true');
  assert.equal(got['alumni directory'], '[]', 'an alumnus does not read the directory');
  assert.equal(got['full read analyst'], 'false');
  assert.equal(got['full read media_analyst'], 'false');
  assert.equal(got['full read advisor'], 'false');
  assert.equal(got['full read alumni'], 'false');
  assert.equal(got['full read head_of_division'], 'true');
  assert.equal(got['full read operations_analyst'], 'true');
  assert.equal(got['analyst reads members table'], '0', 'the table refuses the whole record to an analyst');
  assert.equal(got['head reads members table'], 'true');
  assert.equal(got['analyst asks about another'], 'false', 'never about another account');
  assert.equal(got['circle nobody'], '{"people": 0, "coauthors": 0, "teammates": 0}');
  assert.equal(got['circle keys'], 'coauthors,people,teammates');
  assert.equal(got['circle counts someone'], 'true');
  assert.equal(got['referral groups'], '1', 'one referral, the unknown name ties nobody');
  assert.equal(got['referral pair'], 'true');
  assert.equal(got['locked page level'] === 'manage', false, 'a change on a locked page is not applied');
  assert.equal(got['recruiting level'], 'view');
  assert.equal(got['recruiting view roles'], 'true');
  assert.equal(got['invites view roles'], 'false');
  assert.equal(got['recruiting defaults'], '18');
  assert.equal(got['head default'], 'manage');
});
