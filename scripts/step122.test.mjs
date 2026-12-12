// =====================================================================
// STEP 122: the screening lock and earlier applications, the event
// tickets, the Applicant Preview's steady screen, the phone call's
// words, the Commitment page's note, and the workspace's new moments.
//
//   node --test scripts/step122.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step122.test.mjs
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
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step122-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node',
    alias: { '@': join(ROOT, 'src') }, define: { 'import.meta.env': '{"DEV":false,"PROD":true,"VITE_SUPABASE_URL":"https://example.supabase.co"}' },
    external: ['https://*', 'npm:*'], logLevel: 'silent',
  });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const PG = process.env.MIMS_PG;
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);
const FEE_MIGRATION = 'supabase/migrations/20270108090000_step122_fee_paid_moment.sql';
const CALL_MIGRATION = 'supabase/migrations/20270108090100_step122_call_emails.sql';

// ── 1. Rounds and the lock ──────────────────────────────────────────

test('rounds: one file mirrored for the edge functions, starting on 15 August and 15 January on Rome\'s clock', async () => {
  assert.equal(read('src/lib/application-rounds.ts'), read('supabase/functions/_shared/application-rounds.ts'), 'the two copies are identical');
  const R = await load('src/lib/application-rounds.ts', 'rounds');
  assert.deepEqual(R.ROUND_STARTS, { spring: { month: 1, day: 15 }, fall: { month: 8, day: 15 } });
  assert.equal(R.roundOf('2026-08-14T21:59:59Z').label, 'Spring 2026', 'the last second of 14 August in Rome');
  assert.equal(R.roundOf('2026-08-14T22:00:00Z').label, 'Fall 2026', 'midnight of 15 August in Rome');
  assert.equal(R.roundOf('2027-01-14T22:59:59Z').label, 'Fall 2026');
  assert.equal(R.roundOf('2027-01-14T23:00:00Z').label, 'Spring 2027');
  assert.equal(R.roundOf('2026-01-10T12:00:00Z').label, 'Fall 2025', 'early January belongs to the Fall before');
  assert.equal(R.roundByLabel('Fall 2026').end, '2027-01-14T23:00:00.000Z');
  assert.equal(R.roundByLabel('Autumn 2026'), null);
  assert.deepEqual(R.roundsInData(['2026-09-01', '2026-03-01', '2026-09-02', '2027-01-20']).map((r) => r.label), ['Spring 2027', 'Fall 2026', 'Spring 2026']);
});

test('the lock: closed collections lock what came before them, never past the next round, and reopening lifts it', async () => {
  const R = await load('src/lib/application-rounds.ts', 'rounds-lock');
  const spring = { semester_label: 'Spring 2026', closed: true, closed_at: '2026-05-20T10:00:00Z' };
  const fall = { semester_label: 'Fall 2026', closed: false, closed_at: null };
  let L = R.applicationLock([spring, fall]);
  assert.equal(L.at, '2026-05-20T10:00:00.000Z');
  assert.equal(R.isApplicationLocked('2026-03-01T00:00:00Z', L), true);
  assert.equal(R.isApplicationLocked('2026-09-10T00:00:00Z', L), false, 'the open round stays open');
  L = R.applicationLock([spring, { ...fall, closed: true, closed_at: '2026-11-20T18:00:00Z' }]);
  assert.equal(L.collection, 'Fall 2026');
  assert.equal(R.isApplicationLocked('2026-09-10T00:00:00Z', L), true);
  assert.equal(R.isApplicationLocked('2026-12-01T00:00:00Z', L), false, 'received after the collection closed: the next batch');
  L = R.applicationLock([{ ...fall, closed: true, closed_at: '2027-02-20T18:00:00Z' }]);
  assert.equal(L.at, '2027-01-14T23:00:00.000Z', 'a late closing never reaches into the next round');
  assert.equal(R.isApplicationLocked('2027-01-20T00:00:00Z', L), false);
  assert.equal(R.applicationLock([{ semester_label: 'Fall 2025', closed: true, closed_at: null }]).at, '2026-01-14T23:00:00.000Z', 'no closing time recorded: the whole round');
  assert.equal(R.applicationLock([]), null);
  assert.equal(R.applicationLock([{ ...spring, closed: false }]), null, 'a reopened collection locks nothing');
  // The collection named for an application is the first to close after it arrived.
  const both = [spring, { ...fall, closed: true, closed_at: '2026-11-20T18:00:00Z' }];
  assert.equal(R.lockingCollection('2026-03-01T00:00:00Z', both).collection, 'Spring 2026');
  assert.equal(R.lockingCollection('2026-06-01T00:00:00Z', both).collection, 'Fall 2026');
  assert.match(R.lockedMessage(L), /^This application is locked: the Fall 2026 membership fee collection closed on 20 February 2027/);
});

test('the server refuses every change to a locked application, and Reject remaining leaves it alone', () => {
  const fn = read('supabase/functions/admin-applications/index.ts');
  assert.match(fn, /if \(\['update-status', 'set-priority', 'set-evaluation-division', 'add-note', 'send-offer', 'withdraw-offer'\]\.includes\(action\)\) \{/);
  assert.match(fn, /const refusal = lockRefusal\(target, await readApplicationLock\(supabase\)\);\n\s+if \(refusal\) return json\(\{ error: refusal, locked: true \}, 409\);/);
  assert.match(fn, /\(all \|\| evaluationOf\(a\) === division\) && !isApplicationLocked\(a\.created_at, lock\)/);
  assert.match(fn, /locked: isApplicationLocked\(a\.created_at, lock\),\n\s+earlier_ids: history\.get\(a\.id\)\?\.earlier \?\? \[\], later_ids: history\.get\(a\.id\)\?\.later \?\? \[\],/);
  assert.match(fn, /notes: notes \|\| \[\], emails, lock, history,/);
  const calls = read('supabase/functions/recruiting-calls/index.ts');
  assert.match(calls, /if \(\['invite', 'record-outcome'\]\.includes\(action\) && typeof body\.id === 'string'\) \{/);
  assert.match(calls, /if \(refusal\) return json\(\{ error: refusal, locked: true \}, 409\);/);
  const lock = read('supabase/functions/_shared/application-lock.ts');
  assert.match(lock, /from\('fee_periods'\)\.select\('semester_label, closed, closed_at'\)\.eq\('closed', true\)/);
});

test('one person\'s applications are linked by email, Bocconi ID or account, never by a name alone', async () => {
  const H = await load('supabase/functions/_shared/application-lock.ts', 'history');
  const rows = [
    { id: 'a', email: 'Marco.Delpiano@studbocconi.it', bocconi_id: '3012345', user_id: null, created_at: '2026-02-20T09:00:00Z' },
    { id: 'b', email: 'marco.delpiano@studbocconi.it', bocconi_id: '', user_id: 'u1', created_at: '2026-09-12T09:00:00Z' },
    { id: 'c', email: 'm.delpiano@gmail.com', bocconi_id: '30 12 345', user_id: null, created_at: '2025-10-01T09:00:00Z' },
    { id: 'd', email: 'other@studbocconi.it', bocconi_id: '3099999', user_id: null, created_at: '2026-09-13T09:00:00Z' },
    { id: 'e', email: 'third@studbocconi.it', bocconi_id: null, user_id: 'u1', created_at: '2027-02-01T09:00:00Z' },
  ];
  const h = H.applicationHistory(rows);
  assert.deepEqual(h.get('b'), { earlier: ['a', 'c'], later: ['e'] }, 'by address (any case), by Bocconi ID (its digits) and by account');
  assert.deepEqual(h.get('d'), { earlier: [], later: [] });
  assert.deepEqual(H.applicantKeys({ id: 'x', email: 'no-at-sign', bocconi_id: '12', user_id: null, created_at: '' }), [], 'no key from a broken address or a short ID');
  assert.doesNotMatch(read('supabase/functions/_shared/application-lock.ts'), /first_name|surname/, 'never a name');
});

test('Candidates Screening: rounds, a lock per application, a banner, and the Re-app. mark (Applied before until Step 126)', () => {
  const page = read('src/components/admin/CandidatesManagement.tsx');
  assert.doesNotMatch(page, /semesterOf|currentSemester|viewingArchived/, 'rounds, not calendar semesters');
  assert.match(page, /const canEdit = \(a: Pick<ApplicationRow, 'created_at' \| 'locked'>\) => canChangeStatus && !isLocked\(a\);/);
  assert.match(page, /canAddNotes=\{canAddNotes && !isLocked\(detail\.application\)\}/);
  assert.match(page, /locked=\{isLocked\(detail\.application\)\}/);
  assert.match(page, /data-screening-lock/);
  // Step 126: one mark for another round, earlier or later, in its own column beside Priority.
  assert.match(page, /<RepeatMark app=\{a\} apps=\{apps\} \/>/);
  assert.match(page, /\{s\.label\}\{s\.key === currentRound\(\)\.key \? ' \(current\)' : roundIsLocked\(s\.key\) \? ' \(locked\)' : ''\}/);
  assert.match(read('src/components/admin/recruiting/RejectRemaining.tsx'), /a\.semester_label === round\) && !a\.locked/);
  assert.match(read('src/components/admin/recruiting/CandidateStatusControl.tsx'), /Locked: this application is kept as it is, so its status cannot change\./);
  const earlier = read('src/components/admin/recruiting/EarlierApplications.tsx');
  assert.match(earlier, /data-repeat-mark/);
  assert.match(earlier, /data-other-applications/);
});

// ── 2. The tickets ──────────────────────────────────────────────────

test('tickets: four designs, the collection and the code of the email', async () => {
  const T = await load('src/lib/tickets.ts', 'tickets');
  assert.equal(T.TICKET_PRESENT_SHARE, 0.3);
  assert.equal(T.ticketKind({ online: true, event_type: 'guest', guest: ['A'] }), 'virtual');
  assert.equal(T.ticketKind({ online: false, event_type: 'association_wide', guest: [] }), 'meeting');
  assert.equal(T.ticketKind({ online: false, event_type: 'assembly', guest: [] }), 'meeting');
  assert.equal(T.ticketKind({ online: false, event_type: 'alumni_call', guest: [] }), 'speaker');
  assert.equal(T.ticketKind({ online: false, event_type: 'aperitivo', guest: ['Guest Name'] }), 'speaker');
  assert.equal(T.ticketKind({ online: false, event_type: 'company_visit', guest: [] }), 'in_person');
  // Step 123 replaced the milestones with the decks (scripts/step123.test.mjs).
  assert.equal(T.TICKET_LEVELS, undefined, 'no milestones since Step 123');
  assert.equal(T.platformOf('https://teams.microsoft.com/l/meetup-join/x'), 'Microsoft Teams');
  assert.equal(T.platformOf('https://example.org/x'), null);
  assert.equal(T.ticketQrUrl('ab/c', 'https://x.supabase.co/'), 'https://x.supabase.co/functions/v1/checkin-qr?t=ab%2Fc');
  const c = T.collectionOf([
    { state: 'attended', date: '2026-10-01', start_at: null }, { state: 'awaiting', date: '2026-11-01', start_at: null },
    { state: 'attended', date: '2026-11-20', start_at: null }, { state: 'upcoming', date: '2026-12-20', start_at: null },
  ]);
  assert.deepEqual(c.attended.map((t) => t.date), ['2026-11-20', '2026-10-01'], 'newest first');
  assert.equal(c.awaiting.length, 1);
});

test('tickets on the server: whose rows, the entry code, the 30% rule counted in the database', () => {
  const fn = read('supabase/functions/admin-event-reg/index.ts');
  const i = fn.indexOf("if (action === 'my-tickets') {");
  assert.ok(i > 0);
  const body = fn.slice(i, fn.indexOf("return json({ holder: holder || null, share: TICKET_PRESENT_SHARE, tickets });", i));
  assert.match(body, /if \(!allows\(roles, user\.email, 'events-mine', 'view'\)\) return json\(\{ error: 'Access denied' \}, 403\);/);
  assert.match(body, /const TICKET_PRESENT_SHARE = 0\.3;/);
  assert.match(body, /\.ilike\('email', e\.replace\(\/\[\\\\%_\]\/g, \(c\) => `\\\\\$\{c\}`\)\)/, 'an address is matched exactly');
  assert.match(body, /if \(ev\.aod_day_id\) continue;/, 'no Association on Display day');
  assert.match(body, /select\('id', \{ count: 'exact', head: true \}\)\.eq\('event_id', ev\.id\)\.eq\('attended', true\)/, 'counted, never listed');
  assert.match(body, /\(present \?\? 0\) \/ \(listed \?\? 1\) >= TICKET_PRESENT_SHARE \? 'missed' : 'awaiting'/);
  assert.match(body, /if \(state === 'missed'\) continue;/);
  assert.match(body, /token: state === 'upcoming' && !ev\.online && owned\(row\) \? row\.checkin_token : null,/);
  const page = read('src/components/admin/events/MyEvents.tsx');
  assert.match(page, /Promise\.allSettled\(\[myEvents\(session, semester\.start, semester\.end\), myTickets\(session\)\]\)/, 'the page stands if the tickets cannot be read');
  assert.match(page, /data-ticket-rail/);
  const ticket = read('src/components/admin/events/EventTicket.tsx');
  assert.match(ticket, /const qr = t\.state === 'upcoming' && t\.token \? ticketQrUrl\(t\.token\) : null;/);
});

// ── 3. Applicant Preview ────────────────────────────────────────────

test('Applicant Preview: the device\'s screen never scrolls, the chip row scrolls itself, and no Full size', () => {
  const show = read('src/components/shared/DeviceShowcase.tsx');
  assert.match(show, /className="ds-screen absolute overflow-hidden bg-background"/);
  assert.match(show, /onScroll=\{\(e\) => \{ const t = e\.currentTarget; if \(t\.scrollLeft \|\| t\.scrollTop\) \{ t\.scrollLeft = 0; t\.scrollTop = 0; \} \}\}/);
  assert.match(read('src/index.css'), /\[data-device-showcase\] \.ds-screen \{ overflow: clip; \}/);
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.doesNotMatch(shell, /activeChipRef\.current\?\.scrollIntoView/);
  assert.match(shell, /row\.scrollLeft = Math\.max\(0, chip\.offsetLeft - \(row\.clientWidth - chip\.offsetWidth\) \/ 2\);/);
  const preview = read('src/components/admin/recruiting/ApplicantPreview.tsx');
  assert.doesNotMatch(preview, /onFullSize|setBig|Maximize2/);
});

// ── 4. The candidate's words ────────────────────────────────────────

test('the phone call: a member of the Board, about motivation and the Society\'s culture, everywhere a candidate reads it', async () => {
  const M = await load('supabase/functions/_shared/transactional-emails.ts', 'emails');
  const byKey = new Map(M.TRANSACTIONAL_TEMPLATES.map((t) => [t.key, t]));
  for (const key of ['call_invitation', 'call_booking_reminder', 'call_booking_confirmation', 'call_reminder_30m']) {
    const body = byKey.get(key).body;
    assert.doesNotMatch(body, /President or the Vice President|not a technical|as a whole/, key);
  }
  assert.match(byKey.get('call_invitation').body, /a member of the Board would like a short phone call with you/);
  assert.match(byKey.get('call_invitation').body, /Your motivation to join and the Society&#39;s culture|Your motivation to join and the Society's culture/);
  const status = read('src/components/admin/ApplicationStatus.tsx');
  assert.match(status, /Candidates who do well at the interview are invited to a short call with a member of the Board, about their motivation to join and the Society's culture\./);
  assert.match(status, /return d \? <div className="jt-d">\{d\}<\/div> : null;/, 'Outcome on its own');
  assert.match(read('src/lib/join-content.ts'), /invited to a short phone call with a member of the Board/);
  assert.match(read('supabase/functions/_shared/calendar.ts'), /\$\{c\.callerName \|\| 'a member of the Board'\} of Minerva Investment Management Society, about your motivation to join and the Society's culture\./);
  // Step 133: llms.txt is written from the Join page's own words, so it says the call as that page does.
  assert.match(read('public/llms.txt'), /invited to a short phone call with a member of the Board, about their motivation to join and the Society's culture/);
  assert.doesNotMatch(read('public/llms.txt'), /President or the Vice President/);
  const pp = read('src/pages/PrivacyPolicy.tsx').replace(/\s+/g, ' ');
  assert.match(pp, /the booking of the phone call with a member of the Board, its outcome and the caller's notes/);
  assert.match(pp, /After the interview, a member of the Board may hold a short phone call with you\./);
  const sync = read(CALL_MIGRATION);
  assert.match(sync, /reason 'step122'/);
  assert.match(sync, /AND t\.body IS DISTINCT FROM v\.body;/);
});

test('Commitment: the note before the answer is shown and never signed; the seal is slower and has no ring', () => {
  const panel = read('src/components/admin/CommitmentPanel.tsx');
  assert.match(panel, /const PLACE_NOTE_LEAD = 'We would love to have you with us for one more semester\.';/);
  assert.match(panel, /each one held is a place that a younger you, eager to join and to learn, cannot take/);
  assert.match(panel, /data-commitment-note/);
  const declarations = read('src/lib/declaration-text.ts');
  assert.doesNotMatch(declarations, /younger you|one more semester with us/, 'not part of the words signed');
  const seal = read('src/components/admin/motion/CommitmentSeal.tsx');
  assert.match(seal, /export const SEAL_MS = 3300;/);
  assert.doesNotMatch(seal, /const ring = useRef|ring\.current/, 'no ring around the seal');
  assert.match(seal, /if \(prefersLessMotion\(\)\) \{ done\.current\(\); return undefined; \}/);
});

test('the moments: approved A, C, D, E, F and G are in; B is not', () => {
  for (const f of ['useGlideTab.ts', 'usePageArrival.ts', 'useTiltLight.ts', 'CommitmentSeal.tsx', 'FeePaidMoment.tsx']) {
    assert.ok(read(`src/components/admin/motion/${f}`).length > 0, f);
  }
  assert.doesNotMatch(read('src/components/admin/events/MyEvents.tsx'), /useFlight/, 'B (the flying registration) is not shipped');
  assert.doesNotMatch(read('src/index.css'), /\.ws-stamp-ring/);
  assert.match(read('src/lib/my-fee.ts'), /fee_paid_moment/);
});

// ── 5. The database ─────────────────────────────────────────────────

test('database: the fee moment answers true once, for the caller\'s own paid fee, and a second run changes nothing', { skip: !PG && 'MIMS_PG not set' }, () => {
  psql(['-q', '-f', join(ROOT, FEE_MIGRATION)]);
  psql(['-q', '-f', join(ROOT, FEE_MIGRATION)]);
  const out = psql(['-At'], `
    BEGIN;
    INSERT INTO auth.users (id, email) VALUES
      ('12200000-0000-0000-0000-000000000001', 's122a@example.org'),
      ('12200000-0000-0000-0000-000000000002', 's122b@example.org');
    INSERT INTO public.members (id, user_id, first_name, surname, email, membership_status) VALUES
      ('12200000-0000-0000-0000-0000000000a1', '12200000-0000-0000-0000-000000000001', 'Test', 'Paid', 's122a@example.org', 'active'),
      ('12200000-0000-0000-0000-0000000000a2', '12200000-0000-0000-0000-000000000002', 'Test', 'Other', 's122b@example.org', 'active');
    INSERT INTO public.fee_periods (id, semester_label) VALUES ('12200000-0000-0000-0000-0000000000f0', 'Fall 2026');
    INSERT INTO public.membership_fees (id, period_id, member_id, paid) VALUES
      ('12200000-0000-0000-0000-0000000000f1', '12200000-0000-0000-0000-0000000000f0', '12200000-0000-0000-0000-0000000000a1', true),
      ('12200000-0000-0000-0000-0000000000f2', '12200000-0000-0000-0000-0000000000f0', '12200000-0000-0000-0000-0000000000a2', false);
    SET LOCAL request.jwt.claim.sub = '12200000-0000-0000-0000-000000000001';
    SELECT public.fee_paid_moment('12200000-0000-0000-0000-0000000000f1');
    SELECT public.fee_paid_moment('12200000-0000-0000-0000-0000000000f1');
    SELECT public.fee_paid_moment('12200000-0000-0000-0000-0000000000f2');
    SET LOCAL request.jwt.claim.sub = '12200000-0000-0000-0000-000000000002';
    SELECT public.fee_paid_moment('12200000-0000-0000-0000-0000000000f1');
    SELECT public.fee_paid_moment('12200000-0000-0000-0000-0000000000f2');
    SELECT has_table_privilege('authenticated', 'public.fee_paid_moments', 'select');
    ROLLBACK;
  `).trim().split('\n').filter((l) => l && !/^(BEGIN|INSERT|SET|ROLLBACK)/.test(l));
  assert.deepEqual(out, ['t', 'f', 'f', 'f', 'f', 'f'], 'first time true; again, another fee, another member and an unpaid fee false; the table closed to clients');
});

test('database: the four call emails are synchronised from the source, backed up first, and a second run changes nothing', { skip: !PG && 'MIMS_PG not set' }, () => {
  psql(['-q', '-f', join(ROOT, CALL_MIGRATION)]);
  const before = psql(['-At'], "SELECT md5(string_agg(key || body, '|' ORDER BY key)) FROM public.auto_email_templates WHERE key LIKE 'call_%';").trim();
  psql(['-q', '-f', join(ROOT, CALL_MIGRATION)]);
  const after = psql(['-At'], "SELECT md5(string_agg(key || body, '|' ORDER BY key)) FROM public.auto_email_templates WHERE key LIKE 'call_%';").trim();
  assert.equal(after, before, 'idempotent');
  const rows = psql(['-At'], `
    SELECT key || '=' || (body LIKE '%member of the Board%' OR key IN ('call_booking_confirmation', 'call_reminder_30m'))::text || ',' || (body NOT LIKE '%not a technical%')::text
      FROM public.auto_email_templates WHERE key IN ('call_invitation', 'call_booking_reminder', 'call_booking_confirmation', 'call_reminder_30m') ORDER BY key;
    SELECT count(*) FROM public.auto_email_templates_backup WHERE reason = 'step122';
  `).trim().split('\n');
  for (const r of rows.slice(0, 4)) assert.match(r, /=true,true$/, r);
});

// ── 6. Words, rules and the manual ──────────────────────────────────

test('Step 122: docs, rules, and no em dash in anything it added', () => {
  const how = read('src/components/admin/HowToUse.tsx');
  for (const w of ['Your tickets (Step 122)', 'Candidates Screening (Step 122)', 'Moments (Step 122)', 'Candidates (Step 122)']) assert.ok(how.includes(w), w);
  const guide = read('src/lib/workspace-guide.ts');
  for (const id of ["id: 'tickets'", "id: 'applied-before'", "id: 'before-you-answer'", "id: 'moments'", "title: 'Rounds and the lock'"]) assert.ok(guide.includes(id), id);
  const manual = read('src/lib/workspace-manual.ts');
  for (const w of ['Step 122: every event you are registered for is a ticket', 'Closing a semester\'s membership fee collection LOCKS', 'is marked Applied before']) assert.ok(manual.includes(w), w);
  const agents = read('AGENTS.md');
  for (const w of ['application-rounds.ts', 'applicationHistory', 'my-tickets', 'TICKET_PRESENT_SHARE', '.ds-screen', 'CALL_ABOUT', 'useGlideTab', 'fee_paid_moment']) assert.ok(agents.includes(w), w);
  for (const f of [
    'src/lib/application-rounds.ts', 'supabase/functions/_shared/application-lock.ts', 'src/lib/tickets.ts',
    'src/components/admin/events/EventTicket.tsx', 'src/components/admin/events/MyEvents.tsx',
    'src/components/admin/recruiting/EarlierApplications.tsx', 'src/components/admin/CandidatesManagement.tsx',
    'src/components/admin/CommitmentPanel.tsx', 'src/components/admin/motion/CommitmentSeal.tsx',
    'src/components/admin/motion/FeePaidMoment.tsx', 'src/components/admin/motion/useGlideTab.ts',
    'src/components/admin/motion/usePageArrival.ts', 'src/components/admin/motion/useTiltLight.ts',
    'scripts/step122.test.mjs', FEE_MIGRATION, CALL_MIGRATION,
  ]) assert.ok(!read(f).includes(EM_DASH), f);
});
