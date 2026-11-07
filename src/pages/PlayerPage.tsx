import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award, Flame, Swords } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { BadgeIcon } from '../components/BadgeIcon';
import { RankBadge } from '../components/RankBadge';
import { COLORS, rankFor } from '../config';
import { ApiError, api } from '../lib/api';
import type { PlayerProfile } from '../lib/types';

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="glass p-4 text-center">
      <dd className="font-mono text-2xl font-semibold tabular-nums" style={{ color }}>
        {value}
      </dd>
      <dt className="mt-1 text-sm text-mute">{label}</dt>
    </div>
  );
}

export default function PlayerPage() {
  const nav = useNavigate();
  const { username = '' } = useParams();
  const [p, setP] = useState<PlayerProfile | null>(null);
  const [error, setError] = useState<'missing' | 'failed' | null>(null);

  useEffect(() => {
    let live = true;
    setP(null);
    setError(null);
    api
      .player(username)
      .then((r) => live && setP(r.data))
      .catch((e) => live && setError(e instanceof ApiError && e.status === 404 ? 'missing' : 'failed'));
    return () => {
      live = false;
    };
  }, [username]);

  const num = (n: number | null, suffix = '') => (n === null ? '–' : `${n.toLocaleString()}${suffix}`);
  const joined = p?.joined_at ? new Date(p.joined_at + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
        <button onClick={() => nav(-1)} className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Back
        </button>

        {error === 'missing' && (
          <div className="glass mt-8 p-6">
            <p className="font-semibold">No player called "{username}"</p>
            <p className="mt-1 text-sm text-mute">
              Check the spelling, or find players on the <Link to="/leaderboard" className="text-cyan underline">leaderboard</Link>.
            </p>
          </div>
        )}
        {error === 'failed' && (
          <p role="alert" className="mt-8 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            Couldn't load this profile. Refresh to try again.
          </p>
        )}
        {!p && !error && <div className="glass mt-8 h-72 animate-pulse" aria-hidden="true" />}

        {p && (
          <>
            <header className="glass mt-8 flex items-center gap-5 p-5 sm:p-6">
              <RankBadge level={p.level} size={72} />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-2xl font-bold tracking-tight">{p.username}</h1>
                <p className="text-mute">
                  {rankFor(p.level).name}, level {p.level} · {p.xp.toLocaleString()} XP
                </p>
                {joined && <p className="text-sm text-mute">Playing since {joined}</p>}
              </div>
              <div className="text-right">
                <p className="font-mono text-2xl font-semibold tabular-nums">{p.rank_all_time ? `#${p.rank_all_time.toLocaleString()}` : '–'}</p>
                <p className="text-sm text-mute">all time</p>
              </div>
            </header>

            <h2 className="mb-3 mt-8 text-lg font-semibold text-ink/80">Solo</h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Rounds played" value={num(p.rounds_played)} />
              <Stat label="Accuracy" value={num(p.accuracy, '%')} color={COLORS.mint} />
              <Stat label="Best score" value={num(p.best_score)} color={COLORS.violet} />
              <Stat label="Best combo" value={num(p.best_combo)} color={COLORS.cyan} />
            </dl>
            <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-mute">
              {p.favourite_category && <span>Plays {p.favourite_category} most</span>}
              <span className="flex items-center gap-1.5">
                <Flame size={15} aria-hidden="true" style={{ color: COLORS.amber }} /> Best streak {p.best_streak_days} {p.best_streak_days === 1 ? 'day' : 'days'}
              </span>
              {p.rank_this_week && <span>#{p.rank_this_week.toLocaleString()} this week</span>}
            </p>

            <h2 className="mb-3 mt-8 flex items-center gap-2 text-lg font-semibold text-ink/80">
              <Swords size={18} aria-hidden="true" /> Duels
            </h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Rating" value={p.duels.rating.toLocaleString()} color={COLORS.violet} />
              <Stat label="Won" value={num(p.duels.won)} color={COLORS.mint} />
              <Stat label="Lost" value={num(p.duels.lost)} color={COLORS.hot} />
              <Stat label="Win rate" value={num(p.duels.win_rate, '%')} />
            </dl>

            <h2 className="mb-3 mt-8 flex items-center gap-2 text-lg font-semibold text-ink/80">
              <Award size={18} aria-hidden="true" /> Badges
              <span className="font-mono text-sm font-normal text-mute">
                {p.badges.unlocked}/{p.badges.total}
              </span>
            </h2>
            {p.badges.items.length === 0 ? (
              <p className="text-sm text-mute">No badges yet.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {p.badges.items.map((b) => (
                  <li key={b.key} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-2 pr-3 text-sm">
                    <BadgeIcon name={b.icon} size={16} className="text-amber" />
                    {b.title}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </>
  );
}
