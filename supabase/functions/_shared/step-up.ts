// =====================================================================
// step-up.ts: two-step confirmation before a sensitive change (Step 128).
// ---------------------------------------------------------------------
// The President, the Vice President, the association account, and anyone
// who turned it on in My Profile, confirm with a six-digit code sent to
// their own sign-in address before they change a role or Role
// Permissions, send an invitation, delete a user or erase an application.
// Once confirmed, the approval lasts two hours on that sign-in (the
// `session_id` of the token), so a stolen session elsewhere gains nothing.
//
// The database answers (public.step_up_ok, migration 20270312090000); the
// `step-up` function sends and checks the codes. A function that makes a
// sensitive change asks `stepUpNeeded` first and, when it is, answers with
// `stepUpResponse`: the workspace then opens the code window and repeats
// the request once the code is confirmed (src/lib/errors.ts).
//
// IT FAILS CLOSED: if the question cannot be asked, the change waits.
// =====================================================================

/** The error code the workspace recognises (src/lib/step-up.ts). */
export const STEP_UP_REQUIRED = 'step_up_required';

/** How long an approval lasts, and a code. */
export const STEP_UP_GRANT_MINUTES = 120;
export const STEP_UP_CODE_MINUTES = 10;

type RpcAnswer = { data: unknown; error: unknown };
type Client = { rpc: (fn: string, args: Record<string, unknown>) => unknown };

/** The payload of the request's token (already verified by auth.getUser). */
function tokenClaims(req: Request): Record<string, unknown> | null {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const claims = JSON.parse(atob(padded));
    return claims && typeof claims === 'object' ? claims as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/** The sign-in a request belongs to, or null when the token names none. */
export function sessionOf(req: Request): string | null {
  const id = tokenClaims(req)?.session_id;
  return typeof id === 'string' && id.length > 0 && id.length <= 80 ? id : null;
}

/** Must this account confirm with a code before the change? */
export async function stepUpNeeded(supabase: Client, userId: string, req: Request): Promise<boolean> {
  try {
    const { data, error } = (await supabase.rpc('step_up_ok', { uid: userId, p_session: sessionOf(req) })) as RpcAnswer;
    if (error) {
      console.error('step_up_ok failed:', error);
      return true;
    }
    return data !== true;
  } catch (e) {
    console.error('step_up_ok failed:', e);
    return true;
  }
}

/** The answer that opens the code window in the workspace. */
export function stepUpResponse(cors: Record<string, string>): Response {
  return new Response(JSON.stringify({
    error: 'Confirm this change with the six-digit code we email you.',
    code: STEP_UP_REQUIRED,
  }), { status: 403, headers: { ...cors, 'Content-Type': 'application/json' } });
}
