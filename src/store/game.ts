import { create } from 'zustand';
import { ApiError, api } from '../lib/api';
import { emptyPlay, fresh, rollback, settle, tap, type Play } from '../lib/roundPlay';
import type { SessionState } from '../lib/types';

export type { LastResult } from '../lib/roundPlay';

interface GameStore {
  /** The round as the server last described it. Pages use it for status, results and navigation. */
  session: SessionState | null;
  /** What the round screen draws: the server's state with the player's latest taps played on top. */
  play: Play;
  /** Starting or resuming a round. */
  busy: boolean;
  error: string | null;

  start: (category: string) => Promise<void>;
  startTournament: (id: number) => Promise<void>;
  startRoom: (id: number) => Promise<void>;
  resume: () => Promise<SessionState | null>;
  /** A tap. Shown at once; the server's reply confirms it in the background. */
  answer: (questionId: number, optionId: number) => void;
  /** Our clock reached zero: ask the server, unless an answer on its way will tell us anyway. */
  expire: () => Promise<void>;
  quit: () => Promise<void>;
  reset: () => void;
}

const initial = {
  session: null,
  play: emptyPlay,
  busy: false,
  error: null,
};

/** These mean "we fell out of step with the server": re-sync quietly, no error message. */
const QUIET = ['stale_question', 'round_over', 'out_of_order'];

export const useGame = create<GameStore>((set, get) => {
  const take = (session: SessionState) => {
    const play = fresh(get().play, session, performance.now());
    set({ session: play.confirmed, play, busy: false });
  };

  /** Starts a round with one of the API's start calls; carries on with a round already open. */
  const begin = async (call: () => Promise<{ data: SessionState }>) => {
    set({ ...initial, play: { ...emptyPlay, epoch: get().play.epoch + 1 }, busy: true });
    try {
      const { data } = await call();
      take(data);
    } catch (e) {
      // The player already has a round open: carry on with that one.
      if (e instanceof ApiError && e.code === 'round_in_progress' && e.data?.session) {
        take(e.data.session as SessionState);
        return;
      }
      set({ busy: false });
      throw e;
    }
  };

  return {
    ...initial,

    start: (category) => begin(() => api.startSession(category)),
    startRoom: (id) => begin(() => api.roomPlay(id)),
    startTournament: (id) => begin(() => api.tournamentPlay(id)),

    resume: async () => {
      const epoch = get().play.epoch;
      const { data } = await api.activeSession();
      // A round was started or re-synced while this was on its way: that state is newer.
      if (get().play.epoch !== epoch) return data;
      if (data) take(data);
      else set({ session: null, play: { ...emptyPlay, epoch: get().play.epoch + 1 }, busy: false });
      return data;
    },

    answer: (questionId, optionId) => {
      const tapped = tap(get().play, questionId, optionId, performance.now());
      if (!tapped) return;

      const { play, entry } = tapped;
      const sessionId = play.confirmed!.id;
      set({ play, error: null });

      // Sent straight away, even if an earlier answer is still on its way: the server takes them in order.
      api.answer(sessionId, questionId, optionId).then(
        ({ data }) => {
          const now = get().play;
          if (now.epoch !== play.epoch) return; // from before a re-sync
          const next = settle(now, entry, data.result, data.session, performance.now());
          set({ play: next, session: next.confirmed });
        },
        async (e) => {
          const now = get().play;
          if (now.epoch !== play.epoch) return;
          set({
            play: rollback(now, performance.now()),
            error: e instanceof ApiError && QUIET.includes(e.code ?? '') ? null : e instanceof ApiError ? e.message : 'Something went wrong. Try again.',
          });
          try {
            await get().resume(); // the server's state wins
          } catch {
            /* the error above is already showing */
          }
        },
      );
    },

    expire: async () => {
      if (get().play.pending.length > 0) return;
      await get().resume();
    },

    quit: async () => {
      const { session } = get();
      if (!session) return;
      const { data } = await api.finish(session.id);
      take(data);
    },

    reset: () => set({ ...initial, play: { ...emptyPlay, epoch: get().play.epoch + 1 } }),
  };
});
