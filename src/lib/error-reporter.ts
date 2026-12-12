import { cleanReport, type ErrorKind } from '@/lib/error-report';

// =====================================================================
// THE SITE'S OWN ERROR LOG, FROM THE BROWSER (Step 131, decision D8).
// ---------------------------------------------------------------------
// When a page fails (an error nobody caught, a promise nobody answered,
// or a page the app could not draw), the browser sends the error
// message, the page and the kind of failure to the `client-errors`
// function; the browser type and the time are added there. Each report
// is cleaned first (lib/error-report.ts) and the function cleans it
// again. Settings, System health shows them for thirty days.
//
// LIGHT AND QUIET. At most five reports a page load, the same one once;
// sent with `keepalive`, so a report survives the page closing; never
// awaited and never retried; nothing written to the browser's storage.
// Errors that are not the site's (extensions, blocked scripts) and the
// module failures main.tsx recovers from by reloading are not sent.
// Nothing is sent from a copy of the site running on this computer
// (localhost), or while the app is being developed.
// =====================================================================

const MAX_PER_LOAD = 5;
let sent = 0;
const seen = new Set<string>();
let installed = false;

/** The failures main.tsx answers with a reload: reported only if the reload does not help. */
const MODULE_FAILURE = /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Loading chunk \S+ failed|dispatcher\.useState|reading ['"]useState['"]|Invalid hook call/;

function endpoint(): string | null {
  try {
    if (import.meta.env.DEV) return null;
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local')) return null;
    const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
    return base ? `${base.replace(/\/$/, '')}/functions/v1/client-errors` : null;
  } catch {
    return null;
  }
}

/** Send one report of a failure the reader met. Never throws. */
export function reportError(error: unknown, kind: ErrorKind, source?: string): void {
  try {
    if (sent >= MAX_PER_LOAD) return;
    const url = endpoint();
    if (!url) return;
    const message = error instanceof Error ? error.message : typeof error === 'string' ? error : (error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : '');
    if (MODULE_FAILURE.test(message) && kind !== 'render') return;
    const report = cleanReport({ kind, message, page: window.location.pathname, source });
    if (!report || seen.has(report.fingerprint)) return;
    seen.add(report.fingerprint);
    sent += 1;
    // A simple request (plain text, no key, no other header): the browser
    // sends it without asking the server first, so it still leaves while a
    // page is closing. The function needs no key (verify_jwt = false).
    void fetch(url, {
      method: 'POST',
      keepalive: true,
      credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ kind: report.kind, message: report.message, page: report.page }),
    }).catch(() => undefined);
  } catch {
    /* reporting must never make a failure worse */
  }
}

/** Listen for the failures nobody caught. Called once, in main.tsx. */
export function installErrorReporter(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (e) => {
    // A picture or a script that failed to load fires here without an error.
    if (!e.error && !e.message) return;
    reportError(e.error ?? e.message, 'error', e.filename);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const reason = (e as PromiseRejectionEvent).reason;
    if (reason == null) return;
    reportError(reason, 'rejection');
  });
}
