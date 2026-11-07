import { create } from 'zustand';
import { ApiError, api } from '../lib/api';
import type { QuestsOverview } from '../lib/types';
import { useAuth } from './auth';

interface QuestStore {
  overview: QuestsOverview | null;
  /** performance.now() when the server last described the day, for the "resets in" clock. */
  receivedAt: number;
  claiming: number | null;
  /** What the last claim paid, so the panel can say so. */
  lastClaim: { reward: number; bonus: number } | null;
  error: string | null;

  load: () => Promise<void>;
  claim: (id: number) => Promise<void>;
}

export const useQuests = create<QuestStore>((set, get) => ({
  overview: null,
  receivedAt: 0,
  claiming: null,
  lastClaim: null,
  error: null,

  load: async () => {
    try {
      const { data } = await api.quests();
      set({ overview: data, receivedAt: performance.now(), error: null });
    } catch {
      // The panel is a bonus: if it cannot load, the rest of the page still works.
    }
  },

  claim: async (id) => {
    if (get().claiming !== null) return;
    set({ claiming: id, error: null, lastClaim: null });
    try {
      const { data } = await api.claimQuest(id);
      set({ overview: data.overview, receivedAt: performance.now(), claiming: null, lastClaim: { reward: data.reward_points, bonus: data.bonus_points } });
      useAuth.getState().refresh(); // the points total changed
    } catch (e) {
      set({ claiming: null, error: e instanceof ApiError ? e.message : 'Something went wrong. Try again.' });
      get().load(); // out of step with the server: re-sync
    }
  },
}));
