// =====================================================================
// rate-limit.ts: a limit per address on the forms anybody can send.
// ---------------------------------------------------------------------
// Two functions write and send for people who are not signed in:
// registering for an event and applying. Without a limit a script could
// use them to send thousands of emails in the association's name or to
// fill a register. (The Division Fit test answers visitors too, but it
// writes nothing and sends nothing, so it is not counted.) public.request_rate_check (Step 106) counts requests
// per address in a window; this file asks it.
//
// THE LIMITS ARE DELIBERATELY HIGH. A lecture hall registers from one
// university address, and a limit a real audience can reach is worse
// than none: they are set far above what people do and far below what a
// script does.
//
// IT FAILS OPEN. If the question cannot be asked (the migration is not
// in yet, the database is busy), the request goes through, exactly as it
// did before this file existed.
// =====================================================================

// Any Supabase client: only its `rpc` is used, and its answer is read as
// data and an error.
type RpcAnswer = { data: unknown; error: unknown };
type Client = { rpc: (fn: string, args: Record<string, unknown>) => unknown };

/**
 * The caller's address, as the edge saw it.
 *
 * Step 128: the address the platform writes itself comes first.
 * Cloudflare writes `cf-connecting-ip` over anything the caller sent, and
 * the gateway `x-real-ip`; the first value of `x-forwarded-for` is only
 * the last resort, because a proxy adds the real address AFTER whatever
 * the caller put there, so a script could choose it.
 */
export function callerAddress(req: Request): string {
  const direct = (req.headers.get('cf-connecting-ip') ?? '').trim() || (req.headers.get('x-real-ip') ?? '').trim();
  const raw = direct || (req.headers.get('x-forwarded-for') ?? '').split(',')[0];
  return raw.trim().slice(0, 64) || 'unknown';
}

/** How many times one address's limit the whole form takes in the same window. */
export const FORM_CEILING = 10;

async function allowed(supabase: Client, bucket: string, key: string, limit: number, windowSeconds: number): Promise<boolean> {
  try {
    const { data, error } = (await supabase.rpc('request_rate_check', {
      p_bucket: bucket, p_key: key, p_limit: limit, p_window_seconds: windowSeconds,
    })) as RpcAnswer;
    if (error) return true;
    return data !== false;
  } catch {
    return true;
  }
}

/**
 * Is this address over the limit for this form, or the form over its
 * ceiling? Never true on an error.
 *
 * Step 128: besides each address's own limit, the whole form takes at
 * most FORM_CEILING times as many in the same window, a ceiling no forged
 * address escapes.
 */
export async function overLimit(
  supabase: Client, req: Request, bucket: string, limit: number, windowSeconds: number,
): Promise<boolean> {
  if (!(await allowed(supabase, bucket, callerAddress(req), limit, windowSeconds))) return true;
  return !(await allowed(supabase, `${bucket}:all`, 'all', limit * FORM_CEILING, windowSeconds));
}

/** The answer an address over the limit gets. */
export const TOO_MANY = 'Too many requests from this network in a short time. Please wait a few minutes and try again.';
