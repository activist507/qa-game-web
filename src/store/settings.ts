import { create } from 'zustand';
import { api } from '../lib/api';
import type { CompetitionMode } from '../lib/types';

interface SettingsStore {
  /** Which competitions the lobby offers. Until it loads, both are shown. */
  mode: CompetitionMode;
  load: () => Promise<void>;
}

export const useSettings = create<SettingsStore>((set) => ({
  mode: 'both',
  load: async () => {
    try {
      const { data } = await api.appSettings();
      set({ mode: data.competition_mode });
    } catch {
      /* keep showing both */
    }
  },
}));
