import { useRef, type MutableRefObject } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';

/**
 * The signed-in session for a page that loads its data once (Step 126).
 *
 * A page keyed on the session object reloaded whenever Supabase handed
 * back a new one: at every token renewal, and whenever another tab of the
 * workspace renewed its own. Key the loading on `userId` instead, which
 * changes only when somebody else signs in, and make every call with
 * `sessionRef.current`, which always holds the newest token, so a call
 * made an hour after the page opened is still signed.
 */
export function useLatestSession(): { sessionRef: MutableRefObject<Session | null>; userId: string | null } {
  const { session } = useAuth();
  const sessionRef = useRef<Session | null>(session);
  sessionRef.current = session;
  return { sessionRef, userId: session?.user?.id ?? null };
}
