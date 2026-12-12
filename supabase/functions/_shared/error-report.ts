// =====================================================================
// AN ERROR REPORT, CLEANED (Step 131, decision D8).
// ---------------------------------------------------------------------
// One file, identical in supabase/functions/_shared/error-report.ts
// (scripts/step131.test.mjs keeps the two equal): the browser cleans a
// report before sending it, and the `client-errors` function cleans it
// again before keeping it, because what a browser sends cannot be
// trusted.
//
// A report holds four things and nothing else: the error message, the
// page, the browser type and the time (the time is the server's). No
// name, no email address, no account, no address of the device, and no
// stack of the code. The message loses every email address, number,
// identifier, token and query string it may quote; the page keeps only
// the words of its path, each id or code in it replaced by ":id"; the
// browser is its family, major version and system ("Safari 18, iOS").
// The Privacy Policy (sections 4, 5 and 15) describes exactly this.
// =====================================================================

export type ErrorKind = 'error' | 'rejection' | 'render';
export type ErrorArea = 'website' | 'workspace';

export interface ErrorReport {
  fingerprint: string;
  message: string;
  page: string;
  area: ErrorArea;
  kind: ErrorKind;
}

export const ERROR_MESSAGE_MAX = 300;
export const ERROR_PAGE_MAX = 200;
export const ERROR_BROWSER_MAX = 60;
const KINDS: ErrorKind[] = ['error', 'rejection', 'render'];

/** The message, with nothing in it that could point at a person or a secret. */
export function scrubMessage(raw: unknown): string {
  let s = typeof raw === 'string' ? raw : (raw && typeof raw === 'object' && typeof (raw as { message?: unknown }).message === 'string')
    ? (raw as { message: string }).message : String(raw ?? '');
  s = Array.from(s, (ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? ' ' : ch)).join('').replace(/\s+/g, ' ').trim();
  s = s
    // Email addresses.
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    // Signed tokens (eyJ...).
    .replace(/\beyJ[\w-]*(?:\.[\w-]+){1,2}/g, '[token]')
    // Identifiers.
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
    // A web address keeps its path but never its query or fragment.
    .replace(/(https?:\/\/[^\s?#'"<>]+)[?#][^\s'"<>)]*/gi, '$1')
    // Long opaque strings: keys, codes, hashes.
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, '[token]')
    // Telephone numbers and long numbers.
    .replace(/\+?\d[\d ().-]{6,}\d/g, '[number]')
    .replace(/\d{5,}/g, '[number]');
  s = s.slice(0, ERROR_MESSAGE_MAX).trim();
  return s || 'Unknown error';
}

/** A word of the site's own paths: lower-case letters and hyphens. */
const PATH_WORD = /^[a-z][a-z-]{0,39}$/;

/** The page: its path only, each segment that is not one of the site's words replaced by ":id". */
export function scrubPage(raw: unknown): string {
  let p = typeof raw === 'string' ? raw : '';
  const at = p.indexOf('://');
  if (at >= 0) {
    const slash = p.indexOf('/', at + 3);
    p = slash >= 0 ? p.slice(slash) : '/';
  }
  p = p.split(/[?#]/)[0] || '/';
  if (!p.startsWith('/')) p = `/${p}`;
  const parts = p.split('/').map((seg, i) => (i === 0 || seg === '' || PATH_WORD.test(seg) ? seg : ':id'));
  let out = parts.join('/').replace(/\/{2,}/g, '/');
  if (out.length > 1 && out.endsWith('/')) out = out.slice(0, -1);
  return out.slice(0, ERROR_PAGE_MAX) || '/';
}

/** The Workspace and its old addresses, or the website. */
export function areaOf(page: string): ErrorArea {
  return /^\/(workspace|admin)(\/|$)/.test(page) ? 'workspace' : 'website';
}

/** The browser type from its user agent: family, major version and system. */
export function browserLabel(ua: unknown): string {
  const s = typeof ua === 'string' ? ua : '';
  const os = /iPhone|iPad|iPod/.test(s) ? 'iOS'
    : /Android/.test(s) ? 'Android'
      : /CrOS/.test(s) ? 'ChromeOS'
        : /Windows/.test(s) ? 'Windows'
          : /Mac OS X|Macintosh/.test(s) ? 'macOS'
            : /Linux/.test(s) ? 'Linux' : 'Other system';
  const families: [string, RegExp][] = [
    ['Edge', /Edg(?:e|A|iOS)?\/(\d+)/],
    ['Opera', /OPR\/(\d+)/],
    ['Samsung Internet', /SamsungBrowser\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
    ['Safari', /Version\/(\d+)[\d.]*(?: Mobile\/\S+)? Safari/],
  ];
  for (const [name, re] of families) {
    const m = s.match(re);
    if (m) return `${name} ${m[1]}, ${os}`.slice(0, ERROR_BROWSER_MAX);
  }
  return `Other browser, ${os}`.slice(0, ERROR_BROWSER_MAX);
}

/** Errors that are not the site's: an extension, a blocked script, a browser's own notice. */
export function isNoise(message: string, source?: unknown): boolean {
  const src = typeof source === 'string' ? source : '';
  if (/^(chrome|moz|safari|safari-web)-extension:/i.test(src)) return true;
  if (/clarity\.ms|googletagmanager|google-analytics/i.test(src)) return true;
  return /^Script error\.?$/i.test(message)
    || /ResizeObserver loop/i.test(message)
    || /^AbortError\b|The user aborted a request|signal is aborted/i.test(message)
    || /^Unknown error$/.test(message)
    || /extension context invalidated/i.test(message);
}

/** A short, stable key of what happened and where (the same in the browser and the server). */
export function errorFingerprint(kind: ErrorKind, message: string, page: string): string {
  const text = `${kind}|${message}|${page}`;
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** A report from anything a browser sent, or null if there is nothing worth keeping. */
export function cleanReport(input: unknown): ErrorReport | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const o = input as Record<string, unknown>;
  const kind = KINDS.includes(o.kind as ErrorKind) ? (o.kind as ErrorKind) : null;
  if (!kind) return null;
  const message = scrubMessage(o.message);
  if (isNoise(message, o.source)) return null;
  const page = scrubPage(o.page);
  return { fingerprint: errorFingerprint(kind, message, page), message, page, area: areaOf(page), kind };
}
