import { create } from 'zustand';
import { api } from '../lib/api';
import type { AchievementsOverview } from '../lib/types';

interface AchievementStore {
  overview: AchievementsOverview | null;
  load: () => Promise<AchievementsOverview | null>;
  /** Tells the server the new badges were shown, so they stop being "new". */
  markSeen: () => Promise<void>;
}

export const useAchievements = create<AchievementStore>((set) => ({
  overview: null,

  load: async () => {
    try {
      const { data } = await api.achievements();
      set({ overview: data });
      return data;
    } catch {
      return null; // badges are a bonus: never block the screen on them
    }
  },

  markSeen: async () => {
    try {
      await api.achievementsSeen();
    } catch {
      // It will simply show as new once more.
    }
  },
}));
