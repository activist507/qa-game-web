import { create } from 'zustand';
import { api } from '../lib/api';
import type { CompetitionMode } from '../lib/types';

interface SettingsStore {
  /** Which competitions the lobby offers. Until it loads, both are shown. */
  mode: CompetitionMode;
  /** True when wallets and real stakes are on. False is practice mode: free games, no wallet needed. */
  walletLive: boolean;
  /** What the public pages promise. The defaults match the server's and are replaced as soon as it answers. */
  fees: { duel_percent: number; room_percent: number; tournament_percent: number };
  prizeShares: number[];
  referralPercent: number;
  load: () => Promise<void>;
}

export const useSettings = create<SettingsStore>((set) => ({
  mode: 'both',
  walletLive: true,
  fees: { duel_percent: 10, room_percent: 5, tournament_percent: 5 },
  prizeShares: [50, 30, 20],
  referralPercent: 20,
  load: async () => {
    try {
      const { data } = await api.appSettings();
      set({ mode: data.competition_mode, walletLive: data.wallet_live ?? true, fees: data.fees ?? undefined, prizeShares: data.prize_shares ?? undefined, referralPercent: data.referral_percent ?? 20 } as Partial<SettingsStore>);
    } catch {
      /* keep showing both */
    }
  },
}));
