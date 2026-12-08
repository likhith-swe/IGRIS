import { create } from 'zustand';
import { API_BASE_URL } from '../lib/api';

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  setAuth: (user: AuthUser, accessToken: string) => void;
  clearAuth: () => void;
}

/**
 * Auth Store:
 * Never persists accessToken or refreshToken to localStorage.
 * Refresh tokens are managed server-side via httpOnly cookies & tokenStore revocation.
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,
  setAuth: (user, accessToken) => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('igris_user', JSON.stringify(user));
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
    }
    set({ user, accessToken, isAuthenticated: true });
  },
  clearAuth: () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('igris_user');
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      }).catch(() => undefined);
    }
    set({ user: null, accessToken: null, isAuthenticated: false });
  },
}));

export const hydrateAuth = async () => {
  if (typeof window === 'undefined') return;

  const userStr = sessionStorage.getItem('igris_user');
  if (!userStr) return;

  try {
    const user = JSON.parse(userStr) as AuthUser;
    // Restore short-lived in-memory access token via httpOnly refresh cookie
    const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      const data = (await res.json()) as { accessToken?: string };
      if (data.accessToken) {
        useAuthStore.setState({ user, accessToken: data.accessToken, isAuthenticated: true });
        return;
      }
    }
  } catch {
    // Session expired or backend offline
  }
  sessionStorage.removeItem('igris_user');
};
