import type { Session } from '@supabase/supabase-js';

/**
 * The same sign-in (Step 126): the same token for the same user. Supabase
 * hands back a new session object at start (twice), at every renewal and
 * whenever another tab of the workspace signs in; AuthContext keeps the
 * object it has while this holds, so nothing keyed on it runs again.
 */
export function sameSession(
  a: Pick<Session, 'access_token' | 'user'> | null | undefined,
  b: Pick<Session, 'access_token' | 'user'> | null | undefined,
): boolean {
  return !!a && !!b && a.access_token === b.access_token && a.user?.id === b.user?.id;
}
