import { create } from 'zustand';
import { ApiError, api } from '../lib/api';
import { emptyPlay, fresh, rollback, settle, tap, type Play } from '../lib/roundPlay';
import type { DuelQueue, DuelState } from '../lib/types';

interface DuelStore {
  queue: DuelQueue | null;
  /** The duel as the server last described it. `duel.me` is your run as the server last confirmed it. */
  duel: DuelState | null;
  /** performance.now() when the server last described the duel (for the opponent's clock and the countdown). */
  receivedAt: number;
  /** What your round screen draws: the server's state with your latest taps played on top. */
  play: Play;
  busy: boolean;
  error: string | null;
  /** True once the first status check has come back, so the page knows what to draw. */
  ready: boolean;

  join: (category: string, stake?: number) => Promise<void>;
  cancel: () => Promise<void>;
  poll: () => Promise<void>;
  /** A tap. Shown at once; the server's reply confirms it in the background. */
  answer: (questionId: number, optionId: number) => void;
  /** Our clock reached zero: ask the server, unless an answer on its way will tell us anyway. */
  expire: () => Promise<void>;
  leave: () => Promise<void>;
  reset: () => void;
}

const initial = {
  queue: null,
  duel: null,
  receivedAt: 0,
  play: emptyPlay,
  busy: false,
  error: null,
  ready: false,
};

/** These mean "we fell out of step with the server": re-sync quietly, no error message. */
const QUIET = ['stale_question', 'round_over', 'not_started', 'out_of_order'];

export const useDuel = create<DuelStore>((set, get) => {
  /** A full description of the duel from the server (join, poll, leave). */
  const take = (duel: DuelState | null, keepClock: boolean) => {
    const now = performance.now();
    const { play } = get();

    if (!duel) {
      set({ duel: null, receivedAt: now });
      return;
    }
    // Answers on their way will bring your run's state themselves; this may be older than they are.
    if (play.pending.length > 0 && play.confirmed?.id === duel.me.id) {
      set({ duel: { ...duel, me: play.confirmed }, receivedAt: now });
      return;
    }
    const next = fresh(play, duel.me, now, keepClock);
    set({ duel, receivedAt: now, play: next });
  };

  return {
    ...initial,

    join: async (category, stake = 0) => {
      set({ ...initial, play: { ...emptyPlay, epoch: get().play.epoch + 1 }, ready: true, busy: true });
      try {
        const { data } = await api.duelJoin(category, stake);
        set({ queue: data.queue, busy: false });
        take(data.duel, false);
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
      // An answer is on its way and will bring the fresh state itself. On a small server, a poll
      // could also hold that answer up.
      if (get().play.pending.length > 0) return;
      try {
        const { duel } = get();
        if (duel) {
          const { data } = await api.duelGet(duel.id);
          take(data, true);
        } else {
          const { data } = await api.duelActive();
          set({ queue: data.queue });
          take(data.duel, true);
        }
        set({ ready: true });
      } catch {
        set({ ready: true }); // a blip: the next poll tries again
      }
    },

    answer: (questionId, optionId) => {
      const { duel } = get();
      if (!duel || duel.status !== 'active') return;
      const tapped = tap(get().play, questionId, optionId, performance.now());
      if (!tapped) return;

      const { play, entry } = tapped;
      set({ play, error: null });

      // Sent straight away, even if an earlier answer is still on its way: the server takes them in order.
      api.duelAnswer(duel.id, questionId, optionId).then(
        ({ data }) => {
          const now = get().play;
          if (now.epoch !== play.epoch) return; // from before a re-sync
          const next = settle(now, entry, data.result, data.duel.me, performance.now());
          set({ duel: { ...data.duel, me: next.confirmed ?? data.duel.me }, receivedAt: performance.now(), play: next });
        },
        async (e) => {
          const now = get().play;
          if (now.epoch !== play.epoch) return;
          set({
            play: rollback(now, performance.now()),
            error: e instanceof ApiError && QUIET.includes(e.code ?? '') ? null : e instanceof ApiError ? e.message : 'Something went wrong. Try again.',
          });
          await get().poll(); // the server's state wins
        },
      );
    },

    expire: async () => {
      if (get().play.pending.length > 0) return;
      await get().poll();
    },

    leave: async () => {
      const { duel } = get();
      if (!duel) return;
      try {
        const { data } = await api.duelLeave(duel.id);
        set({ play: rollback(get().play, performance.now()) }); // drop answers still on their way
        take(data, false);
      } catch {
        await get().poll();
      }
    },

    reset: () => set({ ...initial, play: { ...emptyPlay, epoch: get().play.epoch + 1 } }),
  };
});
