import { create } from 'zustand';
import { api } from '../lib/api';
import type { Category } from '../lib/types';

interface CategoryStore {
  /** Last list we got. Shown straight away on return visits while a fresh one loads. */
  categories: Category[] | null;
  failed: boolean;
  load: () => Promise<void>;
  clear: () => void;
}

export const useCategories = create<CategoryStore>((set) => ({
  categories: null,
  failed: false,
  load: async () => {
    try {
      const { data } = await api.categories();
      set({ categories: data, failed: false });
    } catch {
      set((s) => ({ failed: s.categories === null }));
    }
  },
  clear: () => set({ categories: null, failed: false }),
}));
