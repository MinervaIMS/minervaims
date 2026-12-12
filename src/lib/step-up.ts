// =====================================================================
// step-up.ts: two-step confirmation in the workspace (Step 128).
// ---------------------------------------------------------------------
// The President, the Vice President, the association account and anyone
// who turned it on in My Profile confirm a sensitive change (a change of
// roles or Role Permissions, an invitation, the deletion of a user, the
// erasure of an application) with a six-digit code sent to their own
// sign-in address. The approval lasts two hours on that sign-in.
//
// The server decides (the `step-up` function and public.step_up_ok): a
// function that needs the code answers `{ code: 'step_up_required' }`,
// Role Permissions raises STEP_UP_REQUIRED. `invokeFunction` (errors.ts)
// and the Role Permissions page then ask `requestStepUp()`, which opens
// the code window (StepUpHost, mounted once in the workspace) and repeats
// the request once the code is confirmed. Nothing is kept in the browser:
// the approval is the server's.
// =====================================================================
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

/** What a function answers when the change needs the code. */
export const STEP_UP_REQUIRED = 'step_up_required';

/** How long an approval lasts, in hours (the server's STEP_UP_GRANT_MINUTES). */
export const STEP_UP_HOURS = 2;

export interface StepUpStatus {
  /** Asked of this account (by its role, or because it turned it on). */
  required: boolean;
  /** Asked by the role itself: it cannot be turned off. */
  by_role: boolean;
  opted_in: boolean;
  /** Until when the current sign-in needs no code, or null. */
  approved_until: string | null;
  /** The address the code goes to, shown as a hint (a***@example.org). */
  sent_to: string;
}

/** Is this error the server asking for the code? */
export function isStepUpError(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  return !!e && (e.code === STEP_UP_REQUIRED || (typeof e.message === 'string' && /STEP_UP_REQUIRED/.test(e.message)));
}

type Asker = () => Promise<boolean>;
let asker: Asker | null = null;
let pending: Promise<boolean> | null = null;

/** The code window registers itself here (StepUpHost). */
export function setStepUpAsker(fn: Asker | null): void {
  asker = fn;
}

/**
 * Ask the person for the code. Resolves true once it is confirmed, false
 * when they close the window (or no window is mounted). Two requests at
 * once share one window.
 */
export function requestStepUp(): Promise<boolean> {
  if (!asker) return Promise.resolve(false);
  if (!pending) {
    pending = asker().finally(() => { pending = null; });
  }
  return pending;
}

// The `step-up` function's own calls go straight to the client, so a
// refusal here never asks for a code to ask for a code.
async function call<T>(session: Session | null, body: Record<string, unknown>): Promise<T> {
  const headers = session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined;
  const { data, error } = await supabase.functions.invoke('step-up', { body, headers });
  if (error) {
    let message = 'Something went wrong. Please try again.';
    try {
      const res = (error as { context?: Response }).context;
      const parsed = res && typeof res.clone === 'function' ? await res.clone().json() : null;
      if (parsed && typeof parsed.error === 'string') message = parsed.error;
    } catch { /* the default sentence stands */ }
    throw new Error(message);
  }
  const soft = (data as { error?: unknown } | null)?.error;
  if (typeof soft === 'string' && soft) throw new Error(soft);
  return data as T;
}

export const stepUpStatus = (session: Session | null) => call<StepUpStatus>(session, { action: 'status' });
export const sendStepUpCode = (session: Session | null) =>
  call<{ sent: boolean; sent_to: string; expires_at: string }>(session, { action: 'send' });
export const verifyStepUpCode = (session: Session | null, code: string) =>
  call<{ approved: boolean; approved_until: string }>(session, { action: 'verify', code });
export const enableTwoStep = (session: Session | null, code: string) =>
  call<{ ok: boolean; opted_in: boolean }>(session, { action: 'enable', code });
export const disableTwoStep = (session: Session | null, code: string) =>
  call<{ ok: boolean; opted_in: boolean }>(session, { action: 'disable', code });

/** Six digits, nothing else. */
export function cleanCode(raw: string): string {
  return raw.replace(/\D+/g, '').slice(0, 6);
}
