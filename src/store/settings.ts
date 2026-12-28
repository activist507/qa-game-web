import { create } from 'zustand';
import { api, getToken } from '../lib/api';
import type { CompetitionMode } from '../lib/types';

const WALLET_KEY = 'qa_wallet_live';

/** The wallet switch as last seen, so a returning visitor never sees wallet buttons flash up in practice mode. */
function cachedWalletLive(): boolean | null {
  try {
    const v = localStorage.getItem(WALLET_KEY);
    return v === null ? null : v === '1';
  } catch {
    return null;
  }
}

function cacheWalletLive(live: boolean) {
  try {
    localStorage.setItem(WALLET_KEY, live ? '1' : '0');
  } catch {
    /* storage can be blocked */
  }
}

const cached = cachedWalletLive();

interface SettingsStore {
  /** Which competitions the lobby offers. Until it loads, both are shown. */
  mode: CompetitionMode;
  /** True when wallets and real stakes are on. False is practice mode: free games, no wallet needed. */
  walletLive: boolean;
  /** True once the wallet switch is known (from the server, or remembered from the last visit). */
  walletKnown: boolean;
  /** What the public pages promise. The defaults match the server's and are replaced as soon as it answers. */
  fees: { duel_percent: number; room_percent: number; tournament_percent: number };
  prizeShares: number[];
  referralPercent: number;
  load: () => Promise<void>;
}

export const useSettings = create<SettingsStore>((set) => ({
  mode: 'both',
  walletLive: cached ?? true,
  walletKnown: cached !== null,
  fees: { duel_percent: 10, room_percent: 5, tournament_percent: 5 },
  prizeShares: [50, 30, 20],
  referralPercent: 20,
  load: async () => {
    // The settings need a session. Asking without one is a 401, which would restart the guest sign-in in progress.
    if (!getToken()) return;
    try {
      const { data } = await api.appSettings();
      const walletLive = data.wallet_live ?? true;
      cacheWalletLive(walletLive);
      set({ mode: data.competition_mode, walletLive, walletKnown: true, fees: data.fees ?? undefined, prizeShares: data.prize_shares ?? undefined, referralPercent: data.referral_percent ?? 20 } as Partial<SettingsStore>);
    } catch {
      /* keep showing both */
    }
  },
}));

/**
 * Whether anything about connecting a wallet should be on screen: buttons, panels, locks and links.
 * Hidden while the admin has wallet mode off, and until the switch is known, so practice mode never
 * flashes a "Connect wallet" button. Everything comes back as soon as the admin turns wallets on.
 */
export const useWalletUi = () => useSettings((s) => s.walletLive && s.walletKnown);
