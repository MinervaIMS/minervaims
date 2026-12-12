// =====================================================================
// frame-guard.ts: the workspace and the sign-in pages are never drawn
// inside another site's frame (Step 128, the security review's S-10).
// ---------------------------------------------------------------------
// Another site could show the workspace in an invisible frame and trick
// a signed-in officer into pressing a button they cannot see. The public
// website stays embeddable (the President's decision: it is embedded
// elsewhere); the workspace, the sign-in, the new-password and the
// waiting pages are drawn only on their own, inside the site itself (the
// Applicant Preview's device frames) or inside Lovable's editor.
//
// The host can say the same with a header (frame-ancestors); this check
// works whatever the host does.
// =====================================================================

/** The addresses guarded: the workspace and the pages that sign in. */
export const FRAME_GUARDED: RegExp[] = [
  /^\/workspace(\/|$)/,
  /^\/auth(\/|$)/,
  /^\/reset-password(\/|$)/,
  /^\/pending-approval(\/|$)/,
];

/** The editors allowed to show the site in a frame. */
export const FRAME_EDITOR_HOSTS: RegExp[] = [
  /(^|\.)lovable\.dev$/,
  /\.lovable\.app$/,
  /\.lovableproject\.com$/,
];

export function guardsPath(pathname: string): boolean {
  return FRAME_GUARDED.some((re) => re.test(pathname));
}

function allowedOrigin(origin: string, own: string): boolean {
  if (origin === own) return true;
  try {
    const { protocol, hostname } = new URL(origin);
    return protocol === 'https:' && FRAME_EDITOR_HOSTS.some((re) => re.test(hostname));
  } catch {
    return false;
  }
}

/**
 * May this window draw a guarded page? Always when it is not in a frame;
 * in a frame, only when every page around it is the site itself or the
 * editor. Unknown surroundings read as not allowed.
 */
export function frameAllowed(win: Window = window): boolean {
  let framed = true;
  try { framed = win.self !== win.top; } catch { framed = true; }
  if (!framed) return true;
  const own = win.location.origin;
  try {
    if (win.top && win.top.location.origin === own) return true;
  } catch { /* a page of another origin around us: read its address below */ }
  const ancestors = (win.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
  const around: string[] = ancestors && ancestors.length ? Array.from(ancestors) : [];
  if (!around.length && win.document.referrer) {
    try { around.push(new URL(win.document.referrer).origin); } catch { /* unreadable */ }
  }
  return around.length > 0 && around.every((o) => allowedOrigin(o, own));
}
