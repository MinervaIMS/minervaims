import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { changesFromRows } from '@/lib/access/role-access';
import type { AccessChanges } from '@/lib/access/matrix';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

import type { AppRole, OrgDivision } from '@/lib/roles';
import { isAllowedBocconiEmail, DOMAIN_REJECTED_MESSAGE } from '@/lib/bocconi-email';
import { sameSession } from '@/lib/session-identity';

interface Profile {
  id: string;
  email: string;
  full_name: string | null;
}

interface UserRole {
  id: string;
  user_id: string;
  role: AppRole;
  division?: OrgDivision | null;
  assigned_at: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  roles: UserRole[];
  /** True once the user's roles have been fetched at least once (prevents
      redirecting a freshly-signed-in candidate before their role loads). */
  rolesLoaded: boolean;
  /** The President's changes to Role Permissions that concern this
      account's roles (Step 124), applied by useAccess. Empty when none, or
      when they could not be read: the code's table then decides alone. */
  accessChanges: AccessChanges;
  memberPhotoUrl: string | null;
  /** The member's first name and surname as the register holds them
      (Step 108), or null when the account has no member record. */
  memberName: string | null;
  isLoading: boolean;
  isAdmin: boolean;
  isSessionExpired: boolean;
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Safe fallback used during Fast Refresh/HMR transient states so a hot reload
 *  of a consumer does not crash the whole tree before the provider remounts. */
const authContextFallback: AuthContextType = {
  user: null,
  session: null,
  profile: null,
  roles: [],
  rolesLoaded: false,
  accessChanges: {},
  memberPhotoUrl: null,
  memberName: null,
  isLoading: true,
  isAdmin: false,
  isSessionExpired: false,
  signIn: async () => ({ error: null }),
  signUp: async () => ({ error: null }),
  signOut: async () => {},
  refreshProfile: async () => {},
  refreshSession: async () => false,
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    if (import.meta.env.DEV) {
      return authContextFallback;
    }
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [rolesLoaded, setRolesLoaded] = useState(false);
  const [accessChanges, setAccessChanges] = useState<AccessChanges>({});
  const accessReadAt = useRef(0);
  // Step 126: the session the workspace holds, kept as the same object for
  // as long as it is the same account with the same token. Supabase hands
  // back a new object for the same session (at start, from another tab,
  // when the tab comes back), and every page that reads its data per
  // session reloaded each time: Past Rounds most visibly.
  const sessionRef = useRef<Session | null>(null);
  const adoptSession = useCallback((next: Session | null): boolean => {
    const prev = sessionRef.current;
    if (sameSession(prev, next)) return false;
    sessionRef.current = next;
    setSession(next);
    setUser(next?.user ?? null);
    return true;
  }, []);
  const [memberPhotoUrl, setMemberPhotoUrl] = useState<string | null>(null);
  const [memberName, setMemberName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const { toast } = useToast();

  const isAdmin = user?.email === 'as.minerva@unibocconi.it' || roles.some(r => r.role === 'admin' || r.role === 'president');

  const fetchProfile = async (userId: string) => {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    
    setProfile(profileData);
  };

  // Step 124: the President's changes to Role Permissions for this
  // account's roles, read with the roles so the menu is right from its
  // first frame. Never throws: if they cannot be read (or the database does
  // not have them yet), the code's table decides alone, as before.
  const fetchAccessChanges = async (): Promise<AccessChanges> => {
    try {
      const rpc = supabase.rpc as unknown as (fn: string) => PromiseLike<{ data: unknown; error: unknown }>;
      const { data, error } = await rpc('my_role_access');
      accessReadAt.current = Date.now();
      if (error || !Array.isArray(data)) return {};
      return changesFromRows(data as { role: string; resource: string; level: string }[]);
    } catch {
      return {};
    }
  };

  const fetchRoles = async (userId: string) => {
    const [{ data: rolesData }, changes] = await Promise.all([
      supabase
        .from('user_roles')
        .select('*')
        .eq('user_id', userId),
      fetchAccessChanges(),
    ]);

    // `division` is added by the Phase 0 migration; cast until the generated
    // Supabase types are regenerated to include it.
    setRoles((rolesData as unknown as UserRole[]) || []);
    setAccessChanges(changes);
    setRolesLoaded(true);
  };

  // The member's photo (used as the account avatar across the site). `members`
  // is added by the Phase 0 migration; cast until the types are regenerated.
  const fetchMemberPhoto = async (userId: string) => {
    try {
      const client = supabase as unknown as {
        from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: { photo_url: string | null; first_name?: string | null; surname?: string | null } | null }> } } };
      };
      const { data } = await client.from('members').select('photo_url, first_name, surname').eq('user_id', userId).maybeSingle();
      setMemberPhotoUrl(data?.photo_url ?? null);
      const name = `${data?.first_name ?? ''} ${data?.surname ?? ''}`.replace(/\s+/g, ' ').trim();
      setMemberName(name || null);
    } catch {
      setMemberPhotoUrl(null);
      setMemberName(null);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await Promise.all([fetchProfile(user.id), fetchRoles(user.id), fetchMemberPhoto(user.id)]);
    }
  };

  // Manual session refresh function
  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data.session) {
        console.error('Failed to refresh session:', error);
        setIsSessionExpired(true);
        return false;
      }
      adoptSession(data.session);
      setIsSessionExpired(false);
      return true;
    } catch (error) {
      console.error('Session refresh error:', error);
      setIsSessionExpired(true);
      return false;
    }
  }, [adoptSession]);

  // Check if session is about to expire and refresh proactively
  const checkAndRefreshSession = useCallback(async () => {
    if (!session?.expires_at) return;
    
    const expiresAt = session.expires_at * 1000; // Convert to milliseconds
    const now = Date.now();
    const timeUntilExpiry = expiresAt - now;
    
    // Refresh if less than 5 minutes until expiry
    if (timeUntilExpiry < 5 * 60 * 1000 && timeUntilExpiry > 0) {
      console.log('Session expiring soon, refreshing...');
      await refreshSession();
    } else if (timeUntilExpiry <= 0) {
      console.log('Session has expired');
      setIsSessionExpired(true);
      toast({
        title: "Session Expired",
        description: "Your session has expired. Please log in again.",
        variant: "destructive",
      });
    }
  }, [session, refreshSession, toast]);

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, currentSession) => {
        console.log('Auth state change:', event);
        
        if (event === 'SIGNED_OUT') {
          adoptSession(null);
          setProfile(null);
          setRoles([]);
          setRolesLoaded(false);
          setAccessChanges({});
          setMemberPhotoUrl(null);
          setMemberName(null);
          setIsSessionExpired(false);
          return;
        }

        if (event === 'TOKEN_REFRESHED') {
          console.log('Token refreshed successfully');
          setIsSessionExpired(false);
        }

        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
          // The same account with the same token: nothing changed, so
          // nothing is reloaded (Step 126).
          const changed = adoptSession(currentSession);
          setIsSessionExpired(false);

          // Defer Supabase calls with setTimeout
          if (changed && currentSession?.user) {
            setTimeout(() => {
              fetchProfile(currentSession.user.id);
              fetchRoles(currentSession.user.id);
              fetchMemberPhoto(currentSession.user.id);
            }, 0);
          }
        }
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session: existingSession }, error }) => {
      if (error) {
        console.error('Error getting session:', error);
        setIsSessionExpired(true);
        setIsLoading(false);
        return;
      }

      adoptSession(existingSession);
      
      if (existingSession?.user) {
        Promise.all([
          fetchProfile(existingSession.user.id),
          fetchRoles(existingSession.user.id),
          fetchMemberPhoto(existingSession.user.id)
        ]).finally(() => setIsLoading(false));
      } else {
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [adoptSession]);

  // Set up periodic session check (every 1 minute)
  useEffect(() => {
    if (!session) return;

    const intervalId = setInterval(() => {
      checkAndRefreshSession();
    }, 60 * 1000); // Check every minute

    // Also check immediately
    checkAndRefreshSession();

    return () => clearInterval(intervalId);
  }, [session, checkAndRefreshSession]);

  const signIn = async (email: string, password: string, rememberMe = false) => {
    setIsSessionExpired(false);
    
    // Store remember me preference
    if (rememberMe) {
      localStorage.setItem('mims_remember_me', 'true');
    } else {
      localStorage.removeItem('mims_remember_me');
    }
    
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error };
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    // =====================================================================
    // NOTHING IS CREATED FOR AN ADDRESS THE ASSOCIATION DOES NOT ACCEPT.
    // ---------------------------------------------------------------------
    // The sign-up form checks this too, and says it better: it puts the
    // reason under the field while the address is still being typed. This
    // is the last line in the browser, so that a future caller of
    // `signUp` cannot send a confirmation email to a private address by
    // forgetting to ask first.
    //
    // It returns the same shape as a failed `supabase.auth.signUp`, so
    // every caller handles it through the path it already has.
    // =====================================================================
    if (!isAllowedBocconiEmail(email)) {
      return { error: new Error(DOMAIN_REJECTED_MESSAGE) };
    }

    const redirectUrl = `${window.location.origin}/`;
    
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          full_name: fullName,
        },
      },
    });
    return { error };
  };

  const signOut = async () => {
    // Clear our own auth state FIRST, synchronously, so the UI logs the user
    // out instantly regardless of network latency. The previous implementation
    // awaited supabase.auth.signOut() with its default 'global' scope, which
    // performs a server-side revocation round-trip BEFORE clearing local
    // storage; that network wait is what made the Log Out button feel slow or
    // unresponsive on poor connections.
    adoptSession(null);
    setProfile(null);
    setRoles([]);
    setRolesLoaded(false);
    setAccessChanges({});
    setMemberPhotoUrl(null);
    setMemberName(null);
    setIsSessionExpired(false);

    // Clear the persisted session locally. 'local' scope skips the network
    // revocation, so it is fast, works offline, and cannot hang. Any failure is
    // non-fatal because the in-memory state above is already cleared.
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      console.error('Sign-out error (ignored: local session already cleared):', e);
    }
  };

  // Step 124: a change to Role Permissions reaches an open workspace when
  // its tab comes back into view (at most every two minutes), as well as
  // at the next sign-in or page load.
  useEffect(() => {
    if (!user) return undefined;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || Date.now() - accessReadAt.current < 120_000) return;
      void fetchAccessChanges().then((changes) => setAccessChanges((prev) => (JSON.stringify(prev) === JSON.stringify(changes) ? prev : changes)));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        roles,
        rolesLoaded,
        accessChanges,
        memberPhotoUrl,
        memberName,
        isLoading,
        isAdmin,
        isSessionExpired,
        signIn,
        signUp,
        signOut,
        refreshProfile,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
