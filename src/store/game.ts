import { create } from 'zustand';
import { ApiError, api } from '../lib/api';
import type { AnswerResult, SessionState } from '../lib/types';

export interface LastResult extends AnswerResult {
  seq: number;
  correctText: string | null;
}

interface GameStore {
  session: SessionState | null;
  /** performance.now() when the server last told us the time remaining. */
  receivedAt: number;
  lastResult: LastResult | null;
  pendingOptionId: number | null;
  busy: boolean;
  error: string | null;
  /** Goes up each time the combo multiplier grows, to trigger the burst. */
  burstSeq: number;

  start: (category: string) => Promise<void>;
  startTournament: (id: number) => Promise<void>;
  startRoom: (id: number) => Promise<void>;
  resume: () => Promise<SessionState | null>;
  answer: (optionId: number) => Promise<void>;
  quit: () => Promise<void>;
  reset: () => void;
}

const initial = {
  session: null,
  receivedAt: 0,
  lastResult: null,
  pendingOptionId: null,
  busy: false,
  error: null,
  burstSeq: 0,
};

export const useGame = create<GameStore>((set, get) => ({
  ...initial,

  start: async (category) => {
    set({ ...initial, busy: true });
    try {
      const { data } = await api.startSession(category);
      set({ session: data, receivedAt: performance.now(), busy: false });
    } catch (e) {
      // The player already has a round open: carry on with that one.
      if (e instanceof ApiError && e.code === 'round_in_progress' && e.data?.session) {
        set({ session: e.data.session as SessionState, receivedAt: performance.now(), busy: false });
        return;
      }
      set({ busy: false });
      throw e;
    }
  },

  startRoom: async (id) => {
    set({ ...initial, busy: true });
    try {
      const { data } = await api.roomPlay(id);
      set({ session: data, receivedAt: performance.now(), busy: false });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'round_in_progress' && e.data?.session) {
        set({ session: e.data.session as SessionState, receivedAt: performance.now(), busy: false });
        return;
      }
      set({ busy: false });
      throw e;
    }
  },

  startTournament: async (id) => {
    set({ ...initial, busy: true });
    try {
      const { data } = await api.tournamentPlay(id);
      set({ session: data, receivedAt: performance.now(), busy: false });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'round_in_progress' && e.data?.session) {
        set({ session: e.data.session as SessionState, receivedAt: performance.now(), busy: false });
        return;
      }
      set({ busy: false });
      throw e;
    }
  },

  resume: async () => {
    const { data } = await api.activeSession();
    set({ session: data, receivedAt: performance.now(), busy: false, pendingOptionId: null });
    return data;
  },

  answer: async (optionId) => {
    const { session, busy } = get();
    const question = session?.question;
    if (!session || !question || busy || session.status !== 'active') return;

    set({ busy: true, pendingOptionId: optionId, error: null });
    try {
      const { data } = await api.answer(session.id, question.id, optionId);
      const previousSeq = get().lastResult?.seq ?? 0;
      const last: LastResult | null = data.result
        ? {
            ...data.result,
            seq: previousSeq + 1,
            correctText: question.options.find((o) => o.id === data.result!.correct_option_id)?.body ?? null,
          }
        : get().lastResult;

      set({
        session: data.session,
        receivedAt: performance.now(),
        lastResult: last,
        busy: false,
        pendingOptionId: null,
        burstSeq: data.session.multiplier > session.multiplier ? get().burstSeq + 1 : get().burstSeq,
      });
    } catch (e) {
      set({ busy: false, pendingOptionId: null });
      if (e instanceof ApiError && (e.code === 'stale_question' || e.code === 'round_over')) {
        await get().resume(); // we fell out of step with the server: re-sync
        return;
      }
      set({ error: e instanceof ApiError ? e.message : 'Something went wrong. Try again.' });
    }
  },

  quit: async () => {
    const { session } = get();
    if (!session) return;
    const { data } = await api.finish(session.id);
    set({ session: data, receivedAt: performance.now() });
  },

  reset: () => set({ ...initial }),
}));
