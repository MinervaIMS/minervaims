// =====================================================================
// THE FULL ACCESSIBILITY SCANS, AS A TEST (Step 131, decision D12).
// ---------------------------------------------------------------------
// axe-core (WCAG 2.0, 2.1 and 2.2, levels A and AA) over the public pages
// and the card pages of a build, on a computer and on a phone, every
// database call answered locally: nothing reaches the live site. A page
// passes with no violation rated serious or critical.
//
// It runs only when asked, because it needs a build, a browser and
// axe-core, and takes a few minutes: in Claude Code before a delivery and
// in the GitHub checks, never in Lovable.
//
//   A11Y_SCAN=1 DIST=dist node --test scripts/a11y-scan.test.mjs
//
// axe-core is found as a package, or at the path in AXE_CORE (its
// axe.min.js). The code checker is scripts/a11y/eslint.a11y.config.js.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const DIST = process.env.DIST ? join(ROOT, process.env.DIST) : null;
const require = createRequire(import.meta.url);

function axeSource() {
  if (process.env.AXE_CORE && existsSync(process.env.AXE_CORE)) return readFileSync(process.env.AXE_CORE, 'utf8');
  try { return readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { return null; }
}
function playwright() {
  try { return require('playwright'); } catch { return null; }
}

const AXE = process.env.A11Y_SCAN === '1' && DIST ? axeSource() : null;
const PW = AXE ? playwright() : null;
const SKIP = process.env.A11Y_SCAN !== '1' ? 'set A11Y_SCAN=1 (and DIST) to run the full scans'
  : !DIST ? 'set DIST to scan a build'
    : !AXE ? 'axe-core not found (npm install --no-save axe-core, or AXE_CORE=<path to axe.min.js>)'
      : !PW ? 'playwright not found' : false;

/** The pages people reach without signing in, and the card pages. */
export const SCANNED = ['/', '/about', '/join', '/apply', '/auth', '/forgot-password', '/events', '/archive',
  '/people/alumni', '/track-record', '/contacts', '/partnerships', '/privacy-policy', '/cookie-policy',
  '/join/division-fit', '/readings'];

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' };

/** The build, served as the host serves it: /x from x/index.html, the app's index.html otherwise. */
function serve(dir) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const path = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = normalize(join(dir, path));
      if (!file.startsWith(dir)) { res.writeHead(403); res.end(); return; }
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
      if (!existsSync(file)) {
        if (path.startsWith('/assets/') || path.startsWith('/__l5e/')) { res.writeHead(404); res.end(); return; }
        file = join(dir, 'index.html');
      }
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

test('every public page and card page passes axe with no serious or critical violation', { skip: SKIP, timeout: 15 * 60 * 1000 }, async () => {
  const server = await serve(DIST);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await PW.chromium.launch();
  const failures = [];
  try {
    const profiles = {
      computer: { viewport: { width: 1440, height: 900 } },
      phone: { ...PW.devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    };
    for (const [name, opts] of Object.entries(profiles)) {
      for (const route of SCANNED) {
        const context = await browser.newContext({ ...opts, deviceScaleFactor: 1, reducedMotion: 'reduce' });
        const page = await context.newPage();
        await page.route(/supabase\.co|clarity\.ms|googletagmanager/, (r) => {
          const u = r.request().url();
          if (!/supabase\.co/.test(u)) return r.abort();
          const body = u.includes('/rest/v1/rpc/') ? 'null' : u.includes('/rest/v1/') ? '[]' : '{}';
          return r.fulfill({ status: u.includes('/auth/v1/') ? 401 : 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body });
        });
        await page.goto(base + route, { waitUntil: 'load', timeout: 60000 });
        await page.waitForTimeout(2500);
        await page.getByRole('button', { name: 'Reject Non-Essential' }).click({ timeout: 3000 }).catch(() => {});
        // The page at rest: the pointer away from whatever the banner left it on.
        await page.mouse.move(1, 1);
        await page.waitForTimeout(400);
        await page.addScriptTag({ content: AXE });
        const violations = await page.evaluate(async () => {
          // eslint-disable-next-line no-undef
          const res = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] });
          // Text hidden from every reader (the large section numbers drawn
          // as decoration) is incidental text, which WCAG 1.4.3 exempts.
          const decorative = (n) => n.target.length === 1 && !!document.querySelector(n.target[0])?.closest('[aria-hidden="true"]');
          return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
            .map((v) => ({ ...v, nodes: v.id === 'color-contrast' ? v.nodes.filter((n) => !decorative(n)) : v.nodes }))
            .filter((v) => v.nodes.length)
            .map((v) => `${v.id} (${v.impact}, ${v.nodes.length}): ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
        });
        for (const v of violations) failures.push(`${name} ${route}: ${v}`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  assert.deepEqual(failures, [], `serious or critical violations:\n${failures.join('\n')}`);
});
