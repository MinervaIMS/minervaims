// Step 130b: what the accessibility review found after Step 130, fixed
// where no decision was needed. Each test fails if its fix is undone, and
// the sweeps fail as soon as a new control, label or dialog breaks the rule.
//
//   1. The ways in name every field by the words above it: the
//      application form and an event's registration tie each label to its
//      control, the e-mail hints are the field's description, the personal
//      fields carry their autocomplete purpose (WCAG 1.3.1, 1.3.5, 2.5.3).
//   2. The application's CV and written answer can be attached with the
//      keyboard: the file input is visually hidden but reachable, never
//      `hidden` (WCAG 2.1.1). Before, a candidate without a mouse could not
//      apply.
//   3. Every select and switch of the site has a name, and every label
//      points at a control that exists (WCAG 4.1.2, 1.3.1).
//   4. Every dialog has a title, and a description or says it has none;
//      the session warning is announced, and its focus lands on Extend
//      Session (WCAG 4.1.2, 2.2.1, 2.4.3).
//   5. What appears on hover appears on keyboard focus too (WCAG 1.4.13,
//      2.1.1), the Statute's Italian says it is Italian (3.1.2), the PDFs
//      the system makes carry their title and language (2.4.2, 3.1.1), and
//      the icon buttons found unnamed say what they do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.tsx')) out.push(p);
  }
  return out;
}
// The site's own components; the kit's primitives in src/components/ui
// are named by whoever uses them.
const SOURCES = walk(join(ROOT, 'src'))
  .map((p) => relative(ROOT, p).split('\\').join('/'))
  .filter((p) => !p.startsWith('src/components/ui/'));

// The opening tag that starts at `i`, reading past `=>` and anything else
// inside braces.
function openingTag(s, i) {
  let depth = 0; let quote = null;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (quote) { if (c === quote && s[j - 1] !== '\\') quote = null; continue; }
    if (depth > 0 && (c === '"' || c === "'" || c === '`')) { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return s.slice(i, j + 1);
  }
  return s.slice(i);
}
const lineOf = (s, i) => s.slice(0, i).split('\n').length;

// ---------------------------------------------------------------- 1
test('the application form ties every label to its control', () => {
  const s = read('src/pages/Apply.tsx');
  assert.match(s, /function Field\(\{ label, children, hint, id \}/);
  assert.match(s, /<Label htmlFor=\{id\} className="font-body">\{label\}<\/Label>/);
  assert.match(s, /<p id=\{id \? `\$\{id\}-hint` : undefined\}/, 'the hint can be the field\'s description');
  const fields = [...s.matchAll(/<Field label="([^"]+)"( id="([^"]+)")?/g)];
  assert.ok(fields.length >= 13, 'the form\'s fields were read');
  for (const [, label, , id] of fields) {
    assert.ok(id, `"${label}" names its control`);
    const uses = s.split(`id="${id}"`).length - 1;
    assert.ok(uses >= 2, `"${label}" has a control with id ${id}`);
  }
  // The personal fields say what they hold, so a browser can fill them in.
  for (const [id, token] of [['apply-first-name', 'given-name'], ['apply-surname', 'family-name'], ['apply-phone', 'tel'], ['apply-email', 'email']]) {
    assert.match(s, new RegExp(`<Input id="${id}"[^>]*autoComplete="${token}"`), `${id} is ${token}`);
  }
  assert.match(s, /<Input id="apply-email" aria-describedby="apply-email-hint" type="email"[^>]*autoCapitalize="none"[^>]*spellCheck=\{false\}/);
  assert.match(s, /aria-invalid=\{confirm\.length > 0 && confirm !== password \? true : undefined\}/);
  assert.match(s, /<p id="apply-confirm-note"/);
  // The fund's name begins with the words on screen.
  assert.match(s, /<SelectTrigger id="apply-fund" aria-label="Which fund\? /);
});

test('an event\'s registration ties every label to its control', () => {
  const s = read('src/pages/EventRegister.tsx');
  assert.doesNotMatch(s, /<Label>/, 'no label without its control');
  for (const id of ['er-first-name', 'er-surname', 'er-email', 'er-programme', 'er-year', 'er-affiliation']) {
    assert.match(s, new RegExp(`htmlFor="${id}"`), `${id} has its label`);
    assert.match(s, new RegExp(`id="${id}"`), `${id} is the control`);
  }
  assert.match(s, /<Input id="er-first-name" autoComplete="given-name"/);
  assert.match(s, /<Input id="er-surname" autoComplete="family-name"/);
  assert.match(s, /aria-describedby=\{bocconiOnly \? 'er-email-hint' : undefined\}/);
  assert.match(s, /<p id="er-email-hint"/);
});

test('the newsletter fields are named and fit the e-mail keyboard', () => {
  for (const [f, name] of [['src/components/layout/Footer.tsx', 'Your email address, for the newsletter'], ['src/pages/Events.tsx', 'Your email address, to hear about new events']]) {
    const s = read(f);
    const at = s.indexOf(`aria-label="${name}"`);
    assert.ok(at > 0, `${f} names its field`);
    const tag = s.slice(s.lastIndexOf('<', at), s.indexOf('/>', at));
    for (const attr of ['autoComplete="email"', 'autoCapitalize="none"', 'autoCorrect="off"', 'spellCheck={false}']) assert.ok(tag.includes(attr), `${f}: ${attr}`);
  }
});

// ---------------------------------------------------------------- 2
test('the CV and the written answer can be attached with the keyboard', () => {
  const s = read('src/pages/Apply.tsx');
  assert.match(s, /<Label htmlFor=\{id\} className="font-body text-sm font-medium">\{label\}<\/Label>/);
  assert.match(s, /<input id=\{id\} type="file" accept="application\/pdf,\.pdf" className="sr-only"/);
  assert.match(s, /\[&:has\(:focus-visible\)\]:ring-2/, 'the row shows the keyboard focus');
  assert.match(s, /<FilePicker id="apply-cv"/);
  assert.match(s, /<FilePicker id="apply-answer"/);
  // No file input on the site hides behind a label with no way to reach it.
  for (const f of SOURCES) {
    const src = read(f);
    for (const m of src.matchAll(/<input\b/g)) {
      const tag = openingTag(src, m.index);
      if (!/type="file"/.test(tag) || !/className="hidden"/.test(tag)) continue;
      assert.match(src, /\.current\??\.click\(\)/, `${f}:${lineOf(src, m.index)} a hidden file input is opened by a button`);
    }
  }
});

// ---------------------------------------------------------------- 3
test('every select and switch has a name', () => {
  const missing = [];
  for (const f of SOURCES) {
    const s = read(f);
    for (const m of s.matchAll(/<(SelectTrigger|Switch)\b/g)) {
      const tag = openingTag(s, m.index);
      if (/aria-label|aria-labelledby|\bid=/.test(tag)) continue;
      const before = s.slice(Math.max(0, m.index - 600), m.index);
      if (before.lastIndexOf('<label') > before.lastIndexOf('</label>')) continue; // named by its <label>
      missing.push(`${f}:${lineOf(s, m.index)} ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every label points at a control that exists', () => {
  const broken = [];
  for (const f of SOURCES) {
    const s = read(f);
    const ids = new Set([...s.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    for (const m of s.matchAll(/htmlFor="([^"]+)"/g)) if (!ids.has(m[1])) broken.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(broken, []);
  const gpa = read('src/components/admin/career/gpa/AverageCalculator.tsx');
  assert.match(gpa, /<NumberCell id="next-weight" [^>]*label="Its credits, for the next exam"/);
});

// ---------------------------------------------------------------- 4
test('every dialog has a title, and a description or says it has none', () => {
  const missing = [];
  for (const f of SOURCES) {
    const s = read(f);
    for (const m of s.matchAll(/<((?:Alert)?Dialog|Sheet|Drawer)Content\b/g)) {
      const tag = openingTag(s, m.index);
      const end = s.indexOf(`</${m[1]}Content>`, m.index);
      const body = s.slice(m.index + tag.length, end === -1 ? undefined : end);
      const titled = /<(?:Alert)?(?:Dialog|Sheet|Drawer)Title\b|Primitive\.Title\b/.test(body) || /aria-label(?:ledby)?=/.test(tag);
      const described = /<(?:Alert)?(?:Dialog|Sheet|Drawer)Description\b|Primitive\.Description\b/.test(body) || /aria-describedby=/.test(tag);
      if (!titled || !described) missing.push(`${f}:${lineOf(s, m.index)} ${m[1]}Content${titled ? '' : ' (no title)'}${described ? '' : ' (no description)'}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('the session warning is announced and offers Extend Session first', () => {
  const s = read('src/components/shared/SessionWarningModal.tsx');
  assert.match(s, /<AlertDialogPrimitive\.Title asChild>\s*<h2/);
  assert.match(s, /<AlertDialogPrimitive\.Description asChild>/);
  assert.match(s, /onOpenAutoFocus=\{\(e\) => \{\s*e\.preventDefault\(\);\s*actionsRef\.current\?\.querySelector<HTMLButtonElement>\('\[data-session-extend\]'\)\?\.focus\(\);/);
  assert.match(s, /<AuthButton variant="outline" onClick=\{handleExtendSession\} data-session-extend>/);
});

// ---------------------------------------------------------------- 5
test('what appears on hover appears on keyboard focus too', () => {
  const hoverOnly = [];
  for (const f of SOURCES) {
    const lines = read(f).split('\n');
    lines.forEach((l, i) => {
      if (/group-hover:opacity-100/.test(l) && !/(group-focus-visible|group-focus-within|group-focus|focus-visible):opacity-100/.test(l)) hoverOnly.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(hoverOnly, []);
  assert.match(read('src/components/admin/career/brainteasers/MultiPick.tsx'), /rounded-md border border-input px-2 focus-within:ring-2 focus-within:ring-ring/);
});

test('the Statute marks the language of each part', () => {
  const layout = read('src/components/shared/LegalLayout.tsx');
  assert.match(layout, /lang\?: string;/);
  assert.match(layout, /aria-labelledby=\{`h-\$\{id\}`\} lang=\{lang\}>/);
  const statute = read('src/pages/Statute.tsx');
  assert.match(statute, /<div className="lp-preamble" id="preamble" lang=\{lang\}>/);
  assert.match(statute, /\blang=\{lang\}\n/);
});

test('the PDFs the system makes carry their title and language', () => {
  for (const f of ['supabase/functions/membership-certificate/pdf.ts', 'supabase/functions/admin-rosters/pdf.ts', 'supabase/functions/event-door-list/pdf.ts']) {
    const s = read(f);
    assert.match(s, /doc\.setTitle\([^;]*\{ showInWindowTitleBar: true \}\);/, `${f}: the title is shown`);
    assert.match(s, /doc\.setLanguage\('en-GB'\);/, `${f}: the language`);
  }
});

test('the icon buttons found unnamed say what they do', () => {
  const team = read('src/components/admin/TeamManagement.tsx');
  assert.match(team, /aria-label=\{`Edit \$\{member\.name\} \$\{member\.surname\}`\}/);
  assert.match(team, /aria-label=\{`Delete \$\{member\.name\} \$\{member\.surname\}`\}/);
  const deadlines = read('src/components/admin/ReportDeadlines.tsx');
  assert.match(deadlines, /aria-label=\{`Edit the deadline \$\{r\.title\}`\}/);
  assert.match(deadlines, /aria-label=\{`Delete the deadline \$\{r\.title\}`\}/);
  const shell = read('src/pages/MinervaWorkspace.tsx');
  assert.match(shell, /aria-label=\{`Remove guest \$\{index \+ 1\}`\}/);
  // The shell's own toggles, named by more than a tooltip, with their state.
  assert.match(shell, /aria-label=\{navExpanded \? 'Collapse sidebar' : 'Expand sidebar'\}\s*aria-expanded=\{navExpanded\}/);
  assert.match(shell, /title="Hide submenu"\s*aria-label="Hide submenu"/);
  assert.match(shell, /title="Show submenu"\s*aria-label="Show submenu"/);
});

test('Step 130b adds no em dash and keeps its AGENTS rule', () => {
  const files = ['scripts/step130b.test.mjs', 'src/pages/Apply.tsx', 'src/pages/EventRegister.tsx', 'src/components/shared/SessionWarningModal.tsx', 'src/components/shared/LegalLayout.tsx'];
  for (const f of files) assert.ok(!read(f).includes(String.fromCharCode(0x2014)), `${f} has no em dash`);
  const agents = read('AGENTS.md');
  assert.match(agents, /scripts\/step130b\.test\.mjs/);
});
