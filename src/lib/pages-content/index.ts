// =====================================================================
// THE WORDS OF THE PUBLIC PAGES, IN ONE PLACE (Step 133).
// ---------------------------------------------------------------------
// Until this folder the homepage, About, Alumni, Members, Events, Contacts,
// Company relations, Partnerships and Readings kept their sentences inside
// their own markup, so the build could not write them into the HTML: a
// reader that does not run JavaScript (most assistants and many crawlers)
// was handed the same generic summary at every one of those addresses.
//
// The words now live here, one file for each page. Each page reads its
// file, and the copy of the page the build writes for readers without
// JavaScript (src/lib/static/pages.ts, vite.static-pages.ts) reads the
// very same constants, so the two cannot say different things (AGENTS.md;
// scripts/step133.test.mjs fails if a page is given a sentence of its own
// again). The divisions' and the funds' words are in public-content.ts,
// the Join page's in join-content.ts, the statute's in statute-content.ts,
// and how the Society describes itself in society-description.ts.
//
// ONE FILE FOR EACH PAGE, AND WHY. A page's words must travel with that
// page's own script. Kept in one file they all landed in the script every
// page starts with, which grew by 6.4 kB compressed and passed its budget
// (scripts/step129b.test.mjs). So a page or a component imports its own
// file (`@/lib/pages-content/about`), never this one; this file is for the
// build alone (src/lib/static, vite.static-pages.ts), which needs them all
// (scripts/step133.test.mjs holds both).
// =====================================================================

export * from './shared';
export * from './home';
export * from './about';
export * from './alumni';
export * from './members';
export * from './events';
export * from './contacts';
export * from './readings';
export * from './partnerships';
export * from './company-relations';
