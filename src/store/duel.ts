import { create } from 'zustand';
import { ApiError, api } from '../lib/api';
import type { DuelQueue, DuelState } from '../lib/types';
import type { LastResult } from './game';

interface DuelStore {
  queue: DuelQueue | null;
  duel: DuelState | null;
  /** performance.now() when the server last described the duel. */
  receivedAt: number;
  lastResult: LastResult | null;
  pendingOptionId: number | null;
  busy: boolean;
  error: string | null;
  burstSeq: number;
  /** True once the first status check has come back, so the page knows what to draw. */
  ready: boolean;

  join: (category: string, stake?: number) => Promise<void>;
  cancel: () => Promise<void>;
  poll: () => Promise<void>;
  answer: (optionId: number) => Promise<void>;
  leave: () => Promise<void>;
  reset: () => void;
}

const initial = {
  queue: null,
  duel: null,
  receivedAt: 0,
  lastResult: null,
  pendingOptionId: null,
  busy: false,
  error: null,
  burstSeq: 0,
  ready: false,
};

export const useDuel = create<DuelStore>((set, get) => ({
  ...initial,

  join: async (category, stake = 0) => {
    set({ ...initial, ready: true, busy: true });
    try {
      const { data } = await api.duelJoin(category, stake);
      set({ queue: data.queue, duel: data.duel, receivedAt: performance.now(), busy: false });
    } catch (e) {
      set({ busy: false, error: e instanceof ApiError ? e.message : 'Something went wrong. Try again.' });
    }
  },

  cancel: async () => {
    set({ queue: null });
    try {
      await api.duelLeaveQueue();
    } catch {
      /* the server drops silent players after a few seconds anyway */
    }
  },

  // One step of "what is happening now?". Used on a timer by the duel page.
  poll: async () => {
    if (get().busy) return; // an answer is on its way and will bring the fresh state itself
    try {
      const { duel } = get();
      if (duel) {
        const { data } = await api.duelGet(duel.id);
        set({ duel: data, receivedAt: performance.now(), ready: true });
      } else {
        const { data } = await api.duelActive();
        set({ queue: data.queue, duel: data.duel, receivedAt: performance.now(), ready: true });
      }
    } catch {
      set({ ready: true }); // a blip: the next poll tries again
    }
  },

  answer: async (optionId) => {
    const { duel, busy } = get();
    const question = duel?.me.question;
    if (!duel || !question || busy || duel.me.status !== 'active') return;

    set({ busy: true, pendingOptionId: optionId, error: null });
    try {
      const { data } = await api.duelAnswer(duel.id, question.id, optionId);
      const previousSeq = get().lastResult?.seq ?? 0;
      const last: LastResult | null = data.result
        ? { ...data.result, seq: previousSeq + 1, correctText: question.options.find((o) => o.id === data.result!.correct_option_id)?.body ?? null }
        : get().lastResult;

      set({
        duel: data.duel,
        receivedAt: performance.now(),
        lastResult: last,
        busy: false,
        pendingOptionId: null,
        burstSeq: data.duel.me.multiplier > duel.me.multiplier ? get().burstSeq + 1 : get().burstSeq,
      });
    } catch (e) {
      set({ busy: false, pendingOptionId: null });
      if (e instanceof ApiError && ['stale_question', 'round_over', 'not_started'].includes(e.code ?? '')) {
        await get().poll(); // out of step with the server: re-sync
        return;
      }
      set({ error: e instanceof ApiError ? e.message : 'Something went wrong. Try again.' });
    }
  },

  leave: async () => {
    const { duel } = get();
    if (!duel) return;
    try {
      const { data } = await api.duelLeave(duel.id);
      set({ duel: data, receivedAt: performance.now() });
    } catch {
      await get().poll();
    }
  },

  reset: () => set({ ...initial }),
}));
