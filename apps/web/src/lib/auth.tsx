'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from './api';
import type { Me } from './types';

interface AuthState {
  user: Me | null;
  loading: boolean;
  reload: () => Promise<Me | null>;
  login: (identifier: string, password: string) => Promise<Me | null>;
  logout: () => Promise<void>;
  can: (permission: string) => boolean;
  isStaff: boolean;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const me = await api<Me>('/auth/me');
      setUser(me);
      return me;
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 401) console.error(e);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const value = useMemo<AuthState>(() => ({
    user, loading, reload,
    login: async (identifier, password) => {
      await api('/auth/login', { body: { identifier, password } });
      return reload();
    },
    logout: async () => {
      await api('/auth/logout', { body: {} }).catch(() => undefined);
      setUser(null);
    },
    can: (p) => !!user && (user.isSuperAdmin || user.permissions.includes(p)),
    isStaff: !!user && user.roles.some((r) => r.key !== 'LEARNER'),
  }), [user, loading, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
