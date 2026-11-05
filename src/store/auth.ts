import { create } from 'zustand';
import { api, getToken, setToken, setUnauthorizedHandler, type RegisterPayload } from '../lib/api';
import type { User } from '../lib/types';
import { useGame } from './game';

interface AuthStore {
  status: 'loading' | 'in' | 'out';
  user: User | null;
  init: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  clear: () => void;
}

export const useAuth = create<AuthStore>((set, get) => ({
  status: 'loading',
  user: null,

  init: async () => {
    if (!getToken()) return set({ status: 'out', user: null });
    try {
      const { data } = await api.me();
      set({ status: 'in', user: data });
    } catch {
      get().clear();
    }
  },

  login: async (email, password) => {
    const res = await api.login(email, password);
    setToken(res.token);
    set({ status: 'in', user: res.user });
  },

  register: async (payload) => {
    const res = await api.register(payload);
    setToken(res.token);
    set({ status: 'in', user: res.user });
  },

  logout: async () => {
    try {
      await api.logout();
    } catch {
      /* the token is dropped locally either way */
    }
    get().clear();
  },

  refresh: async () => {
    try {
      const { data } = await api.me();
      set({ user: data });
    } catch {
      /* a 401 is handled globally */
    }
  },

  clear: () => {
    setToken(null);
    useGame.getState().reset();
    set({ status: 'out', user: null });
  },
}));

// Any 401 from the API means the token is no longer good.
setUnauthorizedHandler(() => useAuth.getState().clear());
