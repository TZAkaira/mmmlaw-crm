import { tr } from '@/shared/copy';
import React, { createContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { storageUtils, authAPI } from '@/services/api';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';
  createdAt?: string;
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  setUser: (user: User | null) => void;
  setToken: (token: string | null) => void;
  logout: () => void;
  checkTokenValidity: () => Promise<boolean>;
  login: (user: User, token: string) => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load auth from localStorage on mount
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const storedToken = storageUtils.getToken();
        const storedUser = storageUtils.getUser();

        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(storedUser);

          // Verify token is still valid. IMPORTANT (BUG-1): only destroy the
          // session on a CONFIRMED invalid/expired token (HTTP 401/403). A
          // transient network error, aborted fetch, or server 5xx must NOT log
          // the user out — keep the optimistic session that was set above.
          try {
            await authAPI.verifyToken(storedToken);
          } catch (err: any) {
            if (err?.status === 401 || err?.status === 403) {
              storageUtils.clearAuth();
              setToken(null);
              setUser(null);
              setError(tr('Session expired. Please login again.', 'انتهت الجلسة، يرجى تسجيل الدخول مرة أخرى.'));
            }
            // else: transient/network error — retain session, try again later.
          }
        }
      } catch (err) {
        console.error('Failed to initialize auth:', err);
        setError(err instanceof Error ? err.message : tr('Failed to initialize authentication', 'تعذّر التحقق من تسجيل الدخول'));
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const logout = useCallback(() => {
    storageUtils.clearAuth();
    setToken(null);
    setUser(null);
    setError(null);
  }, []);

  const login = useCallback((user: User, token: string) => {
    storageUtils.setToken(token);
    storageUtils.setUser(user);
    setToken(token);
    setUser(user);
    setError(null);
  }, []);

  const checkTokenValidity = useCallback(async (): Promise<boolean> => {
    if (!token) return false;

    try {
      await authAPI.verifyToken(token);
      return true;
    } catch (err: any) {
      // Only log out on a confirmed invalid/expired token — not on transient
      // network/server errors (BUG-1).
      if (err?.status === 401 || err?.status === 403) {
        logout();
        return false;
      }
      return true; // assume still valid; a transient error shouldn't end the session
    }
  }, [token, logout]);

  const value: AuthContextType = {
    user,
    token,
    isLoading,
    isAuthenticated: !!token && !!user,
    error,
    setUser,
    setToken,
    logout,
    login,
    checkTokenValidity,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
