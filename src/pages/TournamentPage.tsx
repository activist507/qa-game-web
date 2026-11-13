import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Coins, Play } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { COIN, coins } from '../config';
import { ApiError, api } from '../lib/api';
import { formatSpan, ordinal } from '../lib/format';
import type { TournamentDetail } from '../lib/types';
import { useCountdown } from '../lib/useCountdown';
import { useAuth } from '../store/auth';
import { useGame } from '../store/game';
import { TYPE_COLOR } from './TournamentsPage';

const REFRESH_MS = 10_000;
const WAITING_REFRESH_MS = 4_000;

export default function TournamentPage() {
  const nav = useNavigate();
  const id = Number(useParams().id);
  const me = useAuth((s) => s.user)!;

  const [t, setT] = useState<TournamentDetail | null>(null);
  const [at, setAt] = useState(0);
  const [missing, setMissing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api
      .tournament(id)
      .then((r) => {
        setT(r.data);
        setAt(performance.now());
      })
      .catch((e) => e instanceof ApiError && e.status === 404 && setMissing(true));

  // The board is live: keep it fresh while the tournament runs.
  useEffect(() => {
    load();
    // While a staked tournament waits for players, check more often so it starts as soon as the last one joins.
    const waiting = !!t && t.stake > 0 && !t.started && t.status === 'open';
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, waiting ? WAITING_REFRESH_MS : REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [id, t?.stake, t?.started, t?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = useCountdown(t?.ends_in_ms ?? 0, at, t?.status === 'open');

  // The clock reached zero: ask the server so the page flips to "closed" and shows prizes.
  useEffect(() => {
    if (t?.status === 'open' && left <= 0 && at > 0) {
      const timer = window.setTimeout(load, 6000);
      return () => window.clearTimeout(timer);
    }
  }, [t?.status, left <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  async function enter(leaving: boolean) {
    setStarting(true);
    setError(null);
    try {
      if (leaving) await api.tournamentLeave(id);
      else await api.tournamentJoin(id);
      await load();
      await useAuth.getState().refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setStarting(false);
    }
  }

  async function play() {
    setStarting(true);
    setError(null);
    try {
      await useGame.getState().startTournament(id);
      nav('/play');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      setStarting(false);
      load();
    }
  }

  if (missing) {
    return (
      <>
        <Backdrop />
        <main className="mx-auto w-full max-w-md px-4 pt-24 text-center">
          <p className="font-semibold">That tournament does not exist.</p>
          <button onClick={() => nav('/tournaments')} className="btn btn-ghost mt-4 min-h-11 px-5">
            Back to tournaments
          </button>
        </main>
      </>
    );
  }
  if (!t) return <Backdrop />;

  const color = TYPE_COLOR[t.type];
  const open = t.status === 'open' && left > 0;
  const outsideBoard = t.me?.rank && !t.leaderboard.some((r) => r.username === me.username);
  const hasPrizes = t.leaderboard.some((r) => r.prize_points > 0 || (r.prize_coins ?? 0) > 0);
  const staked = t.stake > 0;
  const joined = !!t.me?.joined || (!!t.me && staked);
  const pool = t.coin_prizes.reduce((a, b) => a + b, 0);
  const full = staked && t.max_players > 0 && (t.joined ?? 0) >= t.max_players;
  const canPlay = !staked || (joined && t.started);

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
        <button onClick={() => nav('/tournaments')} className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Tournaments
        </button>

        <header className="mt-8">
          <p className="text-sm font-medium" style={{ color }}>
            {t.category.name}
          </p>
          <h1 className="text-3xl font-bold tracking-tight">{t.name}</h1>
          <p className="mt-1 text-mute">
            {t.status === 'closed' ? 'Final results' : open ? <>Ends in <span className="font-mono tabular-nums text-ink">{formatSpan(left)}</span></> : 'Closing, results are being counted'}
          </p>
        </header>

        <section className="mt-6 grid gap-4 sm:grid-cols-2" aria-label="Prizes and your standing">
          <div className="glass p-5">
            {staked ? (
              <>
                <p className="font-mono text-4xl font-semibold tabular-nums">{pool.toLocaleString()}</p>
                <p className="text-sm text-mute">{COIN} in the pool so far</p>
                <p className="mt-3 font-mono text-sm tabular-nums text-mute">{t.coin_prizes.map((p, i) => `${ordinal(i + 1)} ${p.toLocaleString()}`).join(', ')}</p>
                <p className="mt-2 text-xs text-mute">
                  Your {coins(t.stake)} stake is only held until the tournament ends. It needs {t.min_players} players to start{t.max_players > 0 ? ` and takes up to ${t.max_players}` : ''}. When it closes, a fee of {coins(t.entry_fee)} per player is taken and the top three share the rest: 50%, 30% and 20%. If it never gets the players, or fewer than 2 score, everyone gets their whole stake back with no fee. Join and do not play, and you lose your stake.
                </p>
              </>
            ) : (
              <>
                <p className="font-mono text-4xl font-semibold tabular-nums">{t.prize_pool.toLocaleString()}</p>
                <p className="text-sm text-mute">points in the pool</p>
                <p className="mt-3 font-mono text-sm tabular-nums text-mute">
                  {t.prizes.map((p, i) => `${ordinal(i + 1)} ${p.toLocaleString()}`).join(', ')}
                </p>
                <p className="mt-2 text-xs text-mute">Top 10 share the pool. It pays out when at least 3 players have scored.</p>
              </>
            )}
          </div>

          <div className="glass flex flex-col p-5">
            {staked && !joined ? (
              <>
                <p className="font-semibold">{full ? 'This tournament is full' : `Join for ${coins(t.stake)}`}</p>
                <p className="mt-1 text-sm text-mute" role="status">
                  {t.joined ?? 0} joined, {t.min_players} needed to start. You can play as soon as it starts.
                </p>
              </>
            ) : staked && !t.started ? (
              <>
                <p className="font-semibold">You are in</p>
                <p className="mt-1 text-sm text-mute" role="status">
                  Waiting for players: {t.joined} of {t.min_players}. Play opens when the last one joins.
                </p>
              </>
            ) : t.me ? (
              <>
                <p className="text-sm text-mute">Your best</p>
                <p className="font-mono text-4xl font-semibold tabular-nums">{t.me.best_score.toLocaleString()}</p>
                <p className="mt-1 text-sm text-mute">
                  {t.me.rank ? `${ordinal(t.me.rank)} place` : 'Not ranked yet'}
                  {t.status === 'closed' && t.me.prize_points > 0 && <span className="text-mint">, won {t.me.prize_points.toLocaleString()} points</span>}
                  {t.status === 'closed' && (t.me.prize_coins ?? 0) > 0 && <span className="text-mint">, won {coins(t.me.prize_coins!)}</span>}
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold">You have not played yet</p>
                <p className="mt-1 text-sm text-mute">Your first attempt enters you. It's free.</p>
              </>
            )}

            {open && staked && !joined && (
              <div className="mt-auto pt-4">
                {error && (
                  <p role="alert" className="mb-2 text-sm text-hot">
                    {error}
                  </p>
                )}
                <button onClick={() => enter(false)} disabled={starting || full || (me.balance ?? 0) < t.stake} className="btn btn-primary min-h-12 w-full">
                  <Coins size={16} aria-hidden="true" />
                  {starting ? 'Joining…' : `Join for ${coins(t.stake)}`}
                </button>
                {(me.balance ?? 0) < t.stake && <p className="mt-2 text-center text-sm text-mute">Your balance is {coins(me.balance ?? 0)}, which is too low.</p>}
              </div>
            )}

            {open && staked && joined && !t.started && (
              <div className="mt-auto pt-4">
                {error && (
                  <p role="alert" className="mb-2 text-sm text-hot">
                    {error}
                  </p>
                )}
                <button onClick={() => enter(true)} disabled={starting} className="btn btn-ghost min-h-11 w-full">
                  Leave and get my whole stake back
                </button>
              </div>
            )}

            {open && canPlay && (
              <div className="mt-auto pt-4">
                {error && (
                  <p role="alert" className="mb-2 text-sm text-hot">
                    {error}
                  </p>
                )}
                <button onClick={play} disabled={starting || (t.me?.attempts_left ?? t.max_attempts) <= 0} className="btn btn-primary min-h-12 w-full">
                  <Play size={16} aria-hidden="true" />
                  {(t.me?.attempts_left ?? t.max_attempts) <= 0 ? 'No attempts left' : starting ? 'Starting…' : 'Play an attempt'}
                </button>
                <p className="mt-2 text-center font-mono text-sm tabular-nums text-mute">
                  {t.me?.attempts_left ?? t.max_attempts} of {t.max_attempts} attempts left
                </p>
              </div>
            )}
          </div>
        </section>

        <h2 className="mb-3 mt-10 text-lg font-semibold">Leaderboard</h2>
        {t.leaderboard.length === 0 ? (
          <div className="glass p-6">
            <p className="font-semibold">No scores yet</p>
            <p className="mt-1 text-sm text-mute">Be the first on the board.</p>
          </div>
        ) : (
          <div className="glass overflow-hidden">
            <table className="w-full text-left">
              <caption className="sr-only">Top scores in {t.name}</caption>
              <thead className="text-sm text-mute">
                <tr className="border-b border-white/8">
                  <th scope="col" className="w-14 px-4 py-3 font-medium">Rank</th>
                  <th scope="col" className="px-2 py-3 font-medium">Player</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Score</th>
                  {hasPrizes && <th scope="col" className="px-4 py-3 text-right font-medium">Prize</th>}
                </tr>
              </thead>
              <tbody>
                {t.leaderboard.map((r) => {
                  const mine = r.username === me.username;
                  return (
                    <tr key={r.user_id} className={mine ? 'bg-violet/12' : undefined} aria-current={mine ? 'true' : undefined}>
                      <td className="px-4 py-3 font-mono tabular-nums" style={{ color: r.rank <= 3 ? color : undefined }}>
                        {r.rank}
                      </td>
                      <td className="px-2 py-3">
                        <span className="font-medium">{r.username}</span>
                        <span className="ml-2 text-sm text-mute">level {r.level}</span>
                        {mine && <span className="ml-2 text-sm text-violet">you</span>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{r.best_score.toLocaleString()}</td>
                      {hasPrizes && <td className="px-4 py-3 text-right font-mono tabular-nums text-mint">{(r.prize_coins ?? 0) > 0 ? `+${r.prize_coins!.toLocaleString()} ${COIN}` : r.prize_points > 0 ? `+${r.prize_points.toLocaleString()}` : ''}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {outsideBoard && t.me && (
              <p className="border-t border-white/8 bg-violet/12 px-4 py-3 font-mono text-sm tabular-nums">
                You: {ordinal(t.me.rank!)}, {t.me.best_score.toLocaleString()}
              </p>
            )}
          </div>
        )}
      </main>
    </>
  );
}
