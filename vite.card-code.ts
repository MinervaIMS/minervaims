import path from 'node:path';
import type { Plugin, ResolvedConfig, Rollup } from 'vite';

// =====================================================================
// A CARD PAGE'S OWN CODE, FETCHED WITH THE APP'S (Step 131, decision D3).
// ---------------------------------------------------------------------
// A card page (signing in, the password pages, applying, the Division Fit
// test, an event's registration, a form) is a lazy page: until now its own
// code was asked for only once the app had been fetched, had started and
// had drawn the route, one more round trip on a phone before the card
// could appear.
//
// A small script in the head of every page the build writes (the app's
// index.html, and the link-preview pages vite.static-pages.ts makes from
// it) now looks at the address being opened and, on a card page, asks for
// that page's own files the moment the app's own scripts have arrived:
// each script as a <link rel="modulepreload">, a stylesheet as a preload.
// They download while the phone is still starting the app, instead of
// after it. Nothing is drawn sooner or differently and no rule changes:
// they are the very files the app fetches a moment later, and it takes
// them from the browser's cache (Vite's loader skips a script already
// linked). Any other address, the homepage included, is left exactly as
// it was.
//
// WHY AFTER THE APP'S SCRIPTS AND NOT WITH THEM. Measured on a phone on a
// slow connection (Step 131): asked for at the same time, the page's files
// took bandwidth from the app's, and the app started up to a quarter of a
// second later; asked for once the app's scripts have arrived (seen in
// the browser's resource timing), the card's code is there 0.3 to 0.45
// seconds sooner and the app starts exactly when it did. If the browser
// cannot say when they arrived, the files are asked for after 3 seconds,
// by which time the app has normally asked for them itself.
//
// THE BUILD NEVER FAILS BECAUSE OF THIS. A page module the build cannot
// find is simply left out of the list, and the page loads as it did.
// =====================================================================

export interface CardPageCode {
  /** The address, exactly (src/lib/card-routes.ts), or a pattern for a dynamic one. */
  exact?: string;
  pattern?: string;
  /** The page module App.tsx loads lazily at that address. */
  module: string;
}

/** The card pages whose own code is fetched with the app's. */
export const CARD_PAGE_CODE: readonly CardPageCode[] = [
  { exact: '/auth', module: 'src/pages/Auth.tsx' },
  { exact: '/forgot-password', module: 'src/pages/ForgotPassword.tsx' },
  { exact: '/reset-password', module: 'src/pages/ResetPassword.tsx' },
  { exact: '/apply', module: 'src/pages/Apply.tsx' },
  { exact: '/join/division-fit', module: 'src/pages/DivisionFit.tsx' },
  { pattern: '^/events/[^/]+/register$', module: 'src/pages/EventRegister.tsx' },
  { pattern: '^/forms/[^/]+$', module: 'src/pages/InternalFormPage.tsx' },
];

/** The id of the head script, so that a check can find it (scripts/step131.test.mjs). */
export const CARD_CODE_SCRIPT_ID = 'mims-card-code';

/** A chunk as far as this needs it (a Rollup output chunk). */
export interface ChunkFacts {
  fileName: string;
  isEntry?: boolean;
  imports: string[];
  css?: string[];
}

/** The entry and every chunk it imports statically: what every page already fetches. */
export function entryFiles(chunks: ReadonlyMap<string, ChunkFacts>): Set<string> {
  const seen = new Set<string>();
  const queue = [...chunks.values()].filter((c) => c.isEntry).map((c) => c.fileName);
  while (queue.length) {
    const name = queue.shift()!;
    if (seen.has(name)) continue;
    seen.add(name);
    queue.push(...(chunks.get(name)?.imports ?? []));
  }
  return seen;
}

/**
 * The files a page's chunk needs beyond what the entry brings: the chunk,
 * every chunk it imports statically (followed through), and the
 * stylesheets they carry, in the order they are met. The entry and the
 * chunks it brings itself are never listed: every page already fetches
 * them from its head.
 */
export function pageFiles(chunks: ReadonlyMap<string, ChunkFacts>, start: string, first = entryFiles(chunks)): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const queue = [start];
  while (queue.length) {
    const name = queue.shift()!;
    if (seen.has(name) || first.has(name)) continue;
    seen.add(name);
    const c = chunks.get(name);
    if (!c) continue;
    out.push(name);
    for (const css of c.css ?? []) if (!seen.has(css)) { seen.add(css); out.push(css); }
    queue.push(...c.imports);
  }
  return out;
}

export interface RouteFiles { exact?: string; pattern?: string; files: string[] }

/** After how long the page's files are asked for if the app's arrival is never seen. */
export const CARD_CODE_FALLBACK_MS = 3000;

/**
 * The head script: on a card page, link that page's files once the app's
 * own scripts (every module link and module script already in the head)
 * have arrived. Written the old way (var, no arrows) like the homepage's
 * own head script, and wrapped so that a failure leaves the page to load
 * as it always did. `prefix` is the address of the build's folder of
 * files ('/').
 */
export function cardCodeScript(routes: readonly RouteFiles[], prefix: string): string {
  const files: string[] = [];
  const index = new Map<string, number>();
  const at = (f: string) => {
    if (!index.has(f)) { index.set(f, files.length); files.push(f); }
    return index.get(f)!;
  };
  const table = routes.filter((r) => r.files.length).map((r) => (r.exact
    ? { e: r.exact, f: r.files.map(at) }
    : { p: r.pattern, f: r.files.map(at) }));
  if (!table.length) return '';
  const S = JSON.stringify;
  return `(function(){try{var d=document,h=d.head,W=window,P=location.pathname,F=${S(files)},R=${S(table)},i,j,c,l,r,f=null,po=null,on=false;`
    + `if(P.length>1&&P.charAt(P.length-1)==='/')P=P.slice(0,-1);`
    + `for(i=0;i<R.length;i++){r=R[i];if(r.e?r.e===P:new RegExp(r.p).test(P)){f=r.f;break;}}if(!f)return;`
    // Link the page's files, once.
    + `var go=function(){if(on)return;on=true;try{if(po)po.disconnect();}catch(e){}`
    + `for(j=0;j<f.length;j++){c=/\\.css$/.test(F[f[j]]);l=d.createElement('link');l.rel=c?'preload':'modulepreload';if(c)l.as='style';l.crossOrigin='';l.href=${S(prefix)}+F[f[j]];h.appendChild(l);}};`
    // The app's own scripts, as the head already names them.
    + `var want={},n=0,k=0,s=h.querySelectorAll('link[rel="modulepreload"],script[type="module"][src]'),u;`
    + `for(i=0;i<s.length;i++){u=s[i].href||s[i].src;if(u&&!want[u]){want[u]=1;n++;}}`
    + `if(!n||!W.PerformanceObserver){go();return;}`
    + `var seen=function(es){for(var x=0;x<es.length;x++){if(want[es[x].name]===1){want[es[x].name]=2;k++;}}if(k>=n)go();};`
    + `po=new PerformanceObserver(function(li){seen(li.getEntries());});`
    + `try{po.observe({type:'resource',buffered:true});}catch(e){po.observe({entryTypes:['resource']});seen(performance.getEntriesByType('resource'));}`
    + `setTimeout(go,${CARD_CODE_FALLBACK_MS});}catch(e){}})();`;
}

/** The chunks of a Rollup output, as pageFiles reads them. */
function chunkFacts(bundle: Rollup.OutputBundle): Map<string, ChunkFacts> {
  const map = new Map<string, ChunkFacts>();
  for (const out of Object.values(bundle)) {
    if (out.type !== 'chunk') continue;
    const css = (out as Rollup.OutputChunk & { viteMetadata?: { importedCss?: Set<string> } }).viteMetadata?.importedCss;
    map.set(out.fileName, { fileName: out.fileName, isEntry: out.isEntry, imports: [...out.imports], css: css ? [...css] : [] });
  }
  return map;
}

export function cardCodePlugin(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'mims-card-code',
    apply: 'build',
    configResolved(c) { config = c; },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        try {
          if (!ctx.bundle) return html;
          const chunks = chunkFacts(ctx.bundle);
          const byModule = new Map<string, string>();
          for (const out of Object.values(ctx.bundle)) {
            if (out.type === 'chunk' && out.facadeModuleId) byModule.set(path.normalize(out.facadeModuleId), out.fileName);
          }
          const first = entryFiles(chunks);
          const routes: RouteFiles[] = CARD_PAGE_CODE.map((r) => {
            const chunk = byModule.get(path.normalize(path.resolve(config.root, r.module)));
            return { exact: r.exact, pattern: r.pattern, files: chunk ? pageFiles(chunks, chunk, first) : [] };
          });
          const missing = CARD_PAGE_CODE.filter((_, i) => !routes[i].files.length).map((r) => r.module);
          if (missing.length) console.warn(`[mims-card-code] no chunk for ${missing.join(', ')}: that page loads as before`);
          const code = cardCodeScript(routes, config.base);
          if (!code) return html;
          return {
            html,
            tags: [{ tag: 'script', attrs: { id: CARD_CODE_SCRIPT_ID }, children: code, injectTo: 'head' }],
          };
        } catch (error) {
          console.warn(`[mims-card-code] not written, the card pages load as before: ${(error as Error).message}`);
          return html;
        }
      },
    },
  };
}
