// =====================================================================
// COMPANY RELATIONS AND PARTNERSHIPS (Step 105).
// ---------------------------------------------------------------------
// The company page is "Company relations" at /company-relations (its
// internal key stays "partnerships"); /partnerships lists the agreements
// with other student associations, edited in Website >
// Partnerships; both are reached the same ways and Contacts gives them
// equal weight. This test fails if any of that comes undone.
//
//   node --test scripts/partnerships.test.mjs
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

test('two pages, two addresses, the company page keeping its stored key', () => {
  const app = read('src/App.tsx');
  assert.match(app, /<Route path="\/company-relations" element=\{<Suspense fallback=\{<PageLoader \/>\}><PageVisibilityGate pageKey="partnerships"><CompanyRelations \/>/);
  assert.match(app, /<Route path="\/partnerships" element=\{<Suspense fallback=\{<PageLoader \/>\}><PageVisibilityGate pageKey="partners"><Partnerships \/>/);
  // Step 133: a page's words are in its file of src/lib/pages-content, which
  // the page and its HTML copy both read; the page keeps the markup.
  const company = read('src/pages/CompanyRelations.tsx');
  assert.match(company, /<PageIntroduction title=\{COMPANY_RELATIONS\.title\} transparentBackground \/>/);
  assert.match(read('src/lib/pages-content/company-relations.ts'), /export const COMPANY_RELATIONS = \{\s*title: 'Company relations',/);
  assert.match(company, /<Seo page="\/company-relations" \/>/);
  assert.match(company, /<NumbersSection pageKey="partnerships" \/>/);
  const partners = read('src/pages/Partnerships.tsx');
  const partnersWords = read('src/lib/pages-content/partnerships.ts');
  assert.match(partners, /<PageIntroduction title=\{PARTNERSHIPS\.title\} transparentBackground \/>/);
  assert.match(partnersWords, /export const PARTNERSHIPS = \{\s*title: 'Partnerships',/);
  assert.match(partners, /\{PARTNERSHIPS\.none\.body\}/);
  assert.match(partnersWords, /none: \{ body: "Our current agreements will be listed here\.",/, 'it starts empty and says so');
  const hide = read('src/lib/hideable-pages.ts');
  assert.match(hide, /\{ key: 'partnerships',\s+label: 'Company relations', path: '\/company-relations'/);
  assert.match(hide, /\{ key: 'partners',\s+label: 'Partnerships', path: '\/partnerships'/);
  assert.match(read('src/lib/key-numbers.ts'), /partnerships: 'Company relations in numbers',/);
});

test('both are reached the same ways, and Contacts gives them equal weight', () => {
  for (const p of ['src/components/layout/Footer.tsx', 'src/pages/Sitemap.tsx']) {
    const s = read(p);
    assert.match(s, /\{ label: 'Company relations', href: '\/company-relations' \},\s*\{ label: 'Partnerships', href: '\/partnerships' \},/, p);
  }
  const routes = read('src/lib/seo/routes.ts');
  assert.match(routes, /'\/company-relations': \{\s*title: 'Company relations',/);
  assert.match(routes, /'\/partnerships': \{\s*title: 'Partnerships',/);
  const llms = read('public/llms.txt');
  assert.match(llms, /- \[Company relations\]\(https:\/\/minervaims\.org\/company-relations\):/);
  assert.match(llms, /- \[Partnerships\]\(https:\/\/minervaims\.org\/partnerships\):/);
  const contacts = read('src/pages/Contacts.tsx');
  const contactsWords = read('src/lib/pages-content/contacts.ts');
  for (const [key, title, href] of [['company', 'Company relations', '/company-relations'], ['partnerships', 'Partnerships', '/partnerships']]) {
    // Step 107: the same section for both. Step 114: the paragraph beside
    // its link, and the figures at the end of the page (NumbersSection).
    // Step 133: the words come from pages-content/contacts.ts.
    const re = new RegExp(`<div className="mt-section-sm md:mt-section">\\s*<h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">\\s*\\{CONTACTS\\.${key}\\.heading\\}\\s*</h2>\\s*<div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">\\s*<p className="font-body text-body-lg text-muted-foreground max-w-3xl">\\s*\\{CONTACTS\\.${key}\\.body\\}\\s*</p>\\s*<Link to="${href}" className="cta-link whitespace-nowrap shrink-0">\\s*\\{CONTACTS\\.${key}\\.link\\.label\\}`);
    assert.match(contacts, re, `${title}: the same section as the other`);
    assert.match(contactsWords, new RegExp(`${key}: \\{ heading: '${title}', body: "[^"]+", link: \\{ href: '${href}', label: 'Visit ${title}' \\} \\},`), `${title}: its heading, paragraph and link`);
  }
  assert.match(contacts, /<NumbersSection pageKey="contacts" \/>\s*<\/>\s*\);\s*\};\s*export default Contacts;/, 'the figures close the page');
  assert.doesNotMatch(contacts, /Partnerships &amp; Collaborations/);
});

test('two kinds of partner since Step 114 (the President\'s request), no service providers by that name', () => {
  // Step 105 had one list of student associations; Step 114 brought back
  // the companies, as Partner companies, apart from the associations.
  const page = read('src/pages/Partnerships.tsx');
  const words = read('src/lib/pages-content/partnerships.ts');
  assert.match(page, />\{PARTNERSHIPS\.companies\.heading\}<\/h2>/);
  assert.match(page, />\{PARTNERSHIPS\.associations\.heading\}<\/h2>/);
  assert.match(words, /companies: \{ heading: 'Partner companies',/);
  assert.match(words, /associations: \{ heading: 'Student associations',/);
  for (const p of ['src/pages/Partnerships.tsx', 'src/lib/pages-content/partnerships.ts', 'src/lib/pages-content/contacts.ts', 'src/lib/pages-content/company-relations.ts', 'src/components/admin/PartnershipsManagement.tsx', 'src/lib/partnerships-api.ts', 'supabase/functions/admin-partnerships/index.ts', 'src/pages/Contacts.tsx', 'src/pages/CompanyRelations.tsx', 'src/lib/seo/routes.ts', 'public/llms.txt', 'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts']) {
    assert.doesNotMatch(read(p), /service provider|service_provider/i, p);
  }
  assert.match(read('src/components/admin/PartnershipsManagement.tsx'), /prior request to the CASA Committee \(Statute, Art\. 26\)/);
});

test('the table, the bucket and the function: published rows for visitors, writes through the matrix only', () => {
  const sql = read('supabase/migrations/20261109090500_partnerships.sql');
  // The table was created with a kind (the first Step 105 package, applied);
  // the follow-up removes it without losing anything.
  const one = read('supabase/migrations/20261109090800_partnerships_one_list.sql').replace(/^\s*--.*$/gm, '');
  assert.match(one, /SELECT count\(\*\) INTO others FROM public\.partnerships WHERE kind IS DISTINCT FROM 'student_association';/);
  assert.match(one, /IF others > 0 THEN\s*ALTER TABLE public\.partnerships ALTER COLUMN kind SET DEFAULT 'student_association';/, 'a service provider keeps the column, and the editor still saves');
  assert.match(one, /ELSE\s*ALTER TABLE public\.partnerships DROP CONSTRAINT IF EXISTS partnerships_kind_check;\s*DROP INDEX IF EXISTS public\.partnerships_order_idx;\s*ALTER TABLE public\.partnerships DROP COLUMN kind;/);
  assert.doesNotMatch(one, /\b(UPDATE public\.|DELETE FROM|TRUNCATE)\b/, 'no row is changed');
  assert.match(sql, /CREATE POLICY partnerships_public_read ON public\.partnerships\s*FOR SELECT TO anon, authenticated USING \(published\);/);
  assert.match(sql, /GRANT SELECT ON public\.partnerships TO anon, authenticated;/);
  assert.doesNotMatch(sql, /GRANT (INSERT|UPDATE|DELETE|ALL) ON public\.partnerships TO (anon|authenticated)/);
  assert.match(sql, /VALUES \('partner-logos', 'partner-logos', true, 2097152,/);
  const fn = read('supabase/functions/admin-partnerships/index.ts');
  assert.match(fn, /const RESOURCE = 'website-partnerships';/);
  assert.match(fn, /const canManage = allows\(roles, user\.email, RESOURCE, 'manage'\);/);
  assert.match(fn, /Deno\.serve\(audited\('admin-partnerships',/);
  assert.match(read('supabase/config.toml'), /\[functions\.admin-partnerships\]\s*verify_jwt = false/);
  const reg = read('supabase/functions/_shared/activity-registry.ts');
  assert.match(reg, /'admin-partnerships': \{ section: 'Website', subsection: 'Partnerships' \},/);
});

test('the workspace subsection is wired everywhere a subsection must be', () => {
  assert.match(read('src/lib/workspace-nav.ts'), /\{ key: 'website-partnerships', slug: 'partnerships', label: 'Partnerships', allowed: \(p\) => p\.can\('website-partnerships'\) \}/);
  const ws = read('src/pages/MinervaWorkspace.tsx');
  assert.match(ws, /case 'website-partnerships':\s*return <PartnershipsManagement \/>;/);
  assert.match(read('src/lib/workspace-sections.ts'), /\{ key: 'website-partnerships', label: 'Partnerships' \}/);
  assert.match(read('src/lib/workspace-guide-keys.ts'), /'website-partnerships'/);
  assert.match(read('src/lib/workspace-guide.ts'), /key: 'website-partnerships', section: 'Website', label: 'Partnerships',/);
  assert.match(read('src/lib/workspace-manual.ts'), /'website-partnerships': \{/);
  assert.match(read('src/lib/mobile-policy.ts'), /'website-partnerships',\n\]\);/);
  for (const p of ['src/lib/access/matrix.ts', 'supabase/functions/_shared/access.ts']) {
    assert.equal((read(p).match(/'website-testimonials': 'manage', 'website-partnerships': 'manage',/g) || []).length, 2, p);
  }
  assert.ok(existsSync(join(ROOT, 'src/components/admin/PartnershipsManagement.tsx')));
  const page = read('src/components/admin/PartnershipsManagement.tsx');
  for (const piece of ['<RecordList', '<RecordCard', '<RegisterFrame>', 'useConfirm()', 'ws-form-touch', "destructive: true"]) assert.ok(page.includes(piece), piece);
});
