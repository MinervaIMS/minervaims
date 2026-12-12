// =====================================================================
// STEP 123: the workspace opened while sign-in is restoring (the white
// page), the ticket collection as decks of torn tickets, the candidate's
// moments (J, K, L, M), and the Commitment page's point set apart.
//
//   node --test scripts/step123.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step123-test');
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
const EM_DASH = String.fromCharCode(0x2014);

// ── 1. The white page ───────────────────────────────────────────────

/** Every component that calls a hook below a return at its own top level. */
function hooksAfterReturn() {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(tsx|ts)$/.test(name)) files.push(full);
    }
  };
  walk(join(ROOT, 'src'));
  const start = /^(export (default )?)?(function [A-Z]\w*\s*\(|const [A-Z]\w* = (memo\()?(\(|function))/;
  const hook = /(^|[^.\w])use[A-Z]\w*(<.*?>)?\(/;
  const found = [];
  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      if (!start.test(lines[i])) continue;
      let firstReturn = -1;
      let j = i + 1;
      for (; j < lines.length && !/^\}/.test(lines[j]); j += 1) {
        const ln = lines[j];
        if (firstReturn < 0) {
          if (/^ {2}(if \(.*\) return\b|return\b)/.test(ln)) firstReturn = j;
          else if (/^ {2}if \(.*\) \{\s*$/.test(ln) && /^ {4}return\b/.test(lines[j + 1] ?? '')) firstReturn = j;
        } else if (/^ {2}\S/.test(ln) && !ln.trim().startsWith('//') && hook.test(ln)) {
          found.push(`${relative(ROOT, file)}:${j + 1} (after the return at line ${firstReturn + 1})`);
        }
      }
      i = j;
    }
  }
  return found;
}

test('no component calls a hook below one of its own returns', () => {
  assert.deepEqual(hooksAfterReturn(), [], 'a hook below a return changes the count between renders, and React stops the app');
});

test('the workspace shell calls every hook before the sign-in loader', () => {
  const ws = read('src/pages/MinervaWorkspace.tsx');
  const loader = ws.indexOf('  if (authLoading) {');
  assert.ok(loader > 0);
  for (const h of ['const glide = useGlideMarker(', 'usePageArrival(', 'const submenuList = useRef<HTMLDivElement>(null);']) {
    const at = ws.indexOf(h);
    assert.ok(at > 0 && at < loader, `${h} comes before the loader`);
  }
  // Each page drawn inside its own boundary, on a computer and on a phone.
  assert.equal((ws.match(/<WorkspacePageBoundary resetKey=/g) ?? []).length, 2);
  assert.equal((ws.match(/\{renderContent\(\)\}/g) ?? []).length, 2);
  const header = read('src/components/layout/Header.tsx');
  const early = header.indexOf('if (location.pathname.startsWith(WORKSPACE_BASE)');
  const effect = header.indexOf("root.setAttribute('data-card-route', '');");
  assert.ok(effect > 0 && effect < early, "the header's card-route effect runs before its early return");
});

test('an error never leaves a white page, and only real module failures reload', () => {
  const main = read('src/main.tsx');
  // Step 132: the boundary is handed the error, to tell a stale tab (the loader) from a failure (the screen).
  assert.match(main, /static getDerivedStateFromError\(error: unknown\): ModuleRecoveryBoundaryState/);
  assert.match(main, /data-app-error/);
  assert.match(main, /window\.location\.reload\(\)/);
  // Step 132: what counts as a module failure lives in one file, lib/module-recovery.ts.
  const recovery = read('src/lib/module-recovery.ts');
  assert.doesNotMatch(main + recovery, /msg\.includes\("useState"\)/, 'a stack that merely names useState is not a module failure');
  assert.match(recovery, /\/reading \['"\]useState\['"\]\/\.test\(msg\)/);
  const page = read('src/components/admin/WorkspacePageBoundary.tsx');
  assert.match(page, /static getDerivedStateFromError\(error: unknown\)/);
  assert.match(page, /static getDerivedStateFromProps\(props: Props, state: State\)/, 'a new page starts clean');
  assert.match(page, /This page could not be shown/);
  const forms = read('src/components/admin/dashboard/useMyForms.ts');
  assert.match(forms, /const list = Array\.isArray\(answer\) \? answer : \[\];/);
});

// ── 2. The collection ──────────────────────────────────────────────

test('the deck: a fan that stays inside its column, a lifted card included', async () => {
  const T = await load('src/lib/tickets.ts', 'tickets');
  assert.equal(T.TICKET_LEVELS, undefined, 'no milestones');
  assert.deepEqual(T.deckFan(1, 360, 150, 225), [0]);
  const RAD = Math.PI / 180;
  for (const width of [300, 328, 358, 381, 520]) {
    const cardW = Math.round(Math.min(176, Math.max(132, width * 0.42)));
    const cardH = Math.round(cardW * 1.5);
    for (let n = 2; n <= T.DECK_SHOWN; n += 1) {
      const a = T.deckFan(n, width, cardW, cardH);
      assert.equal(a.length, n);
      for (let i = 0; i < n; i += 1) assert.ok(Math.abs(a[i] + a[n - 1 - i]) < 1e-6, 'symmetric');
      for (let i = 1; i < n; i += 1) assert.ok(a[i] - a[i - 1] <= T.DECK_MAX_STEP + 1e-6, 'never wider than a step');
      const widest = Math.max(...a.map(Math.abs));
      assert.ok(widest <= T.DECK_MAX_ANGLE + 1e-6);
      // The lifted outer card's top corner, measured from the centre line.
      const A = (T.DECK_LIFT_SCALE * cardW) / 2;
      const B = T.DECK_LIFT_SCALE * T.DECK_PIVOT * cardH + T.DECK_LIFT;
      const reach = A * Math.cos(widest * RAD) + B * Math.sin(widest * RAD);
      assert.ok(reach <= width / 2 - T.DECK_MARGIN + 0.5, `n ${n}, width ${width}: inside the column`);
      const L = T.deckLayout(n, width, cardW, cardH);
      assert.ok(L.top >= Math.ceil((T.DECK_LIFT_SCALE - 1) * T.DECK_PIVOT * cardH + T.DECK_LIFT), 'room above a lifted card');
      const drop = (cardW / 2) * Math.sin(widest * RAD) + (T.DECK_PIVOT - 1) * cardH * (1 - Math.cos(widest * RAD));
      assert.ok(L.height >= L.top + cardH + drop, 'room below the fan');
    }
  }
  assert.ok(T.deckFan(5, 140, 140, 210).every((x) => x === 0), 'no room, no fan');
});

test('the deck: pointed at card by card, tapped, read from the keyboard; torn tickets; no notches', () => {
  const ticket = read('src/components/admin/events/EventTicket.tsx');
  // Step 125: the deck rests a little fanned (rest), from the same layout.
  assert.match(ticket, /const \{ angles, rest, top, height \} = deckLayout\(n, width, cardW, cardH\);/);
  assert.match(ticket, /const theta = \(Math\.atan2\(x, y\) \* 180\) \/ Math\.PI;/, 'the card is chosen by its angle, not by what lies on top');
  assert.match(ticket, /if \(e\.key === 'Escape'\) gather\(\);/);
  assert.match(ticket, /matches\?\.\(':focus-visible'\)/);
  assert.match(ticket, /className="ticket-torn /);
  assert.doesNotMatch(ticket, /rounded-full bg-background/, 'no white discs for notches');
  assert.match(ticket, /function Perforation\(\) \{/);
  const css = read('src/index.css');
  assert.match(css, /\.ticket-torn \{\s*-webkit-mask: radial-gradient\(/);
  assert.match(css, /\.ticket-deck__lift \{\s*transition: transform/);
  assert.match(css, /\.ticket-deck__card, \.ticket-deck__lift \{ transition: none; \}/);
  const page = read('src/components/admin/events/MyEvents.tsx');
  // Step 124: no count either; the decks are the collection.
  assert.doesNotMatch(page, /data-ticket-count/);
  assert.match(page, /<TicketDeck\s/);
  assert.doesNotMatch(page, /milestone/i);
});

// ── 3. The candidate's moments and the new ticket ──────────────────

test('J, K, L and M: once a session in memory, transform and opacity only, still under reduced motion', () => {
  const status = read('src/components/admin/ApplicationStatus.tsx');
  assert.match(status, /const ARRIVED = new Set<string>\(\);/);
  assert.match(status, /data-next-step/);
  const call = read('src/components/admin/CallCandidate.tsx');
  assert.match(call, /const RANG = new Set<string>\(\);/);
  assert.match(call, /call-ring/);
  assert.match(call, /booked-in/);
  assert.match(read('src/components/admin/InterviewCalendarCandidate.tsx'), /booked-in/);
  assert.match(read('src/components/admin/events/MyEvents.tsx'), /data-printing=/);
  for (const f of ['src/components/admin/ApplicationStatus.tsx', 'src/components/admin/CallCandidate.tsx', 'src/components/admin/InterviewCalendarCandidate.tsx', 'src/components/admin/events/MyEvents.tsx']) {
    assert.doesNotMatch(read(f), /localStorage|sessionStorage/, `${f}: nothing stored in the browser`);
  }
  const css = read('src/index.css');
  const from = css.indexOf("THE CANDIDATE'S MOMENTS AND THE NEW TICKET (Step 123");
  const to = css.indexOf('TICKETS (Step 123)', from);
  assert.ok(from > 0 && to > from);
  const block = css.slice(from, to);
  for (const k of ['jarrive-pop', 'jnext-in', 'call-ring-rock', 'booked-settle', 'booked-tick', 'ticket-print']) assert.match(block, new RegExp(`@keyframes ${k}`));
  for (const m of block.matchAll(/@keyframes [\w-]+ \{[^@]*?\}\s*\}/g)) assert.doesNotMatch(m[0], /clip-path/, 'transform and opacity only');
  assert.match(block, /@media \(prefers-reduced-motion: reduce\)/);
});

// ── 4. Commitment ──────────────────────────────────────────────────

test('Commitment: the point set apart, the line beside I confirm, never in the words signed', () => {
  const panel = read('src/components/admin/CommitmentPanel.tsx');
  assert.match(panel, /const PLACE_NOTE_POINT = 'Confirming now and stepping back later takes someone else\\'s place\.';/);
  assert.match(panel, /data-commitment-point/);
  // Step 124: the line beside I confirm is gone, as the President asked.
  assert.doesNotMatch(panel, /data-commitment-hold|PLACE_HOLD/);
  assert.match(panel, /each one held is a place that a younger you, eager to join and to learn, cannot take/);
  const words = read('src/lib/declaration-text.ts');
  assert.doesNotMatch(words, /stepping back later|holding a place for the whole semester/, 'not part of the words signed');
});

// ── 5. Words, rules and the manual ─────────────────────────────────

test('Step 123: docs, rules, and no em dash in anything it added', () => {
  const how = read('src/components/admin/HowToUse.tsx');
  for (const w of ['Your collection (Step 123)', 'A new ticket (Step 123)', 'Candidates (Step 123)', 'Commitment (Step 123)', 'Opening the workspace (Step 123)']) assert.ok(how.includes(w), w);
  const guide = read('src/lib/workspace-guide.ts');
  assert.doesNotMatch(guide, /Hall of Fame/);
  assert.match(guide, /in a deck for its semester \(Step 123\)/);
  assert.match(guide, /stepping back later takes someone else\\'s place/);
  const manual = read('src/lib/workspace-manual.ts');
  assert.doesNotMatch(manual, /Hall of Fame/);
  assert.match(manual, /Step 123 sets its point apart in its own panel/);
  const agents = read('AGENTS.md');
  for (const w of ['deckLayout', 'PLACE_NOTE_POINT', 'WorkspacePageBoundary', 'hooksAfterReturn']) assert.ok(agents.includes(w), w);
  for (const f of [
    'src/lib/tickets.ts', 'src/components/admin/events/EventTicket.tsx', 'src/components/admin/events/MyEvents.tsx',
    'src/components/admin/ApplicationStatus.tsx', 'src/components/admin/CallCandidate.tsx', 'src/components/admin/InterviewCalendarCandidate.tsx',
    'src/components/admin/CommitmentPanel.tsx', 'src/pages/MinervaWorkspace.tsx', 'src/components/layout/Header.tsx', 'src/main.tsx',
    'src/components/admin/WorkspacePageBoundary.tsx', 'src/components/admin/dashboard/useMyForms.ts', 'scripts/step123.test.mjs',
  ]) assert.ok(!read(f).includes(EM_DASH), f);
});
