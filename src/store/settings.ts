import { create } from 'zustand';
import { api } from '../lib/api';
import type { CompetitionMode } from '../lib/types';

interface SettingsStore {
  /** Which competitions the lobby offers. Until it loads, both are shown. */
  mode: CompetitionMode;
  /** What the public pages promise. The defaults match the server's and are replaced as soon as it answers. */
  fees: { duel_percent: number; room_percent: number; tournament_percent: number };
  prizeShares: number[];
  referralPercent: number;
  load: () => Promise<void>;
}

export const useSettings = create<SettingsStore>((set) => ({
  mode: 'both',
  fees: { duel_percent: 10, room_percent: 5, tournament_percent: 5 },
  prizeShares: [50, 30, 20],
  referralPercent: 20,
  load: async () => {
    try {
      const { data } = await api.appSettings();
      set({ mode: data.competition_mode, fees: data.fees ?? undefined, prizeShares: data.prize_shares ?? undefined, referralPercent: data.referral_percent ?? 20 } as Partial<SettingsStore>);
    } catch {
      /* keep showing both */
    }
  },
}));
