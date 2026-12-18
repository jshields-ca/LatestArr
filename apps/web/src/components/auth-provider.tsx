import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { type AuthUser, getCurrentUser, login as apiLogin, logout as apiLogout } from "@/lib/api";
import { setDatePreferences } from "@/lib/dates";
import { hasRole, type Role } from "@/lib/roles";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUserState] = useState<AuthUser | null>(null);

  // Dates are written in the person's chosen time zone and clock (#496),
  // set before anything renders with the new user.
  const setUser = useCallback((next: AuthUser | null) => {
    setDatePreferences(next?.preferences);
    setUserState(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { user: currentUser } = await getCurrentUser();
      setUser(currentUser);
      setStatus("authenticated");
    } catch {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, [setUser]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const { user: loggedInUser } = await apiLogin(email, password);
    setUser(loggedInUser);
    setStatus("authenticated");
    return loggedInUser;
  }, [setUser]);

  const logout = useCallback(async () => {
    await apiLogout();
    setUser(null);
    setStatus("unauthenticated");
  }, [setUser]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, login, logout, refresh }),
    [status, user, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// For components that only use the signed-in user as a convenience (e.g. a
// prefilled email) and should still render without an AuthProvider.
export function useOptionalAuth() {
  return useContext(AuthContext);
}

/**
 * Whether the signed-in user has at least `role`, for hiding what they
 * can't use. Outside an AuthProvider (a page rendered on its own in a
 * test) everything shows; the server is what enforces roles.
 */
export function useHasRole(role: Role): boolean {
  const context = useContext(AuthContext);
  if (!context) return true;
  return hasRole(context.user?.role, role);
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
