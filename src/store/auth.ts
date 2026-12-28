import { create } from 'zustand';
import { ApiError, api, getToken, setToken, setUnauthorizedHandler } from '../lib/api';
import { proveOwnership, type WalletProof } from '../lib/wallet';
import type { Wallet } from '@wallet-standard/base';
import type { User } from '../lib/types';
import { useGame } from './game';

interface AuthStore {
  /** 'offline' means the server could not be reached but the saved sign-in is kept. */
  status: 'loading' | 'in' | 'out' | 'offline';
  user: User | null;
  /** True once a wallet is connected. Guests can play solo only. */
  hasWallet: () => boolean;
  init: () => Promise<void>;
  connectWallet: (wallet: Wallet) => Promise<void>;
  connectWithProof: (proof: WalletProof) => Promise<void>;
  disconnect: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Changes the name other players see. Throws an ApiError the form can show. */
  rename: (username: string) => Promise<void>;
  clear: () => void;
}

async function startGuest(): Promise<User> {
  const res = await api.guest();
  setToken(res.token);
  return res.user;
}

let initRun: Promise<void> | null = null;

/**
 * A saved token is only thrown away when the server says it is no longer valid (401).
 * A slow or sleeping server, or a dropped connection, must never sign a wallet player out:
 * show an offline screen after a few seconds, and keep retrying in the background.
 */
async function runInit(set: (s: Partial<AuthStore>) => void): Promise<void> {
  try {
    if (getToken()) {
      const delays = [0, 1500, 3000, 5000, 8000, 12000, 20000, 30000, 30000];
      for (let i = 0; i < delays.length; i++) {
        if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
        if (!getToken()) break; // the 401 handler already dropped it
        try {
          const { data } = await api.me();
          return set({ status: 'in', user: data });
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) {
            setToken(null);
            break;
          }
        }
        if (i >= 2) set({ status: 'offline', user: null });
      }
      // Still unreachable after retrying: stay signed in; the next visit, focus or tap tries again.
      if (getToken()) return set({ status: 'offline', user: null });
    }
    set({ status: 'in', user: await startGuest() });
  } catch {
    set({ status: 'out', user: null });
  }
}

export const useAuth = create<AuthStore>((set, get) => ({
  status: 'loading',
  user: null,

  hasWallet: () => !!get().user && !get().user!.is_guest,

  // No sign-up: everyone starts as a guest who can play solo straight away.
  init: () => (initRun ??= runInit(set).finally(() => (initRun = null))),

  connectWallet: async (wallet) => {
    await get().connectWithProof(await proveOwnership(wallet));
  },

  connectWithProof: async (proof) => {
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

  rename: async (username) => {
    const { data } = await api.rename(username);
    set({ user: data });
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
