// Step 130: accessibility (WCAG 2.2 AA) and phone use, the fixes that
// needed no decision. Each test fails if its fix is undone.
//
//   1. Skip to content: the first thing Tab reaches, on the website (and
//      on its prerendered first screen) and in the Workspace, aimed at a
//      focusable target; one main landmark per page.
//   2. A screen reader hears the name of each page opened.
//   3. The sign-in fields: errors tied to their field, the email keyboard
//      without capitals or corrections, show password reachable.
//   4. The website's menu shows where the keyboard is; Escape closes the
//      phone menu.
//   5. The semester story can be paused.
//   6. The mobile rule's note says what the code does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

test('skip links lead to focusable targets, on the website and in the Workspace', () => {
  const skip = read('src/components/layout/SkipLink.tsx');
  assert.match(skip, /className="skip-link"/);
  assert.match(skip, /el\.focus\(/, 'the target is focused, the address untouched');
  const layout = read('src/components/layout/Layout.tsx');
  assert.match(layout, /<SkipLink target="main-content" \/>[\s\S]*<Header \/>/, 'before the header');
  assert.match(layout, /<main id="main-content" tabIndex=\{-1\}/);
  const first = read('src/prerender/first-screen.tsx');
  assert.match(first, /<SkipLink target="main-content" \/>\s*<Header \/>\s*<main id="main-content" tabIndex=\{-1\}/, 'the first screen matches the app');
  const ws = read('src/pages/MinervaWorkspace.tsx');
  assert.match(ws, /<SkipLink target="ws-content" label="Skip to the page" \/>/);
  assert.match(ws, /id="ws-content" data-ws-pane tabIndex=\{-1\}/);
  const css = read('src/index.css');
  assert.match(css, /\.skip-link \{\s*position: absolute;/, 'never fixed to the top edge (Safari tints its bar)');
  assert.match(css, /\.skip-link:focus-visible \{\s*transform: none;/);
});

test('one main landmark: the layout holds it, nothing nests another', () => {
  assert.doesNotMatch(read('src/components/shared/AuthLayout.tsx'), /<main[\s>]/);
  const shell = read('src/components/admin/MobileWorkspaceShell.tsx');
  assert.doesNotMatch(shell, /<main[\s>]/);
  assert.match(shell, /role="region"\s+aria-label="Page"\s+tabIndex=\{-1\}\s+id="mobile-ws-content"/);
});

test('every page change is announced, politely, after the first load', () => {
  const a = read('src/components/shared/RouteAnnouncer.tsx');
  assert.match(a, /aria-live="polite"/);
  assert.match(a, /if \(first\.current\)/, 'not on the first load');
  assert.match(a, /document\.title/);
  assert.match(read('src/App.tsx'), /<RouteChrome \/>\s*<RouteAnnouncer \/>/);
});

test('the sign-in fields are tied to their messages and fit the phone keyboard', () => {
  const ui = read('src/components/shared/AuthUI.tsx');
  assert.equal((ui.match(/aria-invalid=\{error \? true : undefined\}/g) || []).length, 2);
  assert.equal((ui.match(/aria-describedby=\{error \|\| hint \? `\$\{id\}-note` : undefined\}/g) || []).length, 2);
  assert.ok((ui.match(/id=\{`\$\{id\}-note`\}/g) || []).length >= 4);
  assert.match(ui, /rest\.type === 'email' \? \{ autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, inputMode: 'email'/);
  const toggle = ui.slice(ui.indexOf("aria-label={show ? 'Hide password' : 'Show password'}") - 200, ui.indexOf("aria-label={show ? 'Hide password' : 'Show password'}") + 200);
  assert.doesNotMatch(toggle, /tabIndex=\{-1\}/, 'show password is reachable with the keyboard');
  assert.match(toggle, /aria-pressed=\{show\}/);
});

test('the website menu shows the keyboard focus, and Escape closes the phone menu', () => {
  const h = read('src/components/layout/Header.tsx');
  assert.doesNotMatch(h, /focus:outline-none"/, 'no control hides its focus');
  assert.ok((h.match(/focus-visible:outline-current/g) || []).length >= 6);
  assert.match(h, /if \(e\.key !== 'Escape'\) return;\s*setMobileOpen\(false\);/);
  assert.match(h, /data-menu-toggle/);
});

test('the semester story can be paused (WCAG 2.2.2)', () => {
  const s = read('src/components/admin/motion/SemesterReview.tsx');
  assert.match(s, /if \(still \|\| last \|\| !ready \|\| paused\) return undefined;/);
  assert.match(s, /aria-label=\{paused \? 'Play the story' : 'Pause the story'\}/);
  assert.match(s, /animationPlayState: paused \? 'paused' : undefined/);
  assert.match(s, /e\.key === 'p' \|\| e\.key === 'P'/);
  assert.match(read('src/lib/workspace-guide.ts'), /the pause button beside Close \(or the P key\)/);
});

test('the mobile rule says what the code does', () => {
  const m = read('src/lib/mobile-policy.ts');
  assert.match(m, /WHERE IT STANDS NOW \(Step 130/);
  assert.doesNotMatch(m.slice(0, 400), /NOTHING CAN BE\s*\/\/\s*CHANGED FROM ONE/);
});

test('the axe findings fixed: named filters, reachable tables and dots, focus after the cookie banner', () => {
  const archive = read('src/pages/Archive.tsx');
  for (const l of ['Division', 'Year', 'Fund']) assert.match(archive, new RegExp(`aria-label="${l}"`));
  const alumni = read('src/pages/Alumni.tsx');
  for (const l of ['Career area', 'Company', 'City']) assert.match(alumni, new RegExp(`aria-label="${l}"`));
  // Step 131 (D16): the /join dots became the shared DotPager, one control a
  // finger can press and a single stop for the keyboard, so none of them is
  // a hidden focusable button any more.
  const rail = read('src/components/join/DivisionVideoRail.tsx');
  assert.match(rail, /<div className="mdots mt-6">\s*<DotPager/, 'the /join dots are one control');
  assert.doesNotMatch(rail, /aria-label=\{`Go to division/, 'no hidden dot buttons are left');
  assert.equal((read('src/pages/TrackRecord.tsx').match(/tabIndex=\{0\} role="region" aria-label="[^"]+ \(scrolls sideways\)"/g) || []).length, 4);
  assert.equal((read('src/pages/FundDetail.tsx').match(/tabIndex=\{0\} role="region"/g) || []).length, 2);
  assert.equal((read('src/components/funds/FundTrackRecord.tsx').match(/tabIndex=\{0\} role="region"/g) || []).length, 2);
  const cookie = read('src/components/cookies/CookieConsent.tsx');
  assert.match(cookie, /const handBackFocus = \(\) =>/);
  assert.equal((cookie.match(/handBackFocus\(\); persist/g) || []).length, 3);
});

test('Step 130 keeps its rule and adds no em dash', () => {
  for (const f of ['src/components/layout/SkipLink.tsx', 'src/components/shared/RouteAnnouncer.tsx', 'scripts/step130.test.mjs']) {
    assert.ok(!read(f).includes(String.fromCharCode(0x2014)), f);
  }
  const agents = read('AGENTS.md');
  assert.match(agents, /SkipLink/);
  assert.match(agents, /RouteAnnouncer/);
});
