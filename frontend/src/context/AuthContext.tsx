import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import { User } from '../types';
import { authService } from '../services/api';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: (credential: string, requiredRole?: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  markStorySeen: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  // Only start with loading = true if there is an actual token to verify
  const [loading, setLoading] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem('auth_token'));
    } catch {
      return false;
    }
  });
  const [error, setError] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('auth_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await authService.me();
      setUser(res.data.data);
    } catch {
      setUser(null);
      localStorage.removeItem('auth_token');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<User> => {
    setError(null);
    const res = await authService.loginWithEmail(email, password);
    const { token, user: u } = res.data.data;
    if (token) localStorage.setItem('auth_token', token);
    setUser(u);
    return u;
  };

  const loginWithGoogle = async (credential: string, requiredRole?: string): Promise<User> => {
    setError(null);
    const res = await authService.loginWithGoogle(credential, requiredRole);
    const { token, user: u } = res.data.data;
    if (token) localStorage.setItem('auth_token', token);
    setUser(u);
    return u;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // Ignore network errors on logout
    }
    localStorage.removeItem('auth_token');
    setUser(null);
  };

  const markStorySeen = async () => {
    setUser((prev) => (prev ? { ...prev, has_seen_story: true } : prev));
    try {
      await authService.markStorySeen();
    } catch {
      // Ignore if offline
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, error, login, loginWithGoogle, logout, refreshUser, markStorySeen }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
