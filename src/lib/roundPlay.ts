import { RULES } from '../config';
import { correctOptionFor, prepareAnswer } from './answerKey';
import type { AnswerResult, Question, RoundRules, SessionState } from './types';

/**
 * What the player sees during a round, worked out in the browser so a tap never waits for the network.
 *
 * The server's last word (`confirmed`) plus the answers tapped since (`pending`) give the screen:
 * each tap is scored on the spot when its answer key is known (the clock gains or loses time, score
 * and combo move), and the question sent ahead comes up at once. When the server replies, its state
 * becomes the new `confirmed` and any answers still on their way are played again on top of it.
 * The server still checks and scores every answer; where it disagrees, its numbers win.
 */

/** The result of the latest answer, for the banner, the "+2.0s" pill and the flash. */
export interface LastResult extends AnswerResult {
  /** Goes up once per answer, whether the result was worked out here or came from the server. */
  seq: number;
  correctText: string | null;
  /** Which answer this is: its question, and how many answers came before it in the round. */
  questionId: number;
  index: number;
  /** Worked out in the browser; the server has not confirmed it yet. */
  predicted: boolean;
}

/** Time left on the clock: `base` milliseconds at `anchor` (a performance.now() time). */
export interface Clock {
  base: number;
  anchor: number;
}

export interface PendingAnswer {
  /** Answers given before this one in the round. */
  index: number;
  question: Question;
  optionId: number;
  tapAt: number;
  /** The correct option, from the answer key, or null when this browser cannot tell. */
  correctId: number | null;
  /** The question sent ahead that came on screen with this tap, or null if none was in hand. */
  shownNextId: number | null;
}

export interface Play {
  /** The round as the server last described it. */
  confirmed: SessionState | null;
  confirmedClock: Clock;
  /** Tapped, sent, not yet confirmed. In order. */
  pending: PendingAnswer[];

  /** What to draw: `confirmed` with `pending` played on top. */
  view: SessionState | null;
  clock: Clock;
  /** An answer sent for the question still on screen, because no next question was in hand. */
  waiting: PendingAnswer | null;

  lastResult: LastResult | null;
  /** Goes up each time the combo multiplier grows, to fire the burst. */
  burstSeq: number;
  /** Goes up on every re-sync with the server, so replies to answers from before it are ignored. */
  epoch: number;
}

export const emptyPlay: Play = {
  confirmed: null,
  confirmedClock: { base: 0, anchor: 0 },
  pending: [],
  view: null,
  clock: { base: 0, anchor: 0 },
  waiting: null,
  lastResult: null,
  burstSeq: 0,
  epoch: 0,
};

// Mirrors config/game.php, for a server too old to send its rules.
const DEFAULT_RULES: RoundRules = {
  max_bank_ms: RULES.maxSeconds * 1000,
  bonus_ms: { 1: RULES.bonusSeconds.easy * 1000, 2: RULES.bonusSeconds.medium * 1000, 3: RULES.bonusSeconds.hard * 1000 },
  penalty_ms: RULES.penaltySeconds * 1000,
  points: { 1: 10, 2: 20, 3: 30 },
  combo_step: 3,
  max_multiplier: 5,
  sudden_death_ms: RULES.doubleUnderSeconds * 1000,
};

/** Taps this soon after a question appears are ignored, as the tail of a double tap. */
const TAP_GUARD_MS = 250;

const rulesOf = (s: SessionState | null): RoundRules => s?.rules ?? DEFAULT_RULES;
const answered = (s: SessionState) => s.correct_count + s.wrong_count;
export const clockAt = (c: Clock, t: number) => c.base - (t - c.anchor);
const multiplierFor = (streak: number, r: RoundRules) => Math.min(r.max_multiplier, 1 + Math.floor(streak / r.combo_step));
const bodyOf = (q: Question, optionId: number) => q.options.find((o) => o.id === optionId)?.body ?? null;

/** Scores one answer the way GameEngine::answer does. */
function score(view: SessionState, a: PendingAnswer, remaining: number, rules: RoundRules): { view: SessionState; result: AnswerResult } {
  const correct = a.optionId === a.correctId;
  const d = a.question.difficulty;

  if (correct) {
    const multiplier = multiplierFor(view.streak, rules);
    const suddenDeath = remaining <= rules.sudden_death_ms;
    const points = (rules.points[d] ?? 0) * multiplier * (suddenDeath ? 2 : 1);
    const streak = view.streak + 1;
    return {
      view: {
        ...view,
        score: view.score + points,
        streak,
        best_streak: Math.max(view.best_streak, streak),
        multiplier: multiplierFor(streak, rules),
        correct_count: view.correct_count + 1,
      },
      result: { correct: true, correct_option_id: a.correctId!, explanation: null, points_awarded: points, multiplier, sudden_death: suddenDeath, time_delta_ms: rules.bonus_ms[d] ?? 0 },
    };
  }

  return {
    view: { ...view, streak: 0, multiplier: 1, wrong_count: view.wrong_count + 1 },
    result: { correct: false, correct_option_id: a.correctId!, explanation: null, points_awarded: 0, multiplier: 1, sudden_death: false, time_delta_ms: -rules.penalty_ms },
  };
}

/** Plays the pending answers on top of the confirmed state. */
function project(confirmed: SessionState | null, confirmedClock: Clock, pending: PendingAnswer[]): Pick<Play, 'view' | 'clock' | 'waiting'> {
  if (!confirmed) return { view: null, clock: confirmedClock, waiting: null };

  const rules = rulesOf(confirmed);
  let view = confirmed;
  let clock = confirmedClock;
  let waiting: PendingAnswer | null = null;

  for (const a of pending) {
    if (view.status !== 'active' || view.question?.id !== a.question.id) break;

    const remaining = Math.max(0, clockAt(clock, a.tapAt));
    let bank = remaining;
    if (a.correctId !== null) {
      const scored = score(view, a, remaining, rules);
      view = scored.view;
      bank = Math.min(rules.max_bank_ms, remaining + scored.result.time_delta_ms);
    }
    clock = { base: Math.max(0, bank), anchor: a.tapAt };

    if (a.shownNextId !== null && view.next_question?.id === a.shownNextId) {
      view = { ...view, question: view.next_question, next_question: null };
    } else {
      waiting = a; // the next question comes with the server's reply
      break;
    }
  }

  return { view, clock, waiting };
}

function withProjection(p: Omit<Play, 'view' | 'clock' | 'waiting'> & Partial<Play>, previousView: SessionState | null): Play {
  const projected = project(p.confirmed, p.confirmedClock, p.pending);
  const grew = !!projected.view && !!previousView && projected.view.id === previousView.id && projected.view.multiplier > previousView.multiplier;
  return { ...(p as Play), ...projected, burstSeq: grew ? p.burstSeq + 1 : p.burstSeq };
}

/** Starts working out the answer keys of the questions in hand, so a tap is a plain lookup. */
function warm(s: SessionState | null) {
  if (!s) return;
  void prepareAnswer(s.question);
  void prepareAnswer(s.next_question);
}

/**
 * The server's state, taken as it is: a round started or resumed, a re-sync, a poll. With `keepClock`, a clock already counting the same question is left alone
 * unless it is off by more than a moment, so routine polls do not make it jump.
 */
export function fresh(p: Play, session: SessionState, now: number, keepClock = false): Play {
  // A reply that left the server before answers it has since scored (a slow poll, say) would
  // put the round back in time: keep what we have. Answers still on their way will bring the news.
  const c = p.confirmed;
  if (c && c.id === session.id && c.status === 'active' && session.status === 'active' && (answered(session) < answered(c) || p.pending.length > 0)) {
    return p;
  }

  warm(session);
  let confirmedClock: Clock = { base: session.time_remaining_ms, anchor: now };

  const v = p.view;
  if (keepClock && v && p.confirmed && p.pending.length === 0 && v.id === session.id && v.status === 'active' && session.status === 'active' && v.question?.id === session.question?.id && answered(p.confirmed) === answered(session)) {
    if (Math.abs(clockAt(p.clock, now) - session.time_remaining_ms) < 750) confirmedClock = p.confirmedClock;
  }

  return withProjection({ ...p, confirmed: session, confirmedClock, pending: [], epoch: p.epoch + 1 }, p.view);
}

/**
 * A tap. Returns the new play (time, score and combo already moved when the answer key is known,
 * and the question sent ahead on screen) and the answer to send, or null when the tap does not count.
 */
export function tap(p: Play, questionId: number, optionId: number, now: number): { play: Play; entry: PendingAnswer } | null {
  const { view, clock, waiting, confirmed } = p;
  if (!view || !confirmed || view.status !== 'active' || waiting) return null;

  const q = view.question;
  if (!q || q.id !== questionId || !q.options.some((o) => o.id === optionId)) return null;

  const remaining = clockAt(clock, now);
  if (remaining <= 0) return null;
  // The next question comes up where the finger already is: a double tap must not answer it too.
  if (now - clock.anchor < TAP_GUARD_MS) return null;

  const entry: PendingAnswer = {
    index: answered(confirmed) + p.pending.length,
    question: q,
    optionId,
    tapAt: now,
    correctId: correctOptionFor(q),
    shownNextId: view.next_question?.id ?? null,
  };

  let lastResult = p.lastResult;
  if (entry.correctId !== null) {
    const { result } = score(view, entry, remaining, rulesOf(confirmed));
    lastResult = { ...result, seq: (p.lastResult?.seq ?? 0) + 1, correctText: bodyOf(q, entry.correctId), questionId: q.id, index: entry.index, predicted: true };
  }

  const play = withProjection({ ...p, pending: [...p.pending, entry], lastResult }, view);
  return { play, entry };
}

/** The server's reply to one answer. */
export function settle(p: Play, a: PendingAnswer, result: AnswerResult | null, session: SessionState, now: number): Play {
  let { confirmed, confirmedClock, pending } = p;

  // Replies can arrive out of order: only one that moves the round forward replaces the state.
  const newer = !confirmed || (confirmed.status === 'active' && (session.status === 'finished' || answered(session) >= answered(confirmed)));
  if (newer) {
    warm(session);
    const done = answered(session);
    const last = pending.filter((x) => x.index < done).reduce<PendingAnswer | null>((acc, x) => (!acc || x.index > acc.index ? x : acc), null);

    if (session.status !== 'active') {
      confirmedClock = { base: 0, anchor: now };
    } else if (last && last.shownNextId !== null && session.question?.id === last.shownNextId) {
      // On screen since that tap: count from then. The server started this question's clock when the
      // answer arrived, a moment after the tap, so this errs on the player's side of nothing.
      confirmedClock = { base: session.time_remaining_ms + (session.question_elapsed_ms ?? 0), anchor: last.tapAt };
    } else {
      confirmedClock = { base: session.time_remaining_ms, anchor: now };
    }

    pending = session.status === 'active' ? pending.filter((x) => x.index >= done) : [];
    confirmed = session;
  }

  let lastResult = p.lastResult;
  if (result) {
    const correctText = bodyOf(a.question, result.correct_option_id);
    if (lastResult && lastResult.questionId === a.question.id && lastResult.index === a.index) {
      // Already shown when tapped: the server's numbers replace the guess, without a second flash.
      lastResult = { ...result, seq: lastResult.seq, correctText, questionId: a.question.id, index: a.index, predicted: false };
    } else if (a.correctId === null && (!lastResult || lastResult.index < a.index)) {
      lastResult = { ...result, seq: (lastResult?.seq ?? 0) + 1, correctText, questionId: a.question.id, index: a.index, predicted: false };
    }
  }

  return withProjection({ ...p, confirmed, confirmedClock, pending, lastResult }, p.view);
}

/** An answer failed: forget every answer still on its way and show the server's last word until a re-sync. */
export function rollback(p: Play, now: number): Play {
  const confirmedClock = p.confirmed ? { base: Math.max(0, clockAt(p.clock, now)), anchor: now } : p.confirmedClock;
  return withProjection({ ...p, confirmedClock, pending: [], epoch: p.epoch + 1 }, p.view);
}
