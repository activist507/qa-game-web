import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Bitcoin, Globe, Goal, Landmark, Swords } from 'lucide-react';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { Backdrop } from '../components/Backdrop';
import { RankBadge } from '../components/RankBadge';
import { RoundView } from '../components/RoundView';
import { CATEGORY_STYLE, COLORS, COIN, coins } from '../config';
import { api } from '../lib/api';
import { watchDuel } from '../lib/realtime';
import type { DuelOpponent, DuelState } from '../lib/types';
import { useCountdown } from '../lib/useCountdown';
import { useAuth } from '../store/auth';
import { useCategories } from '../store/categories';
import { useDuel } from '../store/duel';
import { useSettings } from '../store/settings';

const ICONS = { globe: Globe, bitcoin: Bitcoin, goal: Goal, landmark: Landmark } as const;
const POLL_MS = 1200;
const POLL_MS_PLAYING = 2500;
const POLL_MS_WITH_SOCKET = 5000;

export default function DuelPage() {
  const nav = useNavigate();
  const user = useAuth((s) => s.user)!;
  const s = useDuel();
  const [live, setLive] = useState(false);

  const duelId = s.duel?.id ?? null;
  const finished = s.duel?.status === 'finished';

  // Where do we stand? Then keep asking, because the opponent is somewhere else.
  useEffect(() => {
    useDuel.getState().poll();
  }, []);

  useEffect(() => {
    if (finished || (!s.queue && !s.duel)) return;
    // While you are playing, every answer already brings back the whole duel, so polling is only
    // there to catch the opponent's progress and can be slow. Slow matters: on a small server the
    // answer you just sent should never queue behind a poll.
    const playing = s.duel?.status === 'active' && s.duel.me.status === 'active';
    const every = live ? POLL_MS_WITH_SOCKET : playing ? POLL_MS_PLAYING : POLL_MS;
    const id = window.setInterval(() => useDuel.getState().poll(), every);
    return () => window.clearInterval(id);
  }, [finished, !!s.queue, !!s.duel, s.duel?.status, s.duel?.me.status, live]); // eslint-disable-line react-hooks/exhaustive-deps

  // Optional socket: refetch the moment the opponent does something.
  useEffect(() => {
    if (!duelId || finished) return;
    return watchDuel(duelId, () => useDuel.getState().poll(), setLive);
  }, [duelId, finished]);

  // Walking away from the search screen leaves the queue.
  useEffect(
    () => () => {
      const { queue, duel, cancel } = useDuel.getState();
      if (queue && !duel) cancel();
    },
    [],
  );

  // Rewards and rating land on the profile when a duel ends.
  useEffect(() => {
    if (finished) useAuth.getState().refresh();
  }, [finished]);

  if (!s.ready) return <Backdrop />;

  if (s.duel?.status === 'finished') {
    return <ResultScreen duel={s.duel} onAgain={() => useDuel.getState().join(s.duel!.category, s.duel!.stake)} onLobby={() => { useDuel.getState().reset(); nav('/lobby'); }} />;
  }
  if (s.duel?.status === 'countdown') return <Versus duel={s.duel} receivedAt={s.receivedAt} myName={user.username} myLevel={user.level} />;

  if (s.duel && s.duel.me.status === 'finished') return <Waiting duel={s.duel} receivedAt={s.receivedAt} />;

  if (s.duel && s.play.view) {
    return (
      <RoundView
        session={s.play.view}
        clock={s.play.clock}
        waiting={s.play.waiting}
        lastResult={s.play.lastResult}
        burstSeq={s.play.burstSeq}
        error={s.error}
        onAnswer={s.answer}
        onExpire={s.expire}
        onEnd={s.leave}
        endLabel="Leave duel"
        banner={<OpponentBar opponent={s.duel.opponent} myScore={s.play.view.score} receivedAt={s.receivedAt} />}
      />
    );
  }

  if (s.queue) return <Searching stake={s.queue.stake} rating={s.queue.rating} window={s.queue.rating_window} waited={s.queue.waited_seconds} category={s.queue.category} onCancel={() => s.cancel()} />;

  return <Picker rating={user.duel_rating ?? 1000} error={s.error} busy={s.busy} onPick={(slug, stake) => s.join(slug, stake)} onBack={() => nav('/lobby')} />;
}

// ---------------------------------------------------------------------------

function Picker({ rating, error, busy, onPick, onBack }: { rating: number; error: string | null; busy: boolean; onPick: (slug: string, stake: number) => void; onBack: () => void }) {
  const categories = useCategories((s) => s.categories);
  const user = useAuth((s) => s.user)!;
  const [stake, setStake] = useState(0);
  const [stakes, setStakes] = useState<number[]>([0]);
  const [feePct, setFeePct] = useState(10);
  const live = useSettings((s) => s.walletLive);

  useEffect(() => {
    useCategories.getState().load();
    useSettings.getState().load();
    useAuth.getState().refresh();
    api.wallet().then(({ data }) => {
      setStakes(data.stakes.duel);
      setFeePct(data.fees.duel_percent);
    }).catch(() => {});
  }, []);

  const win = stake * 2 - Math.floor((stake * feePct) / 100) * 2;

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
        <button onClick={onBack} className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Lobby
        </button>

        <div className="mt-8 flex items-center gap-4">
          <span className="grid size-12 place-items-center rounded-xl bg-violet/20 text-violet">
            <Swords size={24} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">1v1 duel</h1>
            <p className="text-mute">Same questions, separate clocks. Higher score wins.</p>
          </div>
        </div>

        <section className="glass mt-6 flex flex-wrap items-center gap-x-8 gap-y-3 p-5" aria-label="Your duel record">
          <div>
            <p className="font-mono text-3xl font-semibold tabular-nums">{rating.toLocaleString()}</p>
            <p className="text-sm text-mute">your rating</p>
          </div>
          <p className="font-mono text-sm tabular-nums text-mute">
            <span className="text-mint">{user.duels_won ?? 0} won</span>, <span className="text-hot">{user.duels_lost ?? 0} lost</span>, {user.duels_drawn ?? 0} drawn
          </p>
        </section>

        <section className="glass mt-6 p-5" aria-label="Stake">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Stake</h2>
            {live && <p className="font-mono text-sm tabular-nums text-mute">Balance {coins(user.balance ?? 0)}</p>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Stake amount">
            {stakes.map((v) => (
              <button key={v} role="radio" aria-checked={stake === v} onClick={() => setStake(v)} disabled={v > (user.balance ?? 0)} className={`min-h-10 rounded-lg border px-4 font-mono text-sm tabular-nums transition-colors disabled:opacity-40 ${stake === v ? 'border-violet bg-violet/20 text-ink' : 'border-white/10 text-mute hover:text-ink'}`}>
                {v === 0 ? 'Free' : v.toLocaleString()}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-mute">
            {stake === 0 ? (live ? 'A free duel. Rating and XP only.' : 'Practice mode: a free duel. Rating and XP only, and no coins are won or lost.') : `Winner takes ${win.toLocaleString()} ${COIN}. Your stake is only held while you search, and leaving the queue returns all of it. Once you are matched, walking away forfeits it to your opponent. The ${feePct}% fee comes off each stake when the duel ends, even on a draw.`}
          </p>
        </section>

        <h2 className="mb-3 mt-8 text-lg font-semibold">Pick a category to find an opponent</h2>

        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            {error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories === null
            ? [0, 1, 2, 3].map((i) => <div key={i} className="glass h-36 animate-pulse" />)
            : categories.map((c) => {
                const style = CATEGORY_STYLE[c.slug] ?? { color: '#8b5cf6', icon: 'globe' as const };
                const Icon = ICONS[style.icon];
                return (
                  <button key={c.id} onClick={() => onPick(c.slug, stake)} disabled={busy || c.questions_count < 10} className="glass flex min-h-36 flex-col items-start p-5 text-left transition-all enabled:hover:-translate-y-0.5 disabled:opacity-60">
                    <span className="grid size-10 place-items-center rounded-xl" style={{ background: `${style.color}22`, color: style.color }}>
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <span className="mt-3 text-lg font-semibold">{c.name}</span>
                    <span className="mt-auto pt-3 text-sm text-mute">{c.questions_count < 10 ? 'Not enough questions yet' : 'Find opponent'}</span>
                  </button>
                );
              })}
        </div>
      </main>
    </>
  );
}

function Searching({ stake, rating, window: range, waited, category, onCancel }: { stake: number; rating: number; window: number; waited: number; category: string; onCancel: () => void }) {
  const reduce = useReducedMotion();

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="relative grid size-40 place-items-center" aria-hidden="true">
          {!reduce &&
            [0, 1, 2].map((i) => (
              <motion.span key={i} className="absolute inset-0 rounded-full border border-violet/60" initial={{ scale: 0.4, opacity: 0.8 }} animate={{ scale: 1.5, opacity: 0 }} transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: 'easeOut' }} />
            ))}
          <span className="grid size-20 place-items-center rounded-full bg-violet/20 text-violet">
            <Swords size={34} />
          </span>
        </div>

        <h1 className="mt-8 text-2xl font-bold tracking-tight" role="status">
          Finding an opponent
        </h1>
        <p className="mt-2 text-mute">
          {category.replace('-', ' ')}{stake > 0 ? `, ${coins(stake)} stake` : ''}, rating {rating}. Looking within {range} points{waited >= 5 ? ', widening as you wait' : ''}.
        </p>
        <p className="mt-1 font-mono text-sm tabular-nums text-mute">{waited}s</p>

        {stake > 0 && <p className="mt-1 text-sm text-mute">Your stake is held while you search and returned in full if you cancel before a match.</p>}

        <button onClick={onCancel} className="btn btn-ghost mt-8 min-h-11 px-5">
          Cancel search
        </button>
      </main>
    </>
  );
}

function Versus({ duel, receivedAt, myName, myLevel }: { duel: DuelState; receivedAt: number; myName: string; myLevel: number }) {
  const ms = useCountdown(duel.starts_in_ms, receivedAt, true);
  const seconds = Math.ceil(ms / 1000);

  // The moment the countdown ends, ask for the first question rather than waiting for the next poll.
  useEffect(() => {
    if (ms <= 0) useDuel.getState().poll();
  }, [ms <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const side = (name: string, level: number, rating?: number) => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
      <RankBadge level={level} size={64} />
      <p className="max-w-full truncate text-lg font-semibold">{name}</p>
      <p className="font-mono text-sm tabular-nums text-mute">{rating !== undefined ? `rating ${rating}` : `level ${level}`}</p>
    </div>
  );

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center px-4 text-center">
        <div className="flex w-full items-center gap-3">
          {side(myName, myLevel, useAuth.getState().user?.duel_rating)}
          <span className="font-mono text-2xl font-semibold text-mute" aria-hidden="true">
            vs
          </span>
          {side(duel.opponent.username, duel.opponent.level, duel.opponent.rating)}
        </div>

        <p className="mt-12 text-mute">Starting in</p>
        <p className="font-mono text-8xl font-semibold tabular-nums" style={{ textShadow: `0 0 50px ${COLORS.violet}` }} role="timer" aria-live="off">
          {Math.max(seconds, 1)}
        </p>
        <p className="mt-4 text-sm text-mute">Both clocks start together. Keys 1 to 4 pick an answer.</p>
      </main>
    </>
  );
}

function OpponentBar({ opponent, myScore, receivedAt }: { opponent: DuelOpponent; myScore: number; receivedAt: number }) {
  const ms = useCountdown(opponent.time_remaining_ms, receivedAt, !opponent.finished);
  const lead = myScore - opponent.score;
  const pct = opponent.finished ? 0 : Math.min(100, (ms / 45_000) * 100);

  return (
    <div className="glass mb-4 w-full p-3" aria-label="Opponent">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate font-semibold">
          {opponent.username} <span className="font-normal text-mute">({opponent.rating})</span>
        </p>
        <p className="font-mono text-lg font-semibold tabular-nums">{opponent.score.toLocaleString()}</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/8" aria-hidden="true">
        <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${pct}%`, background: COLORS.hot }} />
      </div>
      <p className="mt-2 text-sm text-mute" role="status">
        {opponent.finished ? 'Finished' : lead === 0 ? 'Level' : lead > 0 ? <span className="text-mint">You lead by {lead}</span> : <span className="text-hot">Behind by {-lead}</span>}
        {opponent.streak >= 3 && !opponent.finished && <span className="ml-2 text-violet">on a x{Math.min(5, 1 + Math.floor(opponent.streak / 3))} streak</span>}
      </p>
    </div>
  );
}

function Waiting({ duel, receivedAt }: { duel: DuelState; receivedAt: number }) {
  const ms = useCountdown(duel.opponent.time_remaining_ms, receivedAt, !duel.opponent.finished);

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center">
        <p className="text-mute">Your round is over</p>
        <p className="mt-1 font-mono text-6xl font-semibold tabular-nums">{duel.me.score.toLocaleString()}</p>
        <div className="glass mt-8 w-full p-5" role="status">
          <p className="font-semibold">Waiting for {duel.opponent.username} to finish</p>
          <p className="mt-1 font-mono text-2xl tabular-nums">{duel.opponent.score.toLocaleString()}</p>
          <p className="mt-1 text-sm text-mute">{Math.ceil(ms / 1000)}s left on their clock</p>
        </div>
      </main>
    </>
  );
}

function ResultScreen({ duel, onAgain, onLobby }: { duel: DuelState; onAgain: () => void; onLobby: () => void }) {
  const r = duel.result!;
  const tone = r.outcome === 'win' ? COLORS.mint : r.outcome === 'loss' ? COLORS.hot : COLORS.cyan;
  const title = r.outcome === 'win' ? 'Victory' : r.outcome === 'loss' ? 'Defeat' : 'Draw';

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8 text-center">
        <h1 className="text-5xl font-bold tracking-tight" style={{ color: tone, textShadow: `0 0 40px ${tone}77` }}>
          {title}
        </h1>

        <div className="mt-8 flex items-center justify-center gap-6">
          <div>
            <p className="font-mono text-5xl font-semibold tabular-nums">
              <AnimatedNumber value={r.my_score} />
            </p>
            <p className="text-sm text-mute">you</p>
          </div>
          <span className="text-mute" aria-hidden="true">
            –
          </span>
          <div>
            <p className="font-mono text-5xl font-semibold tabular-nums text-ink/70">
              <AnimatedNumber value={r.opponent_score} />
            </p>
            <p className="max-w-32 truncate text-sm text-mute">{duel.opponent.username}</p>
          </div>
        </div>

        <section className="glass mt-8 p-5" aria-label="Rating change">
          <p className="font-mono text-3xl font-semibold tabular-nums">
            {r.rating_after}{' '}
            <span className="text-xl" style={{ color: r.rating_delta > 0 ? COLORS.mint : r.rating_delta < 0 ? COLORS.hot : undefined }}>
              {r.rating_delta > 0 ? '+' : r.rating_delta < 0 ? '−' : ''}
              {Math.abs(r.rating_delta)}
            </span>
          </p>
          <p className="text-sm text-mute">duel rating</p>
        </section>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <span className="rounded-full border border-violet/40 bg-violet/12 px-4 py-1.5 font-mono text-sm tabular-nums">+{r.xp_awarded.toLocaleString()} XP</span>
          <span className="rounded-full border border-cyan/40 bg-cyan/10 px-4 py-1.5 font-mono text-sm tabular-nums">+{r.points_awarded.toLocaleString()} points</span>
        </div>

        {r.stake > 0 && (
          <p className="mt-4 font-mono text-sm tabular-nums" style={{ color: r.outcome === 'win' ? COLORS.mint : r.outcome === 'loss' ? COLORS.hot : undefined }} role="status">
            {r.outcome === 'win' ? `+${coins(r.payout - r.stake)}` : r.outcome === 'loss' ? `−${coins(r.stake)}` : `−${coins(r.stake - r.payout)}`}
            {r.fee > 0 && <span className="text-mute"> ({coins(r.fee)} fee taken when the duel ended{r.outcome === 'draw' ? '; the rest of your stake was returned' : ''})</span>}
          </p>
        )}

        <div className="mt-8 flex flex-col gap-3">
          <button onClick={onAgain} className="btn btn-primary min-h-12 flex-1">
            Find another opponent
          </button>
          <button onClick={onLobby} className="btn btn-ghost min-h-12 flex-1">
            Back to lobby
          </button>
        </div>
      </main>
    </>
  );
}
