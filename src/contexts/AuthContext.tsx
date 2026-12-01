import { createContext, useContext, useEffect, useState, useMemo, ReactNode, useCallback, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useAppVersionCheck } from '@/hooks/useAppVersionCheck';
import { installerRenouvellementAuRetour } from "@/lib/sessionExpiree";

interface Profile {
  full_name: string | null;
  email: string | null;
  role: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  profile: Profile | null;
  /** true seulement si la session locale a réellement été fermée. */
  signOut: () => Promise<boolean>;
  signOutLocalVerifie: () => Promise<{ ok: boolean; detail?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const withTimeout = async <T,>(operation: PromiseLike<T> | T, ms: number): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('timeout')), ms);
  });

  try {
    return await Promise.race<T>([Promise.resolve(operation), timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

const isInvalidRefreshTokenError = (error: unknown) => {
  if (!error || typeof error !== 'object') return false;
  const maybeError = error as { code?: string; message?: string };
  return (
    maybeError.code === 'refresh_token_not_found' ||
    maybeError.message?.toLowerCase().includes('invalid refresh token') ||
    maybeError.message?.toLowerCase().includes('refresh token not found')
  );
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const lastProfileUserIdRef = useRef<string | null>(null);
  const manualSignOutRef = useRef(false);
  const authInitializedRef = useRef(false);
  const pendingSessionRef = useRef<Session | null | undefined>(undefined);
  const sessionRef = useRef<Session | null>(null);
  const recoveryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchProfile = useCallback(async (userId: string, retryCount = 0) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, email, role')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) {
        console.error('Failed to fetch profile:', error.message);
        if (retryCount < 1) {
          setTimeout(() => void fetchProfile(userId, retryCount + 1), 2000);
          return;
        }
      }
      setProfile(data);
    } catch (err) {
      console.error('Profile fetch exception:', err);
      if (retryCount < 1) {
        setTimeout(() => void fetchProfile(userId, retryCount + 1), 2000);
      }
    }
  }, []);

  const clearAuthState = useCallback(() => {
    sessionRef.current = null;
    setUser(null);
    setSession(null);
    setProfile(null);
    lastProfileUserIdRef.current = null;
  }, []);

  const applySession = useCallback((nextSession: Session | null) => {
    sessionRef.current = nextSession;

    setSession(prev => {
      // Skip update if it's just a token refresh for the same user.
      // This prevents re-rendering the entire component tree (including active exams)
      // every 10 minutes when useSessionKeepAlive refreshes the token.
      if (prev && nextSession && prev.user?.id === nextSession.user?.id) return prev;
      return nextSession;
    });

    setUser(prev => {
      const newId = nextSession?.user?.id ?? null;
      const prevId = prev?.id ?? null;
      if (newId === prevId) return prev;
      return nextSession?.user ?? null;
    });

    const currentUserId = nextSession?.user?.id ?? null;
    if (!currentUserId) {
      setProfile(null);
      lastProfileUserIdRef.current = null;
      return;
    }

    if (lastProfileUserIdRef.current !== currentUserId) {
      lastProfileUserIdRef.current = currentUserId;
      setTimeout(() => {
        void fetchProfile(currentUserId);
      }, 0);
    }
  }, [fetchProfile]);

  useEffect(() => {
    installerRenouvellementAuRetour();
    let isActive = true;

    const recoverSessionBeforeClearing = (delayMs = 1200, attempt = 1) => {
      const hadVisibleSession = !!sessionRef.current?.user;
      // CRITICAL: never flip loading while a session is visible (quiz in progress).
      // Flipping loading=true would unmount ModuleDetailView and lose scroll/state.
      if (!hadVisibleSession) setLoading(true);

      if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
      recoveryTimerRef.current = setTimeout(() => {
        if (!isActive) return;
        // Longer timeout (15s) to absorb Android battery-saver / Doze network throttling.
        void withTimeout(supabase.auth.getSession(), 15000)
          .then(({ data: { session: recoveredSession } }) => {
            if (!isActive) return;
            if (recoveredSession?.user) {
              applySession(recoveredSession);
              if (!hadVisibleSession) setLoading(false);
              return;
            }

            // Pendant les quiz, une actualisation de token peut émettre SIGNED_OUT
            // brièvement même si la session revient juste après. Ne jamais démonter
            // l'espace apprenant sur ce faux négatif, sinon l'élève perd son quiz.
            if (hadVisibleSession && attempt < 15) {
              recoverSessionBeforeClearing(2000, attempt + 1);
              return;
            }

            if (!hadVisibleSession) {
              clearAuthState();
              setLoading(false);
            }
          })
          .catch(async (error) => {
            if (!isActive) return;
            if (isInvalidRefreshTokenError(error)) {
              if (!hadVisibleSession) setLoading(false);
              return;
            }
            // Network error / timeout: keep retrying as long as a session is visible.
            // Do NOT clear auth state — it would unmount the active quiz.
            if (hadVisibleSession && attempt < 15) {
              recoverSessionBeforeClearing(2500, attempt + 1);
              return;
            }
            if (!hadVisibleSession) {
              clearAuthState();
              setLoading(false);
            }
          });
      }, delayMs);
    };


    const handleResolvedAuthState = (event: string, nextSession: Session | null) => {
      if (nextSession?.user) {
        manualSignOutRef.current = false;
        applySession(nextSession);
        setLoading(false);
        return;
      }

      if (event === 'SIGNED_OUT' && !manualSignOutRef.current) {
        recoverSessionBeforeClearing();
        return;
      }

      if ((event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') && !nextSession?.user && sessionRef.current?.user) {
        recoverSessionBeforeClearing();
        return;
      }

      manualSignOutRef.current = false;
      clearAuthState();
      setLoading(false);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isActive) return;

      if (!authInitializedRef.current) {
        pendingSessionRef.current = nextSession;
        return;
      }

      handleResolvedAuthState(event, nextSession);
    });

    withTimeout(supabase.auth.getSession(), 6000).then(({ data: { session: initialSession } }) => {
      if (!isActive) return;

      authInitializedRef.current = true;
      const restoredSession = pendingSessionRef.current?.user ? pendingSessionRef.current : initialSession;
      pendingSessionRef.current = undefined;
      applySession(restoredSession ?? null);
      setLoading(false);
    }).catch(async (error) => {
      if (!isActive) return;
      if (isInvalidRefreshTokenError(error)) {
        authInitializedRef.current = true;
        pendingSessionRef.current = undefined;
        setLoading(false);
        return;
      }
      authInitializedRef.current = true;
      pendingSessionRef.current = undefined;
      clearAuthState();
      setLoading(false);
    });

    return () => {
      isActive = false;
      authInitializedRef.current = false;
      pendingSessionRef.current = undefined;
      if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
      subscription.unsubscribe();
    };
  }, [applySession, clearAuthState]);

  // Fermeture locale vérifiée (cet appareil seulement, scope "local").
  // auth-js renvoie une erreur réseau de /logout APRÈS avoir déjà retiré la
  // session locale : l'erreur seule ne prouve donc pas que la session reste.
  // Le succès est décidé par relecture du stockage (getSession), jamais supposé.
  const signOutLocalVerifie = useCallback(async (): Promise<{ ok: boolean; detail?: string }> => {
    manualSignOutRef.current = true;
    const details: string[] = [];
    const tenter = async () => {
      try {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) details.push(`signOut: ${error.name ?? "Erreur"} ${error.message ?? ""}`.trim());
      } catch (e) { details.push(`signOut: ${e instanceof Error ? e.message : String(e)}`); }
    };
    const sessionRestante = async (): Promise<boolean | string> => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) return `lecture session: ${error.message}`;
        return !!data.session;
      } catch (e) { return `lecture session: ${e instanceof Error ? e.message : String(e)}`; }
    };
    await tenter();
    let reste = await sessionRestante();
    if (reste !== false) {
      // Repli local unique, même méthode supportée (fonctionne aussi avec le stockage d'aperçu).
      if (typeof reste === "string") details.push(reste);
      await tenter();
      reste = await sessionRestante();
    }
    if (reste === false) {
      if (details.length) console.warn("[auth] Fermeture serveur non confirmée, session locale bien retirée :", details.join(" | "));
      clearAuthState();
      return { ok: true };
    }
    if (typeof reste === "string") details.push(reste);
    else details.push("une session restaurable est toujours présente sur cet appareil");
    manualSignOutRef.current = false;
    const detail = details.join(" | ");
    console.error("[auth] Déconnexion locale impossible :", detail);
    return { ok: false, detail };
  }, [clearAuthState]);

  const signOut = useCallback(async () => (await signOutLocalVerifie()).ok, [signOutLocalVerifie]);

  const isAdmin = profile?.role === 'admin';
  useAppVersionCheck(!!user, isAdmin);

  // Stabilize Provider value: only re-render consumers when user/loading/profile
  // actually change — NOT when session token refreshes (which happens every 10min).
  // This prevents exam pages from being remounted during token refresh.
  const contextValue = useMemo(
    () => ({ user, session, loading, profile, signOut, signOutLocalVerifie }),
    [user, session, loading, profile, signOut, signOutLocalVerifie],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
