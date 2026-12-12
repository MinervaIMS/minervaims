// Step 131: the President's decisions on the reviews of Steps 129 and 130.
// Each test fails if its decision is undone.
//
//   D19  a message keeps a close button that is visible and reachable, and
//        one with a button waits to be closed (the one kit change approved);
//   D10  darker grey text, a deeper red, sign-in field borders that can be
//        seen, measured as contrast ratios;
//   D16  small links and buttons with a 24-pixel tap area, the /join dots
//        one DotPager;
//   D3   a card page's own code fetched once the app's scripts arrive;
//   D13  the Workspace at 85%, with no label under 12 pixels;
//   D17  the application form's draft kept in the tab, never the password
//        or the files, and named in the Cookie Policy;
//   D5/D8 Settings, System health and the error reports, with no name,
//        email address or account, kept thirty days;
//   D12/D6 the accessibility checks and the GitHub checks, outside Lovable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { buildSync } = require(join(ROOT, 'node_modules', 'esbuild'));
const CACHE = join(ROOT, 'node_modules', '.cache', 'step131-test');
mkdirSync(CACHE, { recursive: true });
const load = async (p, name) => {
  const out = join(CACHE, `${name}.mjs`);
  buildSync({
    entryPoints: [join(ROOT, p)], bundle: true, outfile: out, format: 'esm', platform: 'node', packages: 'external',
    alias: { '@': join(ROOT, 'src') }, define: { 'import.meta.env': '{"DEV":false,"PROD":true,"VITE_SUPABASE_URL":"https://example.supabase.co"}' },
    logLevel: 'silent',
  });
  return import(`${pathToFileURL(out).href}?${Date.now()}`);
};
const DIST = process.env.DIST ? join(ROOT, process.env.DIST) : null;
const NEED_DIST = !DIST && 'set DIST to check a build';
const PG = process.env.MIMS_PG;
const psql = (input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', '-At'], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);

function walk(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    const p = `${dir}/${name}`;
    if (statSync(join(ROOT, p)).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

// WCAG's contrast ratio between two colours written #RRGGBB.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
function hslHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
const token = (css, name) => {
  const m = css.match(new RegExp(`--${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%;`));
  assert.ok(m, `--${name} is defined`);
  return hslHex(Number(m[1]), Number(m[2]), Number(m[3]));
};

// ── D19: the messages ───────────────────────────────────────────────
test('D19: a message keeps a close button that is visible and named, and one with a button waits to be closed', () => {
  const toast = read('src/components/ui/toast.tsx');
  const close = toast.slice(toast.indexOf('const ToastClose'), toast.indexOf('ToastClose.displayName'));
  assert.match(close, /text-foreground\/50 opacity-60 transition-opacity group-hover:opacity-100/, 'visible at rest, not opacity-0');
  assert.match(close, /focus:opacity-100/);
  assert.match(close, /aria-label="Close"/);
  assert.match(close, /<X className="h-4 w-4" aria-hidden="true" \/>/);
  assert.match(read('src/components/ui/toaster.tsx'), /duration=\{props\.duration \?\? \(action \? Infinity : undefined\)\}/);
  assert.match(read('src/components/ui/sonner.tsx'), /\n\s+closeButton\n/);
});

// ── D10: contrast ───────────────────────────────────────────────────
test('D10: grey text, errors and the sign-in field borders meet their contrast', () => {
  const css = read('src/index.css');
  const muted = token(css, 'muted-foreground');
  const red = token(css, 'destructive');
  assert.equal(muted, '#666666');
  for (const ground of ['#ffffff', '#f8f8f8', '#f6f5f8', '#f0f0f0']) {
    assert.ok(ratio(muted, ground) >= 4.5, `grey text on ${ground}: ${ratio(muted, ground).toFixed(2)}`);
  }
  assert.ok(ratio(red, '#ffffff') >= 4.5, `red on white: ${ratio(red, '#ffffff').toFixed(2)}`);
  const auth = read('src/components/shared/AuthUI.tsx');
  const edge = auth.match(/const FIELD_EDGE = '(#[0-9A-Fa-f]{6})';/)[1];
  assert.ok(ratio(edge, '#ffffff') >= 3, `field border on white: ${ratio(edge, '#ffffff').toFixed(2)}`);
  assert.match(auth, /const MUTED = '#666666';/);
  for (const f of ['src/components/shared/AuthLayout.tsx', 'src/components/cookies/mims-cookie-consent.css', 'src/styles/legal-system.css',
    'src/pages/VerifyCertificate.tsx', 'src/pages/Unsubscribe.tsx', 'src/components/shared/AuthUI.tsx']) {
    assert.doesNotMatch(read(f), /#737373/i, `${f} keeps no #737373`);
  }
});

// ── D16: tap areas ──────────────────────────────────────────────────
test('D16: small links and buttons get a 24-pixel tap area without changing their look; the /join dots are one DotPager', () => {
  const css = read('src/index.css');
  assert.match(css, /\.tap-24 \{ position: relative; \}/);
  assert.match(css, /\.tap-24::after \{\s*content: '';\s*position: absolute;\s*inset: min\(0px, calc\(\(100% - 24px\) \/ 2\)\);/);
  const uses = {
    'src/pages/Alumni.tsx': /className="tap-24 inline-flex text-accent"/,
    'src/components/shared/HistoryTimeline.tsx': /className="tl-toggle tap-24"/,
    'src/components/numbers/NumbersSection.tsx': /<summary className="tap-24 inline">/,
    'src/pages/Auth.tsx': /className="font-body tap-24"/,
    'src/pages/Apply.tsx': /className="tap-24 text-accent underline font-body">Back to Join/,
    'src/components/admin/help/HelpSystem.tsx': /tap-24 inline-flex/,
    'src/components/shared/OrgChart.tsx': /className="oc-crumb tap-24"/,
  };
  for (const [f, re] of Object.entries(uses)) assert.match(read(f), re, f);
  const rail = read('src/components/join/DivisionVideoRail.tsx');
  assert.match(rail, /import \{ DotPager \} from '@\/components\/shared\/DotPager';/);
  assert.match(rail, /<DotPager\s+count=\{JOIN_DIVISIONS\.length\}/);
});

// ── D3: a card page's own code ──────────────────────────────────────
function cardBox(path, script, { observer = true } = {}) {
  const appended = [];
  const heads = ['https://site.test/assets/index-A.js', 'https://site.test/assets/vendor-react-B.js'].map((href) => ({ href }));
  const box = { cb: null, timers: [], disconnected: false };
  class PO { constructor(cb) { box.cb = cb; } observe() {} disconnect() { box.disconnected = true; } }
  const ctx = {
    location: { pathname: path },
    document: { head: { querySelectorAll: () => heads, appendChild: (n) => appended.push(n) }, createElement: () => ({}) },
    performance: { getEntriesByType: () => [] },
    setTimeout: (f, ms) => box.timers.push({ f, ms }),
    RegExp,
  };
  ctx.window = observer ? { PerformanceObserver: PO } : {};
  if (observer) ctx.PerformanceObserver = PO;
  vm.createContext(ctx);
  vm.runInContext(script, ctx);
  return { appended, box, arrive: (names) => box.cb && box.cb({ getEntries: () => names.map((name) => ({ name })) }) };
}

test('D3: the card pages are card routes whose page App.tsx loads lazily', async () => {
  const { CARD_PAGE_CODE } = await load('vite.card-code.ts', 'card-code');
  const { isCardRoute } = await load('src/lib/card-routes.ts', 'card-routes');
  const app = read('src/App.tsx');
  assert.equal(CARD_PAGE_CODE.length, 7);
  for (const r of CARD_PAGE_CODE) {
    const sample = r.exact ?? r.pattern.replace('^', '').replace('$', '').replace('[^/]+', 'abc123');
    assert.ok(isCardRoute(sample), `${sample} is a card page`);
    assert.ok(existsSync(join(ROOT, r.module)), r.module);
    const name = r.module.split('/').pop().replace('.tsx', '');
    assert.match(app, new RegExp(`lazy\\(\\(\\) => import\\("\\./pages/${name}"\\)\\)`), `${name} is a lazy page`);
  }
  assert.ok(CARD_PAGE_CODE.some((r) => r.exact === '/auth'), 'the sign-in page first of all');
});

test('D3: the head script waits for the app\'s scripts, links the page\'s files once, and touches no other address', async () => {
  const { cardCodeScript, pageFiles, entryFiles, CARD_CODE_FALLBACK_MS } = await load('vite.card-code.ts', 'card-code');
  const chunks = new Map([
    ['assets/index-A.js', { fileName: 'assets/index-A.js', isEntry: true, imports: ['assets/vendor-react-B.js'] }],
    ['assets/vendor-react-B.js', { fileName: 'assets/vendor-react-B.js', imports: [] }],
    ['assets/Auth-C.js', { fileName: 'assets/Auth-C.js', imports: ['assets/index-A.js', 'assets/vendor-react-B.js', 'assets/AuthLayout-D.js'], css: ['assets/Auth-C.css'] }],
    ['assets/AuthLayout-D.js', { fileName: 'assets/AuthLayout-D.js', imports: ['assets/vendor-react-B.js'] }],
  ]);
  assert.deepEqual([...entryFiles(chunks)].sort(), ['assets/index-A.js', 'assets/vendor-react-B.js']);
  assert.deepEqual(pageFiles(chunks, 'assets/Auth-C.js'), ['assets/Auth-C.js', 'assets/Auth-C.css', 'assets/AuthLayout-D.js'], 'its own files, never the first load');
  const script = cardCodeScript([{ exact: '/auth', files: pageFiles(chunks, 'assets/Auth-C.js') }, { pattern: '^/forms/[^/]+$', files: ['assets/Form-E.js'] }], '/');
  assert.doesNotMatch(script, new RegExp(EM_DASH));

  // Nothing until the app's two scripts have arrived; then each file once.
  const auth = cardBox('/auth/', script);
  assert.equal(auth.appended.length, 0, 'not at once');
  auth.arrive(['https://site.test/assets/index-A.js']);
  assert.equal(auth.appended.length, 0, 'not before both have arrived');
  auth.arrive(['https://site.test/assets/vendor-react-B.js']);
  assert.deepEqual(auth.appended.map((l) => [l.rel, l.as ?? null, l.href, l.crossOrigin]), [
    ['modulepreload', null, '/assets/Auth-C.js', ''],
    ['preload', 'style', '/assets/Auth-C.css', ''],
    ['modulepreload', null, '/assets/AuthLayout-D.js', ''],
  ]);
  assert.ok(auth.box.disconnected);
  for (const t of auth.box.timers) t.f();
  assert.equal(auth.appended.length, 3, 'the fallback never links them twice');
  assert.deepEqual(auth.box.timers.map((t) => t.ms), [CARD_CODE_FALLBACK_MS]);
  assert.equal(CARD_CODE_FALLBACK_MS, 3000);

  // A dynamic address, and a browser that cannot say: after the fallback.
  const form = cardBox('/forms/abc', script, { observer: false });
  assert.deepEqual(form.appended.map((l) => l.href), ['/assets/Form-E.js'], 'no observer: at once, as the app would');
  // Any other address: nothing at all.
  for (const p of ['/', '/about', '/join', '/forms', '/workspace/dashboard', '/authx']) {
    const other = cardBox(p, script);
    other.arrive(['https://site.test/assets/index-A.js', 'https://site.test/assets/vendor-react-B.js']);
    for (const t of other.box.timers) t.f();
    assert.equal(other.appended.length, 0, p);
  }
});

test('D3: the build writes the script into every page, with files that exist and none of the first load', { skip: NEED_DIST }, () => {
  const index = readFileSync(join(DIST, 'index.html'), 'utf8');
  const apply = readFileSync(join(DIST, 'apply', 'index.html'), 'utf8');
  for (const html of [index, apply]) assert.equal((html.match(/<script id="mims-card-code">/g) || []).length, 1);
  const script = index.match(/<script id="mims-card-code">([\s\S]*?)<\/script>/)[1];
  const files = JSON.parse(script.match(/F=(\[[^\]]*\])/)[1]);
  const table = JSON.parse(script.match(/R=(\[.*?\]),i,j/)[1]);
  const first = JSON.parse(index.match(/var m=(\[[^\]]*\])/)[1]).map((u) => u.replace(/^\//, ''));
  for (const f of files) {
    assert.ok(existsSync(join(DIST, f)), `${f} is in the build`);
    assert.ok(!first.includes(f), `${f} is not part of the first load`);
  }
  const auth = table.find((r) => r.e === '/auth');
  assert.match(files[auth.f[0]], /^assets\/Auth-[\w-]+\.js$/, 'the sign-in page\'s own chunk comes first');
  assert.ok(table.length === 7, 'the seven card pages');
});

// ── D13: the Workspace at 85%, no label under 12 pixels ─────────────
test('D13: the Workspace is drawn at 85% and no label in it is smaller than 12 pixels', () => {
  assert.match(read('src/lib/workspace-scale.ts'), /export const WORKSPACE_SCALE = 0\.85;/);
  assert.match(read('src/index.css'), /html\[data-ws-scale\], \.ws-scale \{ --ws-scale: 0\.85; \}/);
  const files = [...walk('src/components/admin'), 'src/pages/MinervaWorkspace.tsx', 'src/components/forms/FieldInput.tsx'];
  // Drawings and glyphs, not labels: a sort arrow, a star, a book's cover,
  // the shelf's spines and the help dot pictured in a sentence.
  const EXEMPT = [
    ['src/components/admin/kit/SortHeader.tsx', 'aria-hidden="true" className="text-[10px]">{mark}'],
    ['src/components/admin/MembersManagement.tsx', 'aria-hidden="true" className="text-[10px]">{order'],
    ['src/components/admin/RolePermissionsTable.tsx', 'align-super text-[9px]">'],
    ['src/components/admin/career/BookView.tsx', "'text-[8px]' : 'text-[11px]'"],
    ['src/components/admin/dashboard/DashboardDecorations.tsx', 'font-serif text-[9px] leading-none text-accent/85'],
    ['src/components/admin/HowToUse.tsx', 'w-4 h-4 rounded-full border border-separator text-[10px]'],
  ];
  const small = /(?<![\w-])(?:[a-z0-9]+:)*text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]|text-\[0\.(?:[0-6]\d*|7[0-4]\d*)rem\]/;
  const found = [];
  for (const f of files) {
    read(f).split('\n').forEach((line, i) => {
      if (!small.test(line)) return;
      if (EXEMPT.some(([ef, frag]) => ef === f && line.includes(frag))) return;
      found.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(found, [], 'a label under 12 px');
  for (const [f, re] of [
    ['src/components/admin/dashboard/FundPerformanceBlock.tsx', /const tickText = \{ fontSize: 12,/],
    ['src/components/admin/dashboard/AlumniGrowthBlock.tsx', /const tickText = \{ fontSize: 12,/],
  ]) assert.match(read(f), re, f);
  assert.doesNotMatch(read('src/components/admin/people/network/NetworkTrend.tsx'), /fontSize: (?:[0-9]|1[01])\b/);
});

// ── D17: the application form's draft ───────────────────────────────
test('D17: the draft keeps only the typed fields, in this tab, and comes back only when it is clean and recent', async () => {
  const D = await load('src/lib/apply-draft.ts', 'apply-draft');
  assert.equal(D.APPLY_DRAFT_KEY, 'mims-apply-draft:v1');
  for (const f of ['password', 'confirm', 'cv', 'answer', 'consent']) assert.ok(!D.APPLY_DRAFT_FIELDS.includes(f), `${f} is never kept`);
  const store = new Map();
  globalThis.window = { sessionStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
  try {
    D.writeApplyDraft({ first_name: 'Ada', email: 'ada@example.org', password: 'secret-pass-123', cv: {}, consent: true, bogus: 'x' }, 1000);
    const kept = JSON.parse(store.get(D.APPLY_DRAFT_KEY));
    assert.deepEqual(kept.fields, { first_name: 'Ada', email: 'ada@example.org' }, 'nothing else reaches the storage');
    assert.deepEqual(D.readApplyDraft(2000), { first_name: 'Ada', email: 'ada@example.org' });
    assert.equal(D.readApplyDraft(1000 + D.APPLY_DRAFT_MAX_AGE_MS + 1), null, 'an old draft is dropped');
    assert.equal(store.has(D.APPLY_DRAFT_KEY), false);
    D.writeApplyDraft({ first_name: '   ' }, 1000);
    assert.equal(store.has(D.APPLY_DRAFT_KEY), false, 'an empty form keeps nothing');
    store.set(D.APPLY_DRAFT_KEY, '{not json');
    assert.equal(D.readApplyDraft(), null);
    D.writeApplyDraft({ surname: 'Lovelace' });
    D.clearApplyDraft();
    assert.equal(store.has(D.APPLY_DRAFT_KEY), false);
  } finally {
    delete globalThis.window;
  }
  assert.equal(D.readApplyDraft(), null, 'no storage: no draft, no error');
});

test('D17: the form restores, keeps and erases the draft, and the Cookie Policy names it', () => {
  const apply = read('src/pages/Apply.tsx');
  assert.match(apply, /const \[restored\] = useState<Partial<ApplicationFields>>\(\(\) => \(previewMode \? \{\} : fromDraft\(readApplyDraft\(\)\)\)\);/);
  assert.match(apply, /window\.setTimeout\(\(\) => \{ if \(!sentRef\.current\) writeApplyDraft\(f\); \}, 400\)/, 'only the fields of f are written');
  assert.doesNotMatch(apply, /writeApplyDraft\([^)]*password/);
  const sent = apply.indexOf('sentRef.current = true;\n      clearApplyDraft();');
  assert.ok(sent > 0 && sent < apply.indexOf("navigate('/apply?submitted=1'"), 'erased once sent, before leaving the page');
  assert.match(apply, /if \(mine\) clearApplyDraft\(\);/);
  assert.match(apply, /Your password and files are never kept, so please add them again\./);
  const policy = read('src/pages/CookiePolicy.tsx');
  assert.match(policy, /<strong>Application form draft<\/strong> \(session storage\)\. Keeps what you have typed in the application\s+form so it is not lost if the page reloads\. Duration: until you send the application or close the tab\./);
  assert.match(policy, /lastUpdated="December 12th, 2026"/);
});

// ── D8: the error reports ───────────────────────────────────────────
test('D8: one cleaning, identical in the browser and the function, leaves nothing personal', async () => {
  assert.equal(read('src/lib/error-report.ts'), read('supabase/functions/_shared/error-report.ts'), 'the two copies are identical');
  const E = await load('src/lib/error-report.ts', 'error-report');
  const m = E.scrubMessage('Failed for maria.rossi@studbocconi.it with token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc and id 0b5c3f7e-1111-4222-8333-944455556666 at https://x.test/a?email=x@y.z&t=1 call +39 333 123 4567 code 3123456');
  assert.doesNotMatch(m, /@|eyJ|0b5c3f7e|email=|333|3123456/);
  assert.match(m, /\[email\]/); assert.match(m, /\[token\]/); assert.match(m, /\[id\]/); assert.match(m, /\[number\]/);
  assert.match(m, /https:\/\/x\.test\/a(?![?])/, 'an address keeps its path, never its query');
  assert.ok(E.scrubMessage('x'.repeat(1000)).length <= E.ERROR_MESSAGE_MAX);
  assert.equal(E.scrubPage('https://minervaims.org/events/0b5c3f7e-1111-4222-8333-944455556666/register?code=AB12#x'), '/events/:id/register');
  assert.equal(E.scrubPage('/verify/AB12CD34'), '/verify/:id');
  assert.equal(E.scrubPage('/workspace/people/members'), '/workspace/people/members');
  assert.equal(E.scrubPage('/application-check-email?email=a@b.c'), '/application-check-email');
  assert.equal(E.areaOf('/workspace/x'), 'workspace');
  assert.equal(E.areaOf('/apply'), 'website');
  assert.equal(E.browserLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'), 'Safari 18, iOS');
  assert.equal(E.browserLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'), 'Edge 131, Windows');
  assert.equal(E.browserLabel('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'), 'Chrome 130, Android');
  assert.equal(E.browserLabel(''), 'Other browser, Other system');
  assert.equal(E.cleanReport({ kind: 'error', message: 'Script error.', page: '/' }), null, 'noise is dropped');
  assert.equal(E.cleanReport({ kind: 'error', message: 'boom', page: '/', source: 'chrome-extension://abc/x.js' }), null);
  assert.equal(E.cleanReport({ kind: 'nope', message: 'boom', page: '/' }), null);
  const r = E.cleanReport({ kind: 'render', message: 'boom for a@b.co', page: '/apply?x=1', user: 'someone', email: 'a@b.co' });
  assert.deepEqual(Object.keys(r).sort(), ['area', 'fingerprint', 'kind', 'message', 'page']);
  assert.equal(r.message, 'boom for [email]');
  assert.equal(r.fingerprint, E.errorFingerprint('render', 'boom for [email]', '/apply'));
});

test('D8: the browser reports at most five failures a page, never from a local copy, and the boundaries report what they catch', () => {
  const rep = read('src/lib/error-reporter.ts');
  assert.match(rep, /const MAX_PER_LOAD = 5;/);
  assert.match(rep, /host === 'localhost' \|\| host === '127\.0\.0\.1'/);
  assert.match(rep, /if \(import\.meta\.env\.DEV\) return null;/);
  assert.match(rep, /keepalive: true,/);
  assert.match(rep, /credentials: 'omit',/);
  assert.match(rep, /headers: \{ 'Content-Type': 'text\/plain;charset=UTF-8' \},/, 'a simple request: no key, no preflight');
  assert.doesNotMatch(rep, /apikey|Authorization/);
  assert.match(rep, /body: JSON\.stringify\(\{ kind: report\.kind, message: report\.message, page: report\.page \}\)/, 'nothing else is sent');
  assert.doesNotMatch(rep, /localStorage|sessionStorage|\.stack/);
  const main = read('src/main.tsx');
  assert.match(main, /\ninstallErrorReporter\(\);/);
  // Step 132: the reload's state is asked of lib/module-recovery.ts.
  assert.match(main, /if \(!reloadPending\(\)\) reportError\(error, "render"\);/);
  assert.match(read('src/components/admin/WorkspacePageBoundary.tsx'), /reportError\(error, 'render'\);/);
  const fn = read('supabase/functions/client-errors/index.ts');
  assert.match(fn, /import \{ createClient \} from 'https:\/\/esm\.sh\/@supabase\/supabase-js@2\.49\.1';/);
  assert.match(fn, /overLimit\(supabase, req, 'client-errors', PER_ADDRESS, WINDOW_SECONDS\)/);
  assert.match(fn, /p_browser: browserLabel\(req\.headers\.get\('user-agent'\)\)/);
  assert.doesNotMatch(fn, /callerAddress|x-forwarded-for|cf-connecting-ip/, 'the address only counts, through overLimit, and is never stored');
  assert.match(read('supabase/config.toml'), /\[functions\.client-errors\]\n\s+verify_jwt = false/);
});

const MIGRATION = 'supabase/migrations/20270319090000_step131_system_health.sql';
test('D5/D8: the table is closed, kept thirty days, and System health answers four roles with counts only', () => {
  const sql = read(MIGRATION);
  assert.match(sql, /ALTER TABLE public\.client_error_reports ENABLE ROW LEVEL SECURITY;\nREVOKE ALL ON public\.client_error_reports FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.client_error_add\(text, text, text, text, text, text\) FROM PUBLIC, anon, authenticated;\nGRANT EXECUTE ON FUNCTION public\.client_error_add\(text, text, text, text, text, text\) TO service_role;/);
  assert.match(sql, /DELETE FROM public\.client_error_reports WHERE last_seen < now\(\) - interval '30 days';/);
  assert.match(sql, /PERFORM cron\.schedule\('client_error_reports_prune', '23 3 \* \* \*'/);
  assert.match(sql, /r\.role::text IN \('admin', 'president', 'vice_president', 'head_of_operations'\)/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.system_health\(\) FROM PUBLIC, anon;\nGRANT EXECUTE ON FUNCTION public\.system_health\(\) TO authenticated;/);
  const fnBody = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.system_health()'));
  assert.doesNotMatch(fnBody, /return_message|recipient_email|user_id\s*,|metadata/, 'no job error text, no recipient');
  for (const col of ['name', 'email', 'user_id', 'ip', 'stack']) {
    assert.doesNotMatch(sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS public.client_error_reports'), sql.indexOf('CREATE UNIQUE INDEX')), new RegExp(`\\n\\s+${col}\\s`), `no ${col} column`);
  }
  assert.doesNotMatch(sql, new RegExp(EM_DASH));
});

test('D5: System health is a fixed page for the same four roles in the menu, both matrices and Role Permissions', async () => {
  const M = await load('src/lib/access/matrix.ts', 'matrix');
  const R = await load('src/lib/access/role-access.ts', 'role-access');
  assert.match(read('src/lib/workspace-nav.ts'), /\{ key: 'settings-health', slug: 'system-health', label: 'System health', allowed: \(p\) => p\.can\('settings-health'\) \}/);
  assert.equal(R.FIXED_NAMES['settings-health'], 'Settings > System health');
  assert.ok(!R.PAGE_RULES['settings-health'], 'not editable');
  for (const role of ['admin', 'president', 'vice_president', 'head_of_operations']) {
    assert.ok(M.atLeast(M.levelFor ? M.levelFor(role, 'settings-health') : (M.DEFAULT_MATRIX[role]['settings-health'] ?? M.DEFAULT_MATRIX[role]['*']), 'view'), role);
  }
  for (const role of ['head_of_division', 'head_of_media', 'operations_analyst', 'media_analyst', 'analyst', 'alumni', 'member']) {
    const g = M.DEFAULT_MATRIX[role] ?? {};
    assert.ok(!g['settings-health'] && !g['*'], `${role} does not open it`);
  }
  const server = read('supabase/functions/_shared/access.ts');
  assert.equal((server.match(/'settings-health': 'view'/g) || []).length, 2, 'the server matrix too');
  const ws = read('src/pages/MinervaWorkspace.tsx');
  assert.match(ws, /case 'settings-health':\n\s+return <SettingsSystemHealth \/>;/);
  assert.ok(read('src/lib/workspace-guide-keys.ts').includes("'settings-health'"));
  assert.match(read('src/lib/workspace-guide.ts'), /key: 'settings-health', section: 'Settings', label: 'System health'/);
  assert.match(read('src/lib/workspace-manual.ts'), /'settings-health': \{\n\s+detail: \[/);
  const page = read('src/components/admin/SettingsSystemHealth.tsx');
  assert.match(page, /data-ro\n/, 'Refresh works where the page is read only');
  assert.match(page, /useEffect\(\(\) => \{ if \(userId\) void read\(\); \}, \[userId, read\]\);/, 'read once per signed-in user');
});

test('D8: the Privacy Policy says it, in the approved general words', () => {
  const p = read('src/pages/PrivacyPolicy.tsx');
  assert.match(p, /when a page\s+does not work as expected, a short technical report of the error, with no name, email address or account;/);
  assert.match(p, /\(server logs, technical error reports, Workspace activity\s+log, access control, abuse prevention\)/);
  assert.match(p, /<strong>Technical error reports:<\/strong> thirty days\./);
  assert.match(p, /lastUpdated="December 12th, 2026"/);
});

test('D5/D8: the database keeps one row a day, refuses the other roles and reads no job text', { skip: !PG && 'set MIMS_PG to check the database' }, () => {
  psql(read(MIGRATION));
  psql(read(MIGRATION));
  const out = psql(`BEGIN;
INSERT INTO auth.users (id, email) VALUES ('13100000-0000-4000-8000-0000000000a1','p131@example.org'), ('13100000-0000-4000-8000-0000000000a2','a131@example.org') ON CONFLICT DO NOTHING;
INSERT INTO public.user_roles (user_id, role) VALUES ('13100000-0000-4000-8000-0000000000a1','president'), ('13100000-0000-4000-8000-0000000000a2','analyst');
SET LOCAL role service_role;
SELECT public.client_error_add('t131','boom','/apply','Chrome 131, Windows','website','error');
SELECT public.client_error_add('t131','boom','/apply','Chrome 131, Windows','website','error');
SELECT public.client_error_add('t131b','x','/','Chrome','elsewhere','error');
RESET role;
SELECT 'rows=' || count(*) || ',times=' || sum(occurrences) FROM public.client_error_reports WHERE fingerprint = 't131';
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub','13100000-0000-4000-8000-0000000000a1', true);
SELECT 'president=' || (public.system_health()->'errors'->0->>'occurrences');
SELECT set_config('request.jwt.claim.sub','13100000-0000-4000-8000-0000000000a2', true);
DO $$ BEGIN PERFORM public.system_health(); RAISE NOTICE 'analyst=open'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'analyst=refused'; END $$;
DO $$ BEGIN PERFORM 1 FROM public.client_error_reports; RAISE NOTICE 'table=open'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'table=closed'; END $$;
RESET role;
ROLLBACK;`);
  assert.match(out, /^t$/m);
  assert.match(out, /^f$/m, 'an unknown area is refused');
  assert.match(out, /rows=1,times=2/);
  assert.match(out, /president=2/);
});

// ── D12 / D6: the checks ────────────────────────────────────────────
test('D12/D6: the accessibility checks and the GitHub checks run outside Lovable and change none of its packages', () => {
  const pkg = JSON.parse(read('package.json'));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  assert.ok(!deps['eslint-plugin-jsx-a11y'] && !deps['axe-core'], 'installed only for a run');
  const lint = read('scripts/a11y/eslint.a11y.config.js');
  assert.match(lint, /import jsxA11y from 'eslint-plugin-jsx-a11y';/);
  assert.match(lint, /\[rule, Array\.isArray\(level\) \? \['warn', \.\.\.level\.slice\(1\)\] : 'warn'\]/, 'warnings, never errors');
  assert.match(read('.github/workflows/checks.yml'), /npx eslint --no-inline-config -c scripts\/a11y\/eslint\.a11y\.config\.js src/);
  assert.match(read('scripts/a11y-scan.test.mjs'), /process\.env\.A11Y_SCAN === '1'/, 'the scans run only when asked');
  const ci = read('.github/workflows/checks.yml');
  assert.match(ci, /permissions:\n\s+contents: read/);
  assert.doesNotMatch(ci, /secrets\./, 'no secret');
  assert.match(ci, /npx tsc --noEmit -p tsconfig\.app\.json/);
  assert.match(ci, /npx vite build/);
  assert.match(ci, /node --test --test-concurrency=1 scripts\/\*\.test\.mjs/);
  assert.equal((ci.match(/continue-on-error: true/g) || []).length, 2, 'the two accessibility steps only warn');
});

test('Step 131: the rules are written down, in British English and without dashes', () => {
  const agents = read('AGENTS.md');
  for (const needle of ['`ToastClose`', '`FIELD_EDGE`', '`.tap-24`', '`vite.card-code.ts`', '`src/lib/apply-draft.ts`', '`src/lib/error-reporter.ts`', '`system_health()`', 'at 85%']) {
    assert.ok(agents.includes(needle), needle);
  }
  for (const f of ['vite.card-code.ts', 'src/lib/apply-draft.ts', 'src/lib/error-report.ts', 'src/lib/error-reporter.ts', 'src/lib/system-health.ts',
    'src/components/admin/SettingsSystemHealth.tsx', 'supabase/functions/client-errors/index.ts', MIGRATION, '.github/workflows/checks.yml', 'AGENTS.md']) {
    assert.doesNotMatch(read(f), new RegExp(EM_DASH), f);
  }
});
