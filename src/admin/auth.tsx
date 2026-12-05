import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Permission, Role } from '../../shared/types';
import { ApiError, get, post, setUnauthorizedHandler } from './api';

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  permissions: Permission[];
}

interface AuthValue {
  user: AdminUser | null;
  /** True until the first /me check finishes. */
  checking: boolean;
  /** Set when the session ended on its own (expired or revoked), to explain the sign-in screen. */
  expired: boolean;
  can: (permission: Permission) => boolean;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    get<{ user: AdminUser }>('/auth/me')
      .then((data) => setUser(data.user))
      .catch((error) => {
        if (!(error instanceof ApiError) || error.status !== 401) console.error(error);
      })
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser((current) => {
        if (current) setExpired(true);
        return null;
      });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string, remember: boolean) => {
    const data = await post<{ user: AdminUser }>('/auth/login', { email, password, remember });
    setExpired(false);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await post('/auth/logout');
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      checking,
      expired,
      can: (permission) => !!user?.permissions.includes(permission),
      login,
      logout,
    }),
    [user, checking, expired, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
