import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Trophy } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { COLORS } from '../config';
import { api } from '../lib/api';
import { formatSpan, ordinal } from '../lib/format';
import type { Tournament, TournamentType } from '../lib/types';
import { useCountdown } from '../lib/useCountdown';
import { useSettings } from '../store/settings';
import { COIN } from '../config';

export const TYPE_COLOR: Record<TournamentType, string> = { daily: COLORS.cyan, weekly: COLORS.violet, monthly: COLORS.amber };

export default function TournamentsPage() {
  const nav = useNavigate();
  const [data, setData] = useState<{ open: Tournament[]; closed: Tournament[]; at: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const mode = useSettings((s) => s.mode);
  useEffect(() => {
    useSettings.getState().load();
  }, []);

  useEffect(() => {
    api
      .tournaments()
      .then((r) => setData({ ...r.data, at: performance.now() }))
      .catch(() => setFailed(true));
  }, []);

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-5 sm:px-6">
        <button onClick={() => nav('/lobby')} className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Lobby
        </button>

        <div className="mt-8 flex items-center gap-4">
          <span className="grid size-12 place-items-center rounded-xl bg-amber/15 text-amber">
            <Trophy size={24} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Tournaments</h1>
            <p className="text-mute">Everyone gets the same questions. Your best attempt counts. Prizes are paid in points.</p>
          </div>
        </div>

        {failed && (
          <p role="alert" className="mt-6 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            Couldn't load tournaments. Refresh to try again.
          </p>
        )}

        {!data && !failed && (
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="glass h-64 animate-pulse" />
            ))}
          </div>
        )}

        {mode === 'rooms' && (
          <div className="glass mt-6 p-6" role="status">
            <p className="font-semibold">Tournaments are switched off right now</p>
            <p className="mt-1 text-sm text-mute">Prize rooms are open instead.</p>
            <Link to="/rooms" className="btn btn-primary mt-4">
              Go to prize rooms
            </Link>
          </div>
        )}

        {mode !== 'rooms' && data && data.open.length === 0 && (
          <div className="glass mt-6 p-6">
            <p className="font-semibold">No tournament is open right now</p>
            <p className="mt-1 text-sm text-mute">Tournaments need a category with at least 20 live questions. Check back soon.</p>
          </div>
        )}

        {mode !== 'rooms' && data && data.open.length > 0 && (
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {data.open.map((t) => (
              <OpenCard key={t.id} t={t} at={data.at} />
            ))}
          </div>
        )}

        {mode !== 'rooms' && data && data.closed.length > 0 && (
          <>
            <h2 className="mb-3 mt-10 text-lg font-semibold text-ink/80">Latest results</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {data.closed.map((t) => (
                <Link key={t.id} to={`/tournaments/${t.id}`} className="glass flex flex-col gap-1 p-4 transition-all hover:-translate-y-0.5">
                  <p className="font-semibold">{t.name}</p>
                  <p className="text-sm text-mute">
                    {t.category.name}, {t.entrants} players
                  </p>
                  <p className="mt-2 font-mono text-sm tabular-nums text-mute">
                    {t.me?.rank ? (
                      <>
                        You placed {ordinal(t.me.rank)}
                        {t.me.prize_points > 0 && <span className="text-mint">, won {t.me.prize_points.toLocaleString()} points</span>}
                      </>
                    ) : (
                      'You did not play'
                    )}
                  </p>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}

function OpenCard({ t, at }: { t: Tournament; at: number }) {
  const left = useCountdown(t.ends_in_ms, at, true);
  const color = TYPE_COLOR[t.type];

  return (
    <Link to={`/tournaments/${t.id}`} className="glass group relative flex min-h-64 flex-col p-5 transition-all hover:-translate-y-0.5" style={{ ['--c' as string]: color }}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[20px] opacity-0 transition-opacity group-hover:opacity-100" style={{ boxShadow: `0 0 0 1px ${color}, 0 14px 50px -16px ${color}` }} />
      <p className="text-sm font-medium" style={{ color }}>
        {t.type === 'daily' ? 'Daily' : t.type === 'weekly' ? 'Weekly' : 'Monthly'}
      </p>
      <h2 className="mt-1 text-xl font-semibold">{t.name}</h2>
      <p className="text-sm text-mute">{t.category.name}</p>

      {t.stake > 0 ? (
        <>
          <p className="mt-5 font-mono text-4xl font-semibold tabular-nums">{t.stake.toLocaleString()}</p>
          <p className="text-sm text-mute">{COIN} to enter</p>
        </>
      ) : (
        <>
          <p className="mt-5 font-mono text-4xl font-semibold tabular-nums">{t.prize_pool.toLocaleString()}</p>
          <p className="text-sm text-mute">points in the pool</p>
        </>
      )}

      <p className="mt-4 text-sm text-mute">
        Ends in <span className="font-mono tabular-nums text-ink">{formatSpan(left)}</span>
      </p>

      <p className="mt-auto pt-4 text-sm">
        {t.stake > 0 && !t.me ? (
          <span className="text-mute">
            {t.joined ?? 0} joined, {t.min_players} needed{t.max_players > 0 ? `, ${t.max_players} max` : ''}
          </span>
        ) : t.stake > 0 && !t.started ? (
          <span className="text-mute">You are in. Waiting for players: {t.joined} of {t.min_players}</span>
        ) : t.me ? (
          <span className="font-mono tabular-nums text-mute">
            {t.me.attempts_left} of {t.max_attempts} attempts left
            {t.me.rank ? <span style={{ color }}>, you are {ordinal(t.me.rank)}</span> : ''}
          </span>
        ) : (
          <span className="text-mute">{t.max_attempts} attempts, free to enter</span>
        )}
      </p>
    </Link>
  );
}
