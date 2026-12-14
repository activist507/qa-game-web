import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Award, Bitcoin, ShieldCheck, Globe, Gift, Goal, Lock, LogOut, Medal, Play, Swords, Trophy, Users, Wallet } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { ConnectWallet } from '../components/ConnectWallet';
import { RankBadge } from '../components/RankBadge';
import { Wordmark } from '../components/Wordmark';
import { CATEGORY_STYLE, COIN, levelProgress, rankFor } from '../config';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../store/auth';
import { useSettings, useWalletUi } from '../store/settings';
import { SiteFooter } from '../components/SiteFooter';
import { QuestsPanel } from '../components/QuestsPanel';
import { useCategories } from '../store/categories';
import { useDuel } from '../store/duel';
import { useGame } from '../store/game';
import { useAchievements } from '../store/achievements';
import { useQuests } from '../store/quests';

const ICONS = { globe: Globe, bitcoin: Bitcoin, goal: Goal } as const;

export default function LobbyPage() {
  const nav = useNavigate();
  const user = useAuth((s) => s.user)!;
  const refresh = useAuth((s) => s.refresh);
  const disconnect = useAuth((s) => s.disconnect);
  const walletLive = useSettings((s) => s.walletLive);
  // Wallet buttons, panels and locks show only while the admin has wallet mode on.
  const walletUi = useWalletUi();
  // Guests are only locked out of multiplayer while wallets are required.
  const guest = user.is_guest && walletUi;
  const isGuest = user.is_guest;
  const mode = useSettings((s) => s.mode);
  const referralPercent = useSettings((s) => s.referralPercent);
  useEffect(() => {
    useSettings.getState().load();
  }, []);
  const [connecting, setConnecting] = useState(false);
  const badges = useAchievements((s) => s.overview);
  const newBadges = badges ? badges.items.filter((b) => b.is_new).length : 0;
  const { start, resume } = useGame.getState();
  const session = useGame((s) => s.session);
  const duel = useDuel((s) => s.duel);

  const categories = useCategories((s) => s.categories);
  const categoriesFailed = useCategories((s) => s.failed);
  const [startingSlug, setStartingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Categories first: they are what the player came for. The rest waits its turn, so a
    // single-threaded dev server is never busy with side requests while the grid loads.
    useCategories
      .getState()
      .load()
      .finally(() => {
        refresh();
        useQuests.getState().load();
        useAchievements.getState().load();
        useDuel.getState().reset();
        useDuel.getState().poll();
        resume().then((s) => {
          if (s?.status === 'finished') nav('/results'); // time ran out while the player was away
        });
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const resumable = session?.status === 'active' ? session : null;
  const duelOn = duel && duel.status !== 'finished' ? duel : null;
  const rank = rankFor(user.level);
  const progress = levelProgress(user.xp, user.level);

  async function play(slug: string) {
    setStartingSlug(slug);
    setError(null);
    try {
      await start(slug);
      nav('/play');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      setStartingSlug(null);
    }
  }

  return (
    <>
      <Backdrop />
      <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-5 sm:px-6">
        <header className="flex items-center justify-between gap-4">
          <Wordmark />
          <div className="flex items-center gap-2">
            {user.is_admin && (
              <Link to="/admin" className="btn btn-ghost min-h-10 px-3 text-sm" aria-label="Admin">
                <ShieldCheck size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}
            {isGuest && !walletUi ? null : guest ? (
              <button onClick={() => setConnecting(true)} className="btn btn-primary min-h-10 px-3 text-sm">
                <Wallet size={16} aria-hidden="true" />
                Connect wallet
              </button>
            ) : (
              <>
                <span className="hidden font-mono text-sm text-mute sm:inline" title={walletUi ? (user.wallet_address ?? '') : undefined}>
                  {user.name}
                </span>
                <button onClick={disconnect} className="btn btn-ghost min-h-10 px-3 text-sm" aria-label={walletUi ? 'Disconnect wallet' : 'Sign out'}>
                  <LogOut size={16} aria-hidden="true" />
                  <span className="hidden sm:inline">{walletUi ? 'Disconnect' : 'Sign out'}</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Player */}
        <section className="glass mt-8 flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6" aria-label="Your progress">
          <div className="flex items-center gap-4">
            <RankBadge level={user.level} size={64} />
            <div className="min-w-0">
              <p className="truncate text-xl font-semibold">
                <Link to={`/players/${user.username}`} className="hover:underline">
                  {user.username}
                </Link>
              </p>
              <p className="text-sm text-mute">
                {rank.name}, level {user.level}
              </p>
            </div>
          </div>

          <div className="flex-1">
            <div className="mb-2 flex items-baseline justify-between font-mono text-sm tabular-nums">
              <span className="text-mute">
                {progress.into.toLocaleString()} / {progress.need.toLocaleString()} XP
              </span>
              <span className="text-mute">level {user.level + 1}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/8" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.pct * 100)} aria-label="Progress to next level">
              <motion.div className="h-full rounded-full" style={{ background: 'linear-gradient(90deg, var(--color-violet), var(--color-cyan))' }} initial={{ width: 0 }} animate={{ width: `${progress.pct * 100}%` }} transition={{ duration: 0.9, ease: 'easeOut' }} />
            </div>
          </div>

          <div className="sm:border-l sm:border-white/10 sm:pl-6">
            <p className="font-mono text-3xl font-semibold tabular-nums">{user.points.toLocaleString()}</p>
            <p className="text-sm text-mute">points</p>
          </div>

          {!isGuest && walletUi && (
            <div className="sm:border-l sm:border-white/10 sm:pl-6">
              <p className="font-mono text-3xl font-semibold tabular-nums text-amber">{(user.balance ?? 0).toLocaleString()}</p>
              <p className="text-sm text-mute">{COIN}</p>
            </div>
          )}
        </section>

        {guest && walletUi && (
          <section className="mt-5 rounded-2xl border border-amber/40 bg-amber/8 p-4" aria-label="Connect your wallet">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p>
                <span className="font-semibold">Playing as a guest.</span>
                <span className="text-mute"> Connect a wallet to join 1v1 duels and tournaments. Your solo progress comes with you.</span>
              </p>
              {!connecting && (
                <button onClick={() => setConnecting(true)} className="btn btn-ghost min-h-11 shrink-0">
                  <Wallet size={16} aria-hidden="true" /> Connect wallet
                </button>
              )}
            </div>
            {connecting && (
              <div className="mt-4 max-w-md">
                <ConnectWallet onConnected={() => setConnecting(false)} />
              </div>
            )}
          </section>
        )}

        {!walletLive && (
          <p className="mt-5 rounded-2xl border border-cyan/40 bg-cyan/8 p-4" role="status">
            <span className="font-semibold">Practice mode.</span>
            <span className="text-mute"> Duels, rooms and tournaments are open to everyone and are free. No wallet is needed, and no coins are won or lost.</span>
          </p>
        )}

        <QuestsPanel />

        {resumable && (
          <section className="mt-5 flex flex-col gap-3 rounded-2xl border border-cyan/40 bg-cyan/8 p-4 sm:flex-row sm:items-center sm:justify-between" aria-label="Round in progress">
            <p>
              <span className="font-semibold">{resumable.tournament_id ? 'Tournament round in progress' : 'Round in progress'}</span>
              <span className="text-mute">
                {' '}
                in {resumable.category.replace('-', ' ')}, score {resumable.score.toLocaleString()}
              </span>
            </p>
            <button onClick={() => nav('/play')} className="btn btn-primary min-h-11">
              <Play size={16} aria-hidden="true" /> Resume round
            </button>
          </section>
        )}

        {duelOn && (
          <section className="mt-5 flex flex-col gap-3 rounded-2xl border border-violet/40 bg-violet/10 p-4 sm:flex-row sm:items-center sm:justify-between" aria-label="Duel in progress">
            <p>
              <span className="font-semibold">Duel in progress</span>
              <span className="text-mute"> against {duelOn.opponent.username}</span>
            </p>
            <button onClick={() => nav('/duel')} className="btn btn-primary min-h-11">
              <Swords size={16} aria-hidden="true" /> Return to duel
            </button>
          </section>
        )}

        {/* Solo */}
        <h1 className="mt-10 text-2xl font-bold tracking-tight">Play solo</h1>
        <p className="mb-4 mt-1 text-mute">Beat the clock on your own. Pick a category to start a 60-second round.</p>

        {categoriesFailed && !error && (
          <p role="alert" className="mb-4 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            Couldn't load categories. Refresh to try again.
          </p>
        )}

        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            {error}
          </p>
        )}

        {categories?.length === 0 && (
          <div className="glass p-6">
            <p className="font-semibold">No categories yet</p>
            <p className="mt-1 text-sm text-mute">
              The question bank is empty. If you are running this locally, load it with{' '}
              <code className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-cyan">php artisan db:seed</code> in the Laravel folder, then refresh this page.
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          {categories === null
            ? [0, 1, 2].map((i) => <div key={i} className="glass h-44 animate-pulse" />)
            : categories.map((c) => {
                const style = CATEGORY_STYLE[c.slug] ?? { color: '#8b5cf6', icon: 'globe' as const };
                const Icon = ICONS[style.icon];
                const empty = c.questions_count === 0;
                return (
                  <button
                    key={c.id}
                    onClick={() => play(c.slug)}
                    disabled={empty || startingSlug !== null || !!resumable || !!duelOn}
                    className="glass group relative flex min-h-44 flex-col items-start p-5 text-left transition-all enabled:hover:-translate-y-0.5 disabled:opacity-60"
                    style={{ ['--c' as string]: style.color }}
                  >
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[20px] opacity-0 transition-opacity group-enabled:group-hover:opacity-100" style={{ boxShadow: `0 0 0 1px ${style.color}, 0 14px 50px -16px ${style.color}` }} />
                    <span className="grid size-11 place-items-center rounded-xl" style={{ background: `${style.color}22`, color: style.color }}>
                      <Icon size={22} aria-hidden="true" />
                    </span>
                    <span className="mt-4 text-lg font-semibold">{c.name}</span>
                    <span className="mt-1 text-sm text-mute">{c.description}</span>
                    <span className="mt-auto pt-4 font-mono text-sm tabular-nums" style={{ color: style.color }}>
                      {startingSlug === c.slug ? 'Starting…' : empty ? 'No questions yet' : `${c.questions_count} questions`}
                    </span>
                  </button>
                );
              })}
        </div>

        {/* Multiplayer */}
        <h2 className="mb-3 mt-10 text-lg font-semibold text-ink/80">Play against others</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <GatedTile guest={guest} to="/duel" onLocked={() => setConnecting(true)}>
            <span className="grid size-11 place-items-center rounded-xl bg-violet/20 text-violet">
              <Swords size={22} aria-hidden="true" />
            </span>
            <div className="flex-1">
              <p className="font-semibold">1v1 duels</p>
              <p className="text-sm text-mute">Same questions, separate clocks.</p>
            </div>
            {guest ? (
              <Lock size={18} className="text-mute" aria-label="Needs a wallet" />
            ) : (
              <span className="text-right">
                <span className="block font-mono text-lg font-semibold tabular-nums">{(user.duel_rating ?? 1000).toLocaleString()}</span>
                <span className="block text-xs text-mute">rating</span>
              </span>
            )}
          </GatedTile>

          {mode !== 'tournaments' && (
          <GatedTile guest={guest} to="/rooms" onLocked={() => setConnecting(true)}>
            <span className="grid size-11 place-items-center rounded-xl bg-amber/15 text-amber">
              <Users size={22} aria-hidden="true" />
            </span>
            <div className="flex-1">
              <p className="font-semibold">Prize rooms</p>
              <p className="text-sm text-mute">{walletLive ? `5 to 10 players stake ${COIN}. Top three win.` : '5 to 10 players, same questions. Free practice.'}</p>
            </div>
            {guest && <Lock size={18} className="text-mute" aria-label="Needs a wallet" />}
          </GatedTile>
          )}

          {mode !== 'rooms' && (
          <GatedTile guest={guest} to="/tournaments" onLocked={() => setConnecting(true)}>
            <span className="grid size-11 place-items-center rounded-xl bg-amber/15 text-amber">
              <Trophy size={22} aria-hidden="true" />
            </span>
            <div className="flex-1">
              <p className="font-semibold">Tournaments</p>
              <p className="text-sm text-mute">{walletLive ? 'Daily, weekly and monthly events. Free or staked.' : 'Daily, weekly and monthly events. Free to enter.'}</p>
            </div>
            {guest && <Lock size={18} className="text-mute" aria-label="Needs a wallet" />}
          </GatedTile>
          )}

          <Link to="/achievements" className="glass group flex items-center gap-4 p-4 transition-all hover:-translate-y-0.5">
            <span className="grid size-11 place-items-center rounded-xl bg-violet/15 text-violet">
              <Award size={22} aria-hidden="true" />
            </span>
            <div className="flex-1">
              <p className="font-semibold">
                Badges
                {newBadges > 0 && <span className="ml-2 rounded-full bg-mint/20 px-2 py-0.5 text-xs font-medium text-mint">{newBadges} new</span>}
              </p>
              <p className="text-sm text-mute">{badges ? `${badges.unlocked} of ${badges.total} earned.` : 'Earn points for milestones.'}</p>
            </div>
          </Link>

          {walletUi && !isGuest && referralPercent > 0 && (
            <Link to="/referrals" className="glass group flex items-center gap-4 p-4 transition-all hover:-translate-y-0.5">
              <span className="grid size-11 place-items-center rounded-xl bg-hot/15 text-hot">
                <Gift size={22} aria-hidden="true" />
              </span>
              <div className="flex-1">
                <p className="font-semibold">Invite friends</p>
                <p className="text-sm text-mute">Earn {referralPercent}% of the fee on their staked games.</p>
              </div>
            </Link>
          )}

          <Link to="/leaderboard" className="glass group flex items-center gap-4 p-4 transition-all hover:-translate-y-0.5">
            <span className="grid size-11 place-items-center rounded-xl bg-cyan/15 text-cyan">
              <Medal size={22} aria-hidden="true" />
            </span>
            <div className="flex-1">
              <p className="font-semibold">Leaderboard</p>
              <p className="text-sm text-mute">See who is climbing this week, this month and of all time.</p>
            </div>
          </Link>
        </div>
      </div>
      <SiteFooter />
    </>
  );
}

/** Duels and tournaments need a wallet. For guests the tile opens the connect panel instead of the page. */
function GatedTile({ guest, to, onLocked, children }: { guest: boolean; to: string; onLocked: () => void; children: React.ReactNode }) {
  const cls = 'glass group flex items-center gap-4 p-4 text-left transition-all hover:-translate-y-0.5';
  if (!guest) return <Link to={to} className={cls}>{children}</Link>;
  return (
    <button
      onClick={() => {
        onLocked();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      className={cls}
    >
      {children}
    </button>
  );
}
