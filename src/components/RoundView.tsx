import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { Backdrop } from './Backdrop';
import { Burst } from './Burst';
import { TimerRing } from './TimerRing';
import { COLORS, DIFFICULTY_LABEL, SUDDEN_DEATH_MS } from '../config';
import { useCountdown } from '../lib/useCountdown';
import { correctOptionFor, prepareAnswer } from '../lib/answerKey';
import type { SessionState } from '../lib/types';
import type { LastResult } from '../store/game';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** Shows how the previous answer went. Reserved height, so nothing below it jumps. */
function LastAnswer({ result }: { result: LastResult | null }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!result) return;
    setVisible(true);
    const id = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(id);
  }, [result?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mt-4 min-h-[76px]" aria-live="polite">
      <AnimatePresence mode="wait">
        {visible && result && (
          <motion.div
            key={result.seq}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="flex items-start gap-3 rounded-xl border px-4 py-3 text-sm"
            style={{
              borderColor: `${result.correct ? COLORS.mint : COLORS.hot}55`,
              background: `${result.correct ? COLORS.mint : COLORS.hot}12`,
            }}
          >
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full" style={{ background: result.correct ? COLORS.mint : COLORS.hot, color: '#07060f' }}>
              {result.correct ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : <X size={13} strokeWidth={3} aria-hidden="true" />}
            </span>
            <div className="min-w-0">
              <p className="font-semibold">
                {result.correct ? (
                  <>
                    Correct <span className="font-mono tabular-nums text-mint">+{result.points_awarded}</span>
                    {result.multiplier > 1 && <span className="ml-1.5 font-mono text-mute">x{result.multiplier}</span>}
                    {result.sudden_death && <span className="ml-1.5 text-hot">double points</span>}
                  </>
                ) : (
                  <>Missed it{result.correctText && <span className="font-normal text-mute">. Answer: </span>}{result.correctText && <span>{result.correctText}</span>}</>
                )}
              </p>
              {result.explanation && <p className="mt-0.5 text-mute">{result.explanation}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface Props {
  session: SessionState;
  receivedAt: number;
  lastResult: LastResult | null;
  busy: boolean;
  pendingOptionId: number | null;
  burstSeq: number;
  error: string | null;
  onAnswer: (optionId: number) => void;
  /** Our own clock reached zero: ask the server what really happened. */
  onExpire: () => void;
  onEnd: () => void;
  endLabel: string;
  /** Extra panel above the score, used by duels for the opponent. */
  banner?: ReactNode;
}

/** The round itself: time bank, score, combo, question and answers. Used by solo play and duels. */
export function RoundView({ session, receivedAt, lastResult, busy, pendingOptionId, burstSeq, error, onAnswer, onExpire, onEnd, endLabel, banner }: Props) {
  const reduce = useReducedMotion();
  const shake = useAnimationControls();
  const [confirmEnd, setConfirmEnd] = useState(false);

  const active = session.status === 'active';
  const ms = useCountdown(session.time_remaining_ms, receivedAt, active, pendingOptionId !== null);
  const question = session.question;
  const urgent = active && ms > 0 && ms <= SUDDEN_DEATH_MS;

  // Instant feedback: the pick is marked right or wrong on the tap, before the server replies.
  const [verdict, setVerdict] = useState<{ questionId: number; optionId: number; correctId: number } | null>(null);
  // Screen flash and shake. Driven by the instant verdict, or by the server's result when there was none.
  const [flash, setFlash] = useState<{ seq: number; correct: boolean } | null>(null);
  const flashSeq = useRef(0);
  // The server result that confirms an instant verdict already shown: no second flash or shake for it.
  const skipResultSeq = useRef<number | null>(null);

  function feedback(correct: boolean) {
    flashSeq.current += 1;
    setFlash({ seq: flashSeq.current, correct });
    if (!reduce && !correct) shake.start({ x: [0, -9, 9, -6, 6, -2, 0], transition: { duration: 0.4 } });
  }

  function answer(optionId: number) {
    if (!question || busy || !active || verdict?.questionId === question.id) return;
    const correctId = correctOptionFor(question);
    if (correctId !== null) {
      setVerdict({ questionId: question.id, optionId, correctId });
      skipResultSeq.current = (lastResult?.seq ?? 0) + 1;
      feedback(optionId === correctId);
    }
    onAnswer(optionId);
  }

  // Our clock hit zero. Ask the server, which has the real one.
  useEffect(() => {
    if (active && ms <= 0 && receivedAt > 0) onExpire();
  }, [active, ms <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // The server's result: flash (and shake on a miss) unless the instant verdict already did.
  useEffect(() => {
    if (!lastResult) return;
    if (skipResultSeq.current === lastResult.seq) {
      skipResultSeq.current = null;
      return;
    }
    feedback(lastResult.correct);
  }, [lastResult?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new question: work out its answer key now, so the tap is a plain lookup. Declared after the
  // effect above on purpose: an answer's result and the next question arrive together.
  useEffect(() => {
    void prepareAnswer(question);
    if (verdict && verdict.questionId !== question?.id) setVerdict(null);
    // The request failed without a result (a re-sync): forget the pending skip.
    if (!busy) skipResultSeq.current = null;
  }, [question?.id, question?.answer_key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keys 1-4 or A-D pick an answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !question) return;
      const k = e.key.toLowerCase();
      const index = /^[1-9]$/.test(k) ? Number(k) - 1 : 'abcdef'.indexOf(k);
      const option = index >= 0 ? question.options[index] : undefined;
      if (option) answer(option.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [question?.id, question?.answer_key, busy, active, verdict, lastResult?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  function endRound() {
    if (!confirmEnd) {
      setConfirmEnd(true);
      window.setTimeout(() => setConfirmEnd(false), 3000);
      return;
    }
    onEnd();
  }

  const gain = lastResult ? lastResult.time_delta_ms >= 0 : null;
  const pips = session.multiplier >= 5 ? 3 : session.streak % 3;

  return (
    <>
      <Backdrop />

      {/* Screen-edge flash on each answer */}
      {flash && !reduce && (
        <motion.div
          key={flash.seq}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40"
          style={{ boxShadow: `inset 0 0 140px 10px ${flash.correct ? COLORS.mint : COLORS.hot}` }}
          initial={{ opacity: 0.55 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        />
      )}

      <motion.main animate={shake} className="mx-auto grid min-h-dvh w-full max-w-5xl items-start gap-5 px-4 py-4 sm:px-6 lg:grid-cols-[340px_1fr] lg:items-center lg:gap-14 lg:py-8">
        {/* Time bank */}
        <section aria-label="Time bank" className="flex flex-col items-center">
          {banner}
          <div className="mb-3 flex w-full items-center justify-between lg:mb-6">
            <button onClick={endRound} className="btn btn-ghost min-h-9 px-3 text-sm">
              {confirmEnd ? 'Tap again to confirm' : endLabel}
            </button>
            <span className="text-sm capitalize text-mute">{session.category.replace('-', ' ')}</span>
          </div>

          <div className="mb-3 flex w-full items-end justify-between lg:mb-6">
            <div>
              <p className="text-sm text-mute">Score</p>
              <motion.p key={session.score} initial={reduce ? false : { scale: 1.12 }} animate={{ scale: 1 }} transition={{ duration: 0.2 }} className="origin-left font-mono text-4xl font-semibold leading-none tabular-nums">
                {session.score.toLocaleString()}
              </motion.p>
            </div>

            <div className="text-right">
              <p className="text-sm text-mute">Combo</p>
              <div className="flex items-center justify-end gap-2.5">
                <span className="flex gap-1" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="h-1.5 w-4 rounded-full transition-colors" style={{ background: i < pips ? COLORS.violet : 'rgb(255 255 255 / 0.12)', boxShadow: i < pips ? `0 0 8px ${COLORS.violet}` : undefined }} />
                  ))}
                </span>
                <span className="font-mono text-3xl font-semibold leading-none tabular-nums" style={{ color: session.multiplier > 1 ? COLORS.violet : undefined }}>
                  x{session.multiplier}
                </span>
              </div>
            </div>
          </div>

          <div className="relative">
            <TimerRing ms={ms} flashSeq={lastResult?.seq ?? 0} flashKind={gain === false ? 'loss' : 'gain'} className="w-[196px] sm:w-[250px] lg:w-[320px]" />
            <Burst seq={burstSeq} />

            <AnimatePresence>
              {lastResult && (
                <motion.div
                  key={lastResult.seq}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: [0, 1, 1, 0], y: -26 }}
                  transition={{ duration: 1.3, times: [0, 0.15, 0.7, 1] }}
                  className="pointer-events-none absolute inset-x-0 bottom-[16%] flex justify-center"
                  aria-hidden="true"
                >
                  <span className="rounded-full px-3 py-1 font-mono text-sm font-semibold tabular-nums" style={{ background: gain ? `${COLORS.mint}22` : `${COLORS.hot}22`, color: gain ? COLORS.mint : COLORS.hot }}>
                    {gain ? '+' : '−'}
                    {(Math.abs(lastResult.time_delta_ms) / 1000).toFixed(1)}s
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="mt-3 h-7">
            {urgent && (
              <span className="rounded-full border border-hot/50 bg-hot/10 px-3 py-1 text-sm font-semibold text-hot ring-pulse" role="status">
                Double points
              </span>
            )}
          </div>
        </section>

        {/* Question */}
        <section aria-label="Question">
          {question && (
            <motion.div key={question.id} initial={reduce ? false : { opacity: 0.2 }} animate={{ opacity: 1 }} transition={{ duration: 0.14 }}>
              <div className="glass p-5 sm:p-7">
                <div className="mb-4 flex items-center gap-2 text-sm text-mute">
                  <span className="flex items-end gap-0.5" aria-hidden="true">
                    {[1, 2, 3].map((n) => (
                      <span key={n} className="w-1 rounded-sm" style={{ height: 6 + n * 3, background: n <= question.difficulty ? COLORS.cyan : 'rgb(255 255 255 / 0.15)' }} />
                    ))}
                  </span>
                  {DIFFICULTY_LABEL[question.difficulty]}
                </div>
                <h1 className="text-balance text-[1.35rem] font-semibold leading-snug sm:text-[1.7rem]">{question.body}</h1>
              </div>

              <div className="mt-4 grid gap-3" role="group" aria-label="Answers">
                {question.options.map((o, i) => {
                  const mine = verdict?.questionId === question.id ? verdict : null;
                  const mark = !mine ? undefined : o.id === mine.optionId ? (o.id === mine.correctId ? 'correct' : 'wrong') : o.id === mine.correctId ? 'reveal' : undefined;
                  return (
                  <button key={o.id} className="opt" disabled={busy || !!mine} data-pending={!mine && pendingOptionId === o.id} data-verdict={mark} aria-label={mark === 'correct' ? `${o.body}, correct` : mark === 'wrong' ? `${o.body}, wrong` : undefined} onClick={() => answer(o.id)}>
                    <span className="key" aria-hidden="true">
                      {LETTERS[i]}
                    </span>
                    <span>{o.body}</span>
                    {mark === 'correct' || mark === 'reveal' ? <Check size={18} strokeWidth={3} className="ml-auto shrink-0 text-mint" aria-hidden="true" /> : mark === 'wrong' ? <X size={18} strokeWidth={3} className="ml-auto shrink-0 text-hot" aria-hidden="true" /> : null}
                  </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {error && (
            <p role="alert" className="mt-4 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
              {error}
            </p>
          )}

          <LastAnswer result={lastResult} />
        </section>
      </motion.main>
    </>
  );
}
