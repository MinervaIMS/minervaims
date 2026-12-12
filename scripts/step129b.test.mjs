// Step 129b: budgets as tests, so a later step fails here before it can
// slow a page down, and the smaller reliability fixes. Each test fails if
// its fix is undone or its budget is passed.
//
//   1. The first load: the scripts every page starts with stay within
//      270 kB compressed (the entry within 125 kB), and none of them
//      carries a heavy library (three.js, gsap, the charts, KaTeX, the QR
//      reader). Measured on a build: set DIST.
//   2. Each key page's own script, beyond the first load, stays within its
//      budget (the Step 129b size with about 10 to 15% of headroom).
//   3. No picture the build ships is over 100 kB.
//   4. Every CSS animation changes only transform and opacity, apart from
//      the few named ones kept as they were; the door scanner's line moves
//      with transform, never with `top`.
//   5. A tab left open on an old build recovers by itself: a script that
//      no longer exists reloads the page at most twice, with a fresh
//      address, and the boundary draws a way out of anything else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const DIST = process.env.DIST ? join(ROOT, process.env.DIST) : null;
const NEED_DIST = !DIST && 'set DIST to check a build';
const KB = 1024;

// The scripts index.html starts every page with: the entry and the vendor
// chunks the boot script lists (the homepage's first screen starts the app
// itself, once its logo is painted). The card pages' own files, which the
// head fetches only at a card page's address (Step 131, vite.card-code.ts),
// are not part of it.
function firstLoad() {
  const html = readFileSync(join(DIST, 'index.html'), 'utf8').replace(/<script id="mims-card-code">[\s\S]*?<\/script>/, '');
  return [...new Set([...html.matchAll(/\/assets\/([A-Za-z0-9._-]+\.js)/g)].map((m) => m[1]))];
}
const gz = (file) => gzipSync(readFileSync(join(DIST, 'assets', file)), { level: 9 }).length;
const staticDeps = (file) => [...readFileSync(join(DIST, 'assets', file), 'utf8').matchAll(/(?:from|import)\s*"\.\/([A-Za-z0-9._-]+\.js)"/g)].map((m) => m[1]);

// ---------------------------------------------------------------- 1
test('the first load stays within its budget and carries no heavy library', { skip: NEED_DIST }, () => {
  const files = firstLoad();
  const entry = files.find((f) => /^index-[A-Za-z0-9_-]+\.js$/.test(f));
  assert.ok(entry, 'the entry script');
  assert.ok(gz(entry) <= 125 * KB, `the entry is ${(gz(entry) / KB).toFixed(1)} kB compressed, budget 125 kB`);
  const total = files.reduce((n, f) => n + gz(f), 0);
  assert.ok(total <= 270 * KB, `the first load is ${(total / KB).toFixed(1)} kB compressed, budget 270 kB`);
  // Signatures of the libraries themselves, not of a file name in the
  // lazy-chunk map the entry carries.
  const heavy = {
    'three.js': /WebGLRenderer|REVISION\s*=\s*"1\d\d"/,
    gsap: /GreenSock/,
    recharts: /recharts-wrapper/,
    KaTeX: /katex-mathml|KaTeX parse error/,
    'the QR reader': /jsQR/,
  };
  for (const f of files) {
    const code = readFileSync(join(DIST, 'assets', f), 'utf8');
    for (const [name, sig] of Object.entries(heavy)) assert.doesNotMatch(code, sig, `${name} is not in ${f}`);
  }
});

// ---------------------------------------------------------------- 2
// kB compressed (gzip level 9): the page's chunk and everything it imports
// statically beyond the first load. The Workspace carries the Dashboard,
// its charts and the globe, which its members land on.
const ROUTE_BUDGET = {
  Auth: 30, Apply: 45, Join: 25, DivisionFit: 15, Events: 20, EventRegister: 40, Archive: 15,
  ReportPage: 15, Alumni: 50, TrackRecord: 125, FundDetail: 135, PrivacyPolicy: 40, About: 25,
  Contacts: 10, MinervaWorkspace: 290,
};
test('each key page keeps its own script within its budget', { skip: NEED_DIST }, () => {
  const assets = readdirSync(join(DIST, 'assets')).filter((f) => f.endsWith('.js'));
  const first = new Set(firstLoad());
  for (const [page, budget] of Object.entries(ROUTE_BUDGET)) {
    const chunk = assets.find((f) => new RegExp(`^${page}-[A-Za-z0-9_-]+\\.js$`).test(f));
    assert.ok(chunk, `${page} has its own chunk`);
    const seen = new Set(); const stack = [chunk];
    while (stack.length) {
      const f = stack.pop();
      if (seen.has(f) || first.has(f)) continue;
      seen.add(f); stack.push(...staticDeps(f));
    }
    const size = [...seen].reduce((n, f) => n + gz(f), 0);
    assert.ok(size <= budget * KB, `${page} loads ${(size / KB).toFixed(1)} kB of its own, budget ${budget} kB`);
  }
});

// ---------------------------------------------------------------- 3
test('no picture the build ships is over 100 kB', { skip: NEED_DIST }, () => {
  const dir = join(DIST, 'assets');
  for (const f of readdirSync(dir).filter((x) => /\.(png|jpe?g|webp|avif|gif|svg)$/i.test(x))) {
    const size = statSync(join(dir, f)).size;
    assert.ok(size <= 100 * KB, `${f} is ${(size / KB).toFixed(0)} kB, budget 100 kB`);
  }
});

// ---------------------------------------------------------------- 4
// The animations that change something other than transform and opacity,
// each kept as it was approved; a new one must move with transform and
// opacity only, or be added here on purpose.
const PAINT_KEYFRAMES = new Set([
  'help-dot-ignite', 'help-dot-ignite-dock', 'ws-tour-pulse', 'ap-node-in', 'tm-ready', 'fit-lion-ignite', 'fit-lion-ignite-touch', // box-shadow pulses
  'tm-land', // the Time Machine's landing (filter)
  'df-draw', // the Division Fit's line (stroke-dashoffset)
]);
test('every CSS animation moves with transform and opacity, apart from the named ones', () => {
  const css = read('src/index.css');
  const re = /@keyframes\s+([\w-]+)\s*\{/g;
  let m; let count = 0;
  while ((m = re.exec(css))) {
    let i = re.lastIndex; let depth = 1;
    while (depth > 0 && i < css.length) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; }
    const props = new Set([...css.slice(re.lastIndex, i - 1).matchAll(/([a-z-]+)\s*:/g)].map((x) => x[1]));
    const other = [...props].filter((p) => p !== 'transform' && p !== 'opacity');
    if (other.length) assert.ok(PAINT_KEYFRAMES.has(m[1]), `@keyframes ${m[1]} changes ${other.join(', ')}`);
    count++;
  }
  assert.ok(count >= 70, 'the keyframes were read');
  // The door scanner's line: transform, and still under reduced motion.
  assert.match(css, /@keyframes mims-scan \{\s*0%, 100% \{ transform: translateY\(0\); \}\s*50% \{ transform: translateY\(100%\); \}/);
  assert.match(css, /\.mims-scanline \{ animation: none; transform: translateY\(50%\); \}/);
  assert.match(read('src/components/admin/attendance/CheckinScanner.tsx'), /className="mims-scanline absolute inset-x-3" data-motion aria-hidden="true"/);
});

// ---------------------------------------------------------------- 5
test('a tab left open on an old build reloads at most twice, then shows a way out', () => {
  // Step 132: the recovery lives in one file (lib/module-recovery.ts); main.tsx listens and draws.
  const main = read('src/main.tsx');
  const recovery = read('src/lib/module-recovery.ts');
  assert.match(recovery, /const MAX_RELOADS = 2;/);
  assert.match(recovery, /export const RELOAD_PARAM = "module-reload";/);
  assert.match(recovery, /if \(tried >= MAX_RELOADS\) return false;/);
  for (const msg of ['Importing a module script failed', 'Failed to fetch dynamically imported module', 'error loading dynamically imported module']) {
    assert.ok(recovery.includes(msg), `recovers from "${msg}"`);
  }
  assert.match(main, /window\.addEventListener\("unhandledrejection"/);
  // The address is cleaned once the new build has drawn, and the counter
  // starts again, so a later publication recovers too.
  assert.match(recovery, /sessionStorage\.removeItem\(RELOAD_KEY\);[\s\S]*?url\.searchParams\.delete\(RELOAD_PARAM\);/);
  assert.match(main, /componentDidMount\(\) \{[\s\S]*?recoveryDone\(\);/);
});

test('Step 129b adds no em dash and keeps its AGENTS rule', () => {
  for (const f of ['scripts/step129b.test.mjs', 'src/components/admin/attendance/CheckinScanner.tsx']) {
    assert.ok(!read(f).includes(String.fromCharCode(0x2014)), `${f} has no em dash`);
  }
  const agents = read('AGENTS.md');
  assert.match(agents, /scripts\/step129b\.test\.mjs/);
});
