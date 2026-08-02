'use client';
import { create } from 'zustand';
import { setToken } from '@/lib/api';
import type { AuthUser } from '@/lib/types';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  setSession: (token: string, user: AuthUser) => void;
  logout: () => void;
}

function readSession() {
  if (typeof window === 'undefined') return { token: null, user: null };
  try {
    const user = localStorage.getItem('softmeter_user');
    return { token: localStorage.getItem('softmeter_token'), user: user ? (JSON.parse(user) as AuthUser) : null };
  } catch {
    return { token: null, user: null };
  }
}

const initial = readSession();

export const useAuth = create<AuthState>((set) => ({
  token: initial.token,
  user: initial.user,
  setSession: (token, user) => {
    setToken(token);
    localStorage.setItem('softmeter_user', JSON.stringify(user));
    set({ token, user });
  },
  logout: () => {
    setToken(null);
    localStorage.removeItem('softmeter_user');
    set({ token: null, user: null });
  },
}));
