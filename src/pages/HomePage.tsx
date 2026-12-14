import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Gift, Swords, Trophy, User, Users } from 'lucide-react';
import { LiveStats } from '../components/LiveStats';
import { PublicLayout } from '../components/PublicLayout';
import { TimeBankDemo } from '../components/TimeBankDemo';
import { APP_NAME, COIN, COLORS, RULES } from '../config';
import { useAuth } from '../store/auth';
import { useSettings, useWalletUi } from '../store/settings';

export default function HomePage() {
  const wallet = useAuth((s) => !!s.user && !s.user.is_guest);
  const { mode, fees, prizeShares, referralPercent, walletLive } = useSettings();
  const walletUi = useWalletUi();

  useEffect(() => {
    useSettings.getState().load();
  }, []);

  // 100 each is a round number to show how a duel pays: both stakes, minus the fee.
  const duelStake = 100;
  const duelPayout = duelStake * 2 - Math.floor((duelStake * fees.duel_percent) / 100) * 2;
  const split = prizeShares.map((x) => `${x}%`).join(', ').replace(/, ([^,]*)$/, ' and $1');

  const PRACTICE = [
    { icon: User, color: COLORS.cyan, title: 'Solo rounds', show: true, text: 'Every right answer earns points and XP, and daily quests, a play streak and badges add more.' },
    { icon: Swords, color: COLORS.violet, title: '1v1 duels', show: true, text: 'Race another player on the same questions. The higher score wins, and your duel rating moves up or down.' },
    { icon: Users, color: COLORS.mint, title: 'Prize rooms', show: mode !== 'tournaments', text: 'Five to ten players pick a category and answer the same questions. The best score ranks first.' },
    { icon: Trophy, color: COLORS.amber, title: 'Tournaments', show: mode !== 'rooms', text: 'Daily, weekly and monthly events. Your best round counts, and the top players win points.' },
  ].filter((w) => w.show);

  const WAYS_LIVE = [
    { icon: User, color: COLORS.cyan, title: 'Solo rounds', show: true, text: 'Free, and no wallet needed. Every right answer earns points and XP, and daily quests, a play streak and badges add more. Points have no cash value.' },
    { icon: Swords, color: COLORS.violet, title: '1v1 duels', show: true, text: `Both players stake the same amount of ${COIN}. The higher score takes both stakes minus a ${fees.duel_percent}% fee, so with ${duelStake} each the winner collects ${duelPayout}. A draw returns both stakes minus the fee.` },
    { icon: Users, color: COLORS.mint, title: 'Prize rooms', show: mode !== 'tournaments', text: `Five to ten players pick the same stake and category and answer the same questions. After a ${fees.room_percent}% fee, the top three share the pool: ${split}.` },
    { icon: Trophy, color: COLORS.amber, title: 'Tournaments', show: mode !== 'rooms', text: `Daily, weekly and monthly events. Some are free and pay points. Staked ones pay ${COIN} instead: after a ${fees.tournament_percent}% fee the top three share the pool, ${split}.` },
    { icon: Gift, color: COLORS.hot, title: 'Invite friends', show: referralPercent > 0, text: `Share your link. When a friend you invited plays a staked game, you earn ${referralPercent}% of the fee that game paid the house. It costs your friend nothing.` },
  ].filter((w) => w.show);
  const WAYS = walletLive ? WAYS_LIVE : PRACTICE;

  return (
    <PublicLayout>
      {/* The hero is a working sample of the game, so the pitch and the proof sit side by side. */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:pt-20">
        <div>
          <h1 className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">Every right answer buys you more time.</h1>
          <p className="mt-5 max-w-xl text-lg text-mute">
            {APP_NAME} is a quiz game where the clock is your score. Answer fast, bank seconds, and see how long you can last. {walletLive ? `Play free for points, or stake ${COIN} against other players and win from the prize pool.` : 'Play solo, race other players in duels, rooms and tournaments, and climb the leaderboard. It is all free right now.'}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/lobby" className="btn btn-primary">
              {wallet ? 'Open lobby' : walletLive ? 'Play solo' : 'Start playing'}
            </Link>
            <Link to="/about" className="btn btn-ghost">
              How it works
            </Link>
          </div>
        </div>
        <TimeBankDemo />
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <LiveStats />
      </div>

      <section className="mx-auto mt-20 w-full max-w-6xl px-4 sm:px-6" aria-labelledby="ways-title">
        <h2 id="ways-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
          {walletLive ? 'How you can earn' : 'Ways to play'}
        </h2>
        <ul className="mt-8 divide-y divide-white/10 border-y border-white/10">
          {WAYS.map(({ icon: Icon, color, title, text }) => (
            <li key={title} className="grid gap-3 py-6 sm:grid-cols-[16rem_1fr] sm:items-start sm:gap-8">
              <h3 className="flex items-center gap-3 text-lg font-semibold">
                <span className="grid size-10 place-items-center rounded-xl" style={{ background: `${color}22`, color }}>
                  <Icon size={20} aria-hidden="true" />
                </span>
                {title}
              </h3>
              <p className="max-w-2xl text-mute">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {walletLive && (
      <section className="mx-auto mt-8 w-full max-w-6xl px-4 sm:px-6" aria-labelledby="risk-title">
        <div className="rounded-2xl border border-amber/40 bg-amber/10 p-5 sm:p-6">
          <h2 id="risk-title" className="text-lg font-semibold">
            Know this before you stake
          </h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-mute">
            <li>You can lose what you stake. Prizes depend on how you score and how many players join, so nothing is guaranteed.</li>
            <li>Your stake is only held while you wait. If a game never starts, or too few players finish it, you get your whole stake back and no fee is taken.</li>
            <li>Stake only what you are comfortable losing, and stop if it stops being fun.</li>
          </ul>
        </div>
      </section>
      )}

      <section className="mx-auto mt-20 w-full max-w-6xl px-4 sm:px-6" aria-labelledby="clock-title">
        <div className="glass p-6 sm:p-10">
          <h2 id="clock-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
            How the clock works
          </h2>
          <p className="mt-4 max-w-3xl text-lg leading-relaxed text-mute">
            You start with {RULES.startSeconds} seconds. A right answer adds {RULES.bonusSeconds.easy}, {RULES.bonusSeconds.medium} or {RULES.bonusSeconds.hard} seconds depending on how hard the question is, and a wrong one costs {RULES.penaltySeconds}. Your bank
            can grow up to {RULES.maxSeconds} seconds. The round ends when it hits zero, and in the last {RULES.doubleUnderSeconds} seconds right answers score double.
          </p>
          <p className="mt-4 max-w-3xl text-mute">The server keeps the clock, so everyone plays by the same rules.</p>
        </div>
      </section>

      <section className="mx-auto mt-20 w-full max-w-6xl px-4 text-center sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Ready for your first round?</h2>
        <p className="mx-auto mt-3 max-w-xl text-mute">{walletLive ? 'Solo play is free and needs no wallet. Connect a Solana wallet to play duels, rooms and tournaments.' : 'Everything is free to play right now, and no wallet is needed.'}</p>
        <Link to={wallet || !walletUi ? '/lobby' : '/login'} className="btn btn-primary mt-7">
          {wallet || !walletUi ? 'Open lobby' : 'Connect your wallet'}
        </Link>
      </section>
    </PublicLayout>
  );
}
