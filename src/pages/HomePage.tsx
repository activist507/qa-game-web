import { Link } from 'react-router-dom';
import { Swords, Trophy, User, Award } from 'lucide-react';
import { LiveStats } from '../components/LiveStats';
import { PublicLayout } from '../components/PublicLayout';
import { TimeBankDemo } from '../components/TimeBankDemo';
import { APP_NAME, COLORS, RULES } from '../config';
import { useAuth } from '../store/auth';

const WAYS = [
  { icon: User, color: COLORS.cyan, title: 'Solo rounds', text: 'Pick a category and see how long one time bank can last. Harder questions pay more points and more seconds.' },
  { icon: Swords, color: COLORS.violet, title: '1v1 duels', text: 'Get matched with a player near your rating and answer the same questions. The higher score wins, and your rating moves.' },
  { icon: Trophy, color: COLORS.amber, title: 'Tournaments', text: 'Daily, weekly and monthly events with a prize pool of points. Every player gets the same questions.' },
  { icon: Award, color: COLORS.mint, title: 'Quests and badges', text: 'Three daily quests, a play streak and badges for milestones. Each one pays points.' },
] as const;

export default function HomePage() {
  const signedIn = useAuth((s) => s.status === 'in');

  return (
    <PublicLayout>
      {/* The hero is a working sample of the game, so the pitch and the proof sit side by side. */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:pt-20">
        <div>
          <h1 className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">Every right answer buys you more time.</h1>
          <p className="mt-5 max-w-xl text-lg text-mute">
            {APP_NAME} is a quiz game where the clock is your score. Answer fast, bank seconds, and see how long you can last. It is free to play, and you can earn points as you go.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={signedIn ? '/' : '/login'} className="btn btn-primary">
              {signedIn ? 'Open lobby' : 'Play free'}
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
          Four ways to play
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
        <p className="mx-auto mt-3 max-w-xl text-mute">Create an account in under a minute. There is nothing to pay, and points have no cash value.</p>
        <Link to={signedIn ? '/' : '/login'} className="btn btn-primary mt-7">
          {signedIn ? 'Open lobby' : 'Create your account'}
        </Link>
      </section>
    </PublicLayout>
  );
}
