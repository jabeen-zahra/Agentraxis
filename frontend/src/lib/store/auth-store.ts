import { create } from 'zustand';
import { apiFetch, ApiError } from '@/lib/api/client';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

interface AuthState {
  user: AuthUser | null;
  status: 'idle' | 'loading' | 'authenticated' | 'unauthenticated';
  error: string | null;
  fetchMe: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: 'idle',
  error: null,

  fetchMe: async () => {
    set({ status: 'loading', error: null });
    try {
      const user = await apiFetch<AuthUser>('/api/auth/me');
      set({ user, status: 'authenticated' });
    } catch {
      set({ user: null, status: 'unauthenticated' });
    }
  },

  login: async (email: string, password: string) => {
    set({ status: 'loading', error: null });
    try {
      const user = await apiFetch<AuthUser>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      set({ user, status: 'authenticated' });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Unable to sign in.';
      set({ status: 'unauthenticated', error: message });
      throw err;
    }
  },

  signup: async (email: string, password: string, name: string) => {
    set({ status: 'loading', error: null });
    try {
      const user = await apiFetch<AuthUser>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password, name }),
      });
      set({ user, status: 'authenticated' });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Unable to create account.';
      set({ status: 'unauthenticated', error: message });
      throw err;
    }
  },

  logout: async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      set({ user: null, status: 'unauthenticated' });
    }
  },
}));
