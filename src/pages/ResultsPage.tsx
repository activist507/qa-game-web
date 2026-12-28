import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Check, Share2 } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { RankBadge } from '../components/RankBadge';
import { APP_NAME, COLORS, END_REASON_TEXT, levelProgress, rankFor } from '../config';
import { ApiError, api } from '../lib/api';
import { inviteLink } from '../lib/referral';
import { shareOrCopy } from '../lib/share';
import { useAuth } from '../store/auth';
import { useGame } from '../store/game';
import { BadgeIcon } from '../components/BadgeIcon';
import type { Achievement } from '../lib/types';
import { useAchievements } from '../store/achievements';
import { useCategories } from '../store/categories';
import { useQuests } from '../store/quests';
import { useSettings } from '../store/settings';

export default function ResultsPage() {
  const nav = useNavigate();
  const session = useGame((s) => s.session);
  const user = useAuth((s) => s.user);
  const refresh = useAuth((s) => s.refresh);
  const quests = useQuests((s) => s.overview);
  const [unlocked, setUnlocked] = useState<Achievement[]>([]);
  const [copied, setCopied] = useState(false);
  const [shareUrl, setShareUrl] = useState(() => `${window.location.origin}/`);
  // Set when we are leaving on purpose, so clearing the round does not trigger the "no round" redirect.
  const leaving = useRef(false);

  // The round just paid out, so pull the new XP, level and points.
  useEffect(() => {
    refresh();
    useQuests.getState().load(); // this round may have finished a quest or extended the streak
    // A wallet player's shared score carries their invite link. Fetched now because phones only
    // open the share sheet straight after a tap, with no waiting in between.
    if (useAuth.getState().hasWallet() && useSettings.getState().walletLive) {
      api
        .referrals()
        .then(({ data }) => data.enabled && setShareUrl(inviteLink(data.code)))
        .catch(() => {}); // the plain address still works
    }
    // Badges this round unlocked: show them here once, then mark them as seen.
    useAchievements.getState().load().then((o) => {
      const fresh = o?.items.filter((i) => i.is_new) ?? [];
      if (fresh.length) {
        setUnlocked(fresh);
        useAchievements.getState().markSeen();
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session || session.status !== 'finished') return leaving.current ? <Backdrop /> : <Navigate to="/lobby" replace />;

  const answered = session.correct_count + session.wrong_count;
  const accuracy = answered ? Math.round((session.correct_count / answered) * 100) : 0;
  const level = user?.level ?? 1;
  const progress = levelProgress(user?.xp ?? 0, level);
  const rank = rankFor(level);

  const tournamentId = session.tournament_id;
  const roomId = session.room_id ?? null;

  async function share() {
    const slug = session!.category;
    const name = useCategories.getState().categories?.find((c) => c.slug === slug)?.name ?? slug.replace(/-/g, ' ');
    const text = `I scored ${session!.score.toLocaleString()} in ${name} on ${APP_NAME}. Can you beat me?`;
    if ((await shareOrCopy(APP_NAME, text, shareUrl)) === 'copied') {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function playAgain() {
    const category = session!.category;
    useGame.getState().reset();
    try {
      await useGame.getState().start(category);
      nav('/play', { replace: true });
    } catch (e) {
      if (e instanceof ApiError) nav('/lobby', { replace: true });
    }
  }

  const stats = [
    { label: 'Correct', value: session.correct_count, color: COLORS.mint },
    { label: 'Missed', value: session.wrong_count, color: COLORS.hot },
    { label: 'Best streak', value: session.best_streak, color: COLORS.violet },
    { label: 'Accuracy', value: accuracy, suffix: '%', color: COLORS.cyan },
  ];

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-8 sm:px-6">
        <p className="text-center text-mute">{END_REASON_TEXT[session.end_reason ?? 'time_up']}</p>

        <div className="mt-2 text-center">
          <p className="text-sm text-mute">Final score</p>
          <p className="font-mono text-[4.5rem] font-semibold leading-none tabular-nums sm:text-[6rem]" style={{ textShadow: `0 0 40px ${COLORS.violet}88` }}>
            <AnimatedNumber value={session.score} />
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <span className="rounded-full border border-violet/40 bg-violet/12 px-4 py-1.5 font-mono text-sm tabular-nums">+{session.xp_awarded.toLocaleString()} XP</span>
          {tournamentId === undefined && <span className="rounded-full border border-cyan/40 bg-cyan/10 px-4 py-1.5 font-mono text-sm tabular-nums">+{session.points_awarded.toLocaleString()} points</span>}
        </div>
        {unlocked.length > 0 && (
          <section className="glass mt-6 p-4" aria-label="New badges" role="status">
            <p className="text-sm font-medium text-mute">{unlocked.length === 1 ? 'Badge unlocked' : `${unlocked.length} badges unlocked`}</p>
            <ul className="mt-3 space-y-2">
              {unlocked.map((b) => (
                <li key={b.key} className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `${COLORS.amber}22`, color: COLORS.amber, boxShadow: `0 0 18px ${COLORS.amber}33` }}>
                    <BadgeIcon name={b.icon} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{b.title}</span>
                    <span className="block text-sm text-mute">{b.description}</span>
                  </span>
                  <span className="font-mono text-sm tabular-nums" style={{ color: COLORS.mint }}>+{b.reward_points}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tournamentId !== undefined && roomId === null && <p className="mt-3 text-center text-sm text-mute">Your best attempt counts. Prize points are paid when the tournament closes.</p>}
        {roomId !== null && <p className="mt-3 text-center text-sm text-mute">Your score is locked in. Prizes are paid when the room closes.</p>}

        <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="glass p-4 text-center">
              <dd className="font-mono text-2xl font-semibold tabular-nums" style={{ color: s.color }}>
                {s.value}
                {s.suffix}
              </dd>
              <dt className="mt-1 text-sm text-mute">{s.label}</dt>
            </div>
          ))}
        </dl>

        {quests && (
          <p className="mt-4 text-center text-sm text-mute" role="status">
            {quests.streak.days > 0 && <span style={{ color: COLORS.amber }}>{quests.streak.days}-day streak. </span>}
            {quests.quests.some((q) => q.completed && !q.claimed) ? 'A daily quest is ready to claim in the lobby.' : 'Your daily quests are in the lobby.'}
          </p>
        )}

        <section className="glass mt-4 flex items-center gap-4 p-4" aria-label="Level progress">
          <RankBadge level={level} size={52} />
          <div className="flex-1">
            <div className="mb-1.5 flex justify-between text-sm">
              <span className="font-medium">
                {rank.name}, level {level}
              </span>
              <span className="font-mono tabular-nums text-mute">
                {progress.into.toLocaleString()} / {progress.need.toLocaleString()} XP
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/8">
              <motion.div className="h-full rounded-full" style={{ background: 'linear-gradient(90deg, var(--color-violet), var(--color-cyan))' }} initial={{ width: 0 }} animate={{ width: `${progress.pct * 100}%` }} transition={{ duration: 0.9, delay: 0.3, ease: 'easeOut' }} />
            </div>
          </div>
        </section>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {tournamentId !== undefined ? (
            <button
              onClick={() => {
                leaving.current = true;
                useGame.getState().reset();
                nav(roomId !== null ? '/rooms' : `/tournaments/${tournamentId}`, { replace: true });
              }}
              className="btn btn-primary"
            >
              {roomId !== null ? 'Back to the room' : 'Back to tournament'}
            </button>
          ) : (
            <button onClick={playAgain} className="btn btn-primary">
              Play again
            </button>
          )}
          <button
            onClick={() => {
              useGame.getState().reset();
              nav('/lobby', { replace: true });
            }}
            className="btn btn-ghost"
          >
            Back to lobby
          </button>
          {session.score > 0 && (
            <button onClick={share} className="btn btn-ghost sm:col-span-2">
              {copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
              <span aria-live="polite">{copied ? 'Copied. Paste it anywhere' : 'Challenge a friend'}</span>
            </button>
          )}
        </div>
      </main>
    </>
  );
}
