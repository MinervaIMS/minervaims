// =====================================================================
// MICROSOFT CLARITY, ONLY WITH CONSENT (Step 92).
// ---------------------------------------------------------------------
// Clarity (usage statistics, heatmaps and recordings of visits) is
// loaded only after the visitor accepts the Analytics category in the
// cookie banner, and only on the public pages. Before that the script is
// not on the page at all: nothing is collected, not even without cookies.
//
//   * Consent is passed with Clarity's consentv2 call: analytics granted,
//     advertising always denied.
//   * Never in the Workspace or on the sign-in pages. A visitor who has
//     Clarity running and moves to one of them gets that page freshly
//     loaded, without Clarity.
//   * Withdrawing consent tells Clarity, deletes its cookies on this site
//     and reloads the page, so recording stops at once.
//   * On the application, registration and form pages typed text is
//     masked (data-clarity-mask on those forms), and Clarity always masks
//     passwords.
//
// The Cookie Policy and the Privacy Policy describe exactly this.
//
// THE STYLES TRAVEL WITH THE RECORDING (Step 114). Clarity records a
// <link> stylesheet by its address alone and fetches it when somebody
// opens the recording or a heatmap, which for most visits is days later.
// Every publish of the site names its stylesheet afresh and the old file
// is gone (it answers 404), so the heatmaps showed the page as bare HTML.
// A <style> element is recorded with its text. So, only while Clarity runs
// (consent given, a public page), each same-site stylesheet is copied into
// a <style> right after its <link>, from the browser's cache: the same
// rules in the same place, nothing changes for the visitor, and every
// recording carries the styles it was made with. Stylesheets added later
// (a page's own chunk) are copied as they arrive.
// =====================================================================

export const CLARITY_PROJECT_ID = 'z1q4eg2wfs';

const CONSENT_STORAGE_KEY = 'mims-cookie-consent';

/** Pages Clarity never runs on: the Workspace and everything around signing in. */
const EXCLUDED = [
  /^\/workspace(\/|$)/, /^\/admin(\/|$)/, /^\/auth(\/|$)/, /^\/forgot-password/, /^\/reset-password/,
  /^\/password-reset-success/, /^\/check-email/, /^\/application-check-email/, /^\/verify-email/,
  /^\/session-expired/, /^\/access-denied/, /^\/pending-approval/, /^\/unsubscribe/,
];

export const clarityAllowedOn = (path: string): boolean => !EXCLUDED.some((re) => re.test(path));

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] };
type ClarityWindow = Window & { clarity?: ClarityFn };

/** Whether the stored cookie choice includes Analytics. */
export function analyticsConsented(): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(CONSENT_STORAGE_KEY) || 'null') as { analytics?: boolean } | null;
    return saved?.analytics === true;
  } catch {
    return false;
  }
}

let loaded = false;

const mirrored = new WeakSet<Element>();

/** Every url() made absolute against the stylesheet's own address, so it means the same in the page. */
export function absoluteCssUrls(css: string, base: string): string {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (whole, quote: string, value: string) => {
    const v = value.trim();
    if (/^(data:|https?:|#|blob:)/i.test(v)) return whole;
    try { return `url(${quote}${new URL(v, base).href}${quote})`; } catch { return whole; }
  });
}

/** One stylesheet copied into a <style> beside it (no id and no data-* attribute: Clarity keeps the text). */
async function mirrorStylesheet(link: HTMLLinkElement): Promise<void> {
  if (mirrored.has(link)) return;
  mirrored.add(link);
  try {
    const href = link.href;
    if (!href || new URL(href).origin !== window.location.origin) return;
    const res = await fetch(href, { credentials: 'same-origin' });
    if (!res.ok || !/text\/css/i.test(res.headers.get('content-type') || 'text/css')) return;
    const css = absoluteCssUrls(await res.text(), href);
    if (!link.isConnected) return;
    const style = document.createElement('style');
    style.className = 'clarity-styles';
    if (link.media && link.media !== 'all') style.media = link.media;
    style.textContent = css;
    link.after(style);
  } catch {
    // The page keeps its own stylesheet; only the recording goes without.
  }
}

const isStylesheet = (n: Node): n is HTMLLinkElement =>
  n instanceof HTMLLinkElement && /(^|\s)stylesheet(\s|$)/i.test(n.rel);

function mirrorStylesheetsForClarity(d: Document) {
  d.querySelectorAll('link[rel~="stylesheet"]').forEach((l) => { void mirrorStylesheet(l as HTMLLinkElement); });
  if (typeof MutationObserver === 'undefined') return;
  new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach((n) => { if (isStylesheet(n)) void mirrorStylesheet(n); });
  }).observe(d.head, { childList: true });
}

/** Microsoft's own loader, as given in the Clarity setup page, run only once. */
function inject(w: ClarityWindow, d: Document) {
  if (loaded) return;
  loaded = true;
  const fn: ClarityFn = w.clarity || function (...args: unknown[]) { (fn.q = fn.q || []).push(args); };
  w.clarity = fn;
  const t = d.createElement('script');
  t.async = true;
  t.src = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}?ref=bwt`;
  const y = d.getElementsByTagName('script')[0];
  if (y?.parentNode) y.parentNode.insertBefore(t, y); else d.head.appendChild(t);
}

/** Clarity's own first-party cookies on this site. */
function deleteClarityCookies(d: Document) {
  for (const name of ['_clck', '_clsk']) {
    const host = location.hostname;
    const domains = ['', host, `.${host.replace(/^www\./, '')}`];
    for (const domain of domains) {
      d.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`;
    }
  }
}

/**
 * Bring Clarity in line with the visitor's choice and the page they are on.
 * Called on start, after every cookie choice, and on every navigation.
 */
export function syncClarity(path: string, consent: boolean = analyticsConsented()): void {
  if (typeof window === 'undefined') return;
  const w = window as ClarityWindow;
  const allowed = clarityAllowedOn(path);

  if (!loaded) {
    if (consent && allowed) {
      inject(w, document);
      w.clarity?.('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
      mirrorStylesheetsForClarity(document);
    }
    return;
  }

  // Clarity is on this page already.
  if (!consent) {
    w.clarity?.('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' });
    deleteClarityCookies(document);
    window.location.reload();
    return;
  }
  if (!allowed) {
    // Reload the page the visitor asked for: it starts without Clarity.
    window.location.replace(window.location.href);
  }
}
