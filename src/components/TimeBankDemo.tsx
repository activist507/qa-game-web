import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { COLORS, MAX_BANK_MS, RULES } from '../config';

// A tiny playable taste of the real game. Nothing here talks to the server.
const DEMO_START_MS = 15_000;
type Level = 'easy' | 'medium' | 'hard';
const QUESTIONS: { q: string; level: Level; options: string[]; answer: number }[] = [
  { q: 'Which planet is closest to the Sun?', level: 'easy', options: ['Venus', 'Mercury', 'Mars', 'Earth'], answer: 1 },
  { q: 'What is the capital of Nigeria?', level: 'easy', options: ['Abuja', 'Lagos', 'Kano', 'Ibadan'], answer: 0 },
  { q: 'Who wrote Things Fall Apart?', level: 'medium', options: ['Wole Soyinka', 'Ngũgĩ wa Thiong’o', 'Chinua Achebe', 'Chimamanda Adichie'], answer: 2 },
  { q: 'HODL began as a typo of which word?', level: 'medium', options: ['Hold', 'Hope', 'Hodl', 'Hedge'], answer: 0 },
  { q: 'Which country has the most time zones?', level: 'hard', options: ['Russia', 'United States', 'France', 'China'], answer: 2 },
  { q: 'How many players does one football team have on the pitch?', level: 'easy', options: ['9', '10', '12', '11'], answer: 3 },
];
const KEYS = ['A', 'B', 'C', 'D'];

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

export function TimeBankDemo() {
  const [phase, setPhase] = useState<'idle' | 'running' | 'over'>('idle');
  const [bank, setBank] = useState(DEMO_START_MS);
  const [idx, setIdx] = useState(0);
  const [right, setRight] = useState(0);
  const [pop, setPop] = useState<{ id: number; text: string; good: boolean } | null>(null);
  const bankRef = useRef(DEMO_START_MS);
  const popId = useRef(0);

  // The clock only ticks while a round is running.
  useEffect(() => {
    if (phase !== 'running') return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      bankRef.current = Math.max(0, bankRef.current - (now - last));
      last = now;
      setBank(bankRef.current);
      if (bankRef.current <= 0) setPhase('over');
    }, 100);
    return () => window.clearInterval(id);
  }, [phase]);

  const reset = () => {
    bankRef.current = DEMO_START_MS;
    setBank(DEMO_START_MS);
    setIdx(0);
    setRight(0);
    setPop(null);
    setPhase('idle');
  };

  const choose = (i: number) => {
    if (phase === 'over') return;
    const q = QUESTIONS[idx % QUESTIONS.length];
    const good = i === q.answer;
    const delta = good ? RULES.bonusSeconds[q.level] * 1000 : -RULES.penaltySeconds * 1000;
    bankRef.current = Math.min(MAX_BANK_MS, Math.max(0, bankRef.current + delta));
    setBank(bankRef.current);
    setPop({ id: ++popId.current, text: `${good ? '+' : '−'}${Math.abs(delta) / 1000}s`, good });
    if (good) setRight((n) => n + 1);
    if (bankRef.current <= 0) return setPhase('over');
    setPhase('running');
    setIdx((n) => n + 1);
  };

  const q = QUESTIONS[idx % QUESTIONS.length];
  const low = bank <= 5000;
  const pct = Math.min(100, (bank / 30_000) * 100);
  const color = low ? COLORS.hot : COLORS.cyan;

  return (
    <div className="glass p-5 sm:p-6" aria-label="Try the Time Bank">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-mute">Your time bank</p>
          <p className={`font-mono text-4xl font-semibold tabular-nums leading-tight ${low && phase === 'running' ? 'ring-pulse' : ''}`} style={{ color }}>
            {fmt(bank)}
          </p>
        </div>
        <div className="relative h-9 w-24 text-right">
          <AnimatePresence>
            {pop && (
              <motion.span
                key={pop.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: -4 }}
                exit={{ opacity: 0, y: -16 }}
                transition={{ duration: 0.5 }}
                onAnimationComplete={() => setPop((p) => (p && p.id === pop.id ? null : p))}
                className="absolute right-0 top-0 font-mono text-2xl font-semibold"
                style={{ color: pop.good ? COLORS.mint : COLORS.hot }}
                aria-hidden="true"
              >
                {pop.text}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/8" role="progressbar" aria-label="Time left in the demo" aria-valuemin={0} aria-valuemax={30} aria-valuenow={Math.round(bank / 1000)}>
        <div className="h-full rounded-full transition-[width] duration-150 ease-linear" style={{ width: `${pct}%`, background: color }} />
      </div>

      {phase === 'over' ? (
        <div className="py-8 text-center" role="status">
          <p className="text-xl font-semibold">Time's up</p>
          <p className="mt-1 text-mute">
            You got {right} right. {right >= 5 ? 'That is a proper run.' : 'Right answers add time, so the next run lasts longer.'}
          </p>
          <button onClick={reset} className="btn btn-ghost mt-5">
            Try again
          </button>
        </div>
      ) : (
        <>
          <p className="mt-6 min-h-[3.5rem] text-lg font-semibold leading-snug">{q.q}</p>
          <div className="mt-4 space-y-2.5">
            {q.options.map((o, i) => (
              <button key={o} onClick={() => choose(i)} className="opt">
                <span className="key">{KEYS[i]}</span>
                {o}
              </button>
            ))}
          </div>
          <p className="mt-4 text-sm text-mute" role="status">
            {phase === 'idle' ? 'Pick an answer to start the clock. Right answers add time, wrong ones take it away.' : `This one was worth +${RULES.bonusSeconds[q.level]}s if right.`}
          </p>
        </>
      )}
    </div>
  );
}
