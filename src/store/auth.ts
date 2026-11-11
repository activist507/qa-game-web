import { create } from 'zustand';
import { api, getToken, setToken, setUnauthorizedHandler } from '../lib/api';
import { proveOwnership } from '../lib/wallet';
import type { Wallet } from '@wallet-standard/base';
import type { User } from '../lib/types';
import { useGame } from './game';

interface AuthStore {
  status: 'loading' | 'in' | 'out';
  user: User | null;
  /** True once a wallet is connected. Guests can play solo only. */
  hasWallet: () => boolean;
  init: () => Promise<void>;
  connectWallet: (wallet: Wallet) => Promise<void>;
  disconnect: () => Promise<void>;
  refresh: () => Promise<void>;
  clear: () => void;
}

async function startGuest(): Promise<User> {
  const res = await api.guest();
  setToken(res.token);
  return res.user;
}

export const useAuth = create<AuthStore>((set, get) => ({
  status: 'loading',
  user: null,

  hasWallet: () => !!get().user && !get().user!.is_guest,

  // No sign-up: everyone starts as a guest who can play solo straight away.
  init: async () => {
    try {
      if (getToken()) {
        try {
          const { data } = await api.me();
          return set({ status: 'in', user: data });
        } catch {
          setToken(null);
        }
      }
      set({ status: 'in', user: await startGuest() });
    } catch {
      set({ status: 'out', user: null });
    }
  },

  connectWallet: async (wallet) => {
    const proof = await proveOwnership(wallet);
    // The guest token (if any) rides along, so solo progress follows the player to their wallet.
    const res = await api.walletVerify(proof);
    setToken(res.token);
    set({ status: 'in', user: res.user });
  },

  disconnect: async () => {
    try {
      await api.logout();
    } catch {
      /* the token is dropped locally either way */
    }
    // Straight to a fresh guest, without a moment of "signed out" that would bounce the page.
    setToken(null);
    useGame.getState().reset();
    try {
      set({ status: 'in', user: await startGuest() });
    } catch {
      get().clear();
    }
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

// A 401 means the token is no longer good: start over as a guest.
setUnauthorizedHandler(() => {
  useAuth.getState().clear();
  useAuth.getState().init();
});
