import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { signInWithGoogle } from './firebase';
import { connectSocket, disconnectSocket } from './socket';
import type { SessionInfo, User } from './types';

interface RegisterInput {
  username: string;
  email: string;
  phone?: string;
  password: string;
  displayName: string;
}

interface VerificationResult {
  sent: boolean;
  destination: string;
  channel: 'email' | 'phone';
  expiresAt: number;
  devCode?: string;
  previewUrl?: string;
  demo?: boolean;
}

interface SessionValue {
  user: User | null;
  session: SessionInfo | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<User>;
  googleSignIn: () => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  patchUser: (patch: Partial<Pick<User, 'displayName' | 'bio' | 'city' | 'targetBand' | 'examDate' | 'avatarUrl' | 'email' | 'phone'>>) => Promise<User>;
  requestVerification: (channel: 'email' | 'phone') => Promise<VerificationResult>;
  confirmVerification: (channel: 'email' | 'phone', code: string) => Promise<User>;
  markVerified: (channel: 'email' | 'phone') => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get<SessionInfo>('/api/auth/session');
      if (!data.user) {
        setSession(null);
        setUser(null);
        disconnectSocket();
        return;
      }
      setSession(data);
      setUser(data.user);
      connectSocket();
    } catch {
      setSession(null);
      setUser(null);
      disconnectSocket();
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setSession(null);
      disconnectSocket();
    };
    window.addEventListener('ielts:unauthorized', onUnauthorized);
    return () => window.removeEventListener('ielts:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const data = await api.post<{ user: User }>('/api/auth/login', { identifier, password });
    setUser(data.user);
    connectSocket();
    await refresh();
    return data.user;
  }, [refresh]);

  const googleSignIn = useCallback(async () => {
    const identity = await signInWithGoogle();
    if (!identity) {
      // The WebView is navigating to Google; the /auth/google/return page
      // finishes the session. Keep the button busy until the page unloads.
      return new Promise<User>(() => undefined);
    }
    const data = await api.post<{ user: User }>('/api/auth/google', { idToken: identity.idToken });
    setUser(data.user);
    connectSocket();
    await refresh();
    return data.user;
  }, [refresh]);

  const register = useCallback(async (input: RegisterInput) => {
    const data = await api.post<{ user: User }>('/api/auth/register', input);
    setUser(data.user);
    connectSocket();
    await refresh();
    return data.user;
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout');
    } finally {
      setUser(null);
      setSession(null);
      disconnectSocket();
    }
  }, []);

  const patchUser = useCallback<SessionValue['patchUser']>(async (patch) => {
    const data = await api.patch<{ user: User }>('/api/users/me', patch);
    setUser(data.user);
    setSession((current) => (current ? { ...current, user: data.user } : current));
    return data.user;
  }, []);

  const requestVerification = useCallback((channel: 'email' | 'phone') =>
    api.post<VerificationResult>('/api/auth/verify/request', { channel }), []);

  const confirmVerification = useCallback(async (channel: 'email' | 'phone', code: string) => {
    const data = await api.post<{ user: User }>('/api/auth/verify/confirm', { channel, code });
    setUser(data.user);
    setSession((current) => (current ? { ...current, user: data.user } : current));
    return data.user;
  }, []);

  const markVerified = useCallback((channel: 'email' | 'phone') => {
    setUser((current) => {
      if (!current) return current;
      return channel === 'email'
        ? { ...current, emailVerified: true }
        : { ...current, phoneVerified: true };
    });
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ user, session, loading, login, googleSignIn, register, logout, refresh, patchUser, requestVerification, confirmVerification, markVerified }),
    [user, session, loading, login, googleSignIn, register, logout, refresh, patchUser, requestVerification, confirmVerification, markVerified],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider');
  return context;
}
