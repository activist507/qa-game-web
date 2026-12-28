import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Coins, Play, Users } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { CATEGORY_STYLE, COIN, COLORS, coins } from '../config';
import { ApiError, api } from '../lib/api';
import { formatSpan, ordinal } from '../lib/format';
import type { RoomSummary, RoomsOverview } from '../lib/types';
import { useCountdown } from '../lib/useCountdown';
import { useAuth } from '../store/auth';
import { useCategories } from '../store/categories';
import { useGame } from '../store/game';
import { useSettings } from '../store/settings';

/** Prize rooms: stake, wait for 5 to 10 players, play the same questions once, top three share the pool. */
export default function RoomsPage() {
  const nav = useNavigate();
  const user = useAuth((s) => s.user)!;
  const [data, setData] = useState<{ o: RoomsOverview; at: number } | null>(null);
  const [stake, setStake] = useState<number | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const categories = useCategories((s) => s.categories);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mode = useSettings((s) => s.mode);
  const live = useSettings((s) => s.walletLive);
  useEffect(() => {
    useSettings.getState().load();
    useCategories.getState().load();
  }, []);

  const load = useCallback(async () => {
    try {
      const { data: o } = await api.rooms();
      setData({ o, at: performance.now() });
      setStake((s) => (s !== null && o.stakes.includes(s) ? s : o.stakes[0] ?? null));
    } catch {
      /* the next poll tries again */
    }
  }, []);

  useEffect(() => {
    load();
    useAuth.getState().refresh();
  }, [load]);

  const inRoom = !!data?.o.mine;
  useEffect(() => {
    const id = window.setInterval(load, inRoom ? 2000 : 6000);
    return () => window.clearInterval(id);
  }, [load, inRoom]);

  // Money lands in the balance when a room closes.
  const settledCount = data?.o.recent.filter((r) => r.status === 'settled').length ?? 0;
  useEffect(() => {
    useAuth.getState().refresh();
  }, [settledCount, inRoom]);

  async function join() {
    if (stake === null || category === null) return;
    setBusy(true);
    setError(null);
    try {
      await api.roomJoin(stake, category);
      await load();
      await useAuth.getState().refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function leave(id: number) {
    setBusy(true);
    setError(null);
    try {
      await api.roomLeave(id);
      await load();
      await useAuth.getState().refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function play(id: number) {
    setBusy(true);
    setError(null);
    try {
      await useGame.getState().startRoom(id);
      nav('/play');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  }

  const o = data?.o;

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
        <button onClick={() => nav('/lobby')} className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Lobby
        </button>

        <div className="mt-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-xl bg-amber/15 text-amber">
              <Users size={24} aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Prize rooms</h1>
              <p className="text-mute">Same questions for everyone. One round each. Top three win.</p>
            </div>
          </div>
          {live && (
            <div className="text-right">
              <p className="font-mono text-2xl font-semibold tabular-nums">{(user.balance ?? 0).toLocaleString()}</p>
              <p className="text-sm text-mute">{COIN}</p>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-5 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            {error}
          </p>
        )}

        {!o && <div className="glass mt-6 h-40 animate-pulse" />}

        {o?.mine && <MyRoom room={o.mine} at={data!.at} busy={busy} onLeave={() => leave(o.mine!.id)} onPlay={() => play(o.mine!.id)} />}

        {o && !o.mine && mode === 'tournaments' && (
          <div className="glass mt-6 p-6" role="status">
            <p className="font-semibold">Prize rooms are switched off right now</p>
            <p className="mt-1 text-sm text-mute">Tournaments are open instead.</p>
            <Link to="/tournaments" className="btn btn-primary mt-4">
              Go to tournaments
            </Link>
          </div>
        )}

        {o && !o.mine && mode !== 'tournaments' && (
          <section className="glass mt-6 p-5 sm:p-6" aria-label="Join a room">
            <h2 className="text-lg font-semibold">{live ? 'Pick your stake' : 'Free practice rooms'}</h2>
            {!live && <p className="mt-1 text-sm text-mute">Practice mode is on. Rooms are free, and no coins are won or lost.</p>}
            <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Stake amount">
              {o.stakes.map((v) => (
                <button key={v} role="radio" aria-checked={stake === v} onClick={() => setStake(v)} disabled={v > (user.balance ?? 0)} className={`min-h-10 rounded-lg border px-4 font-mono text-sm tabular-nums transition-colors disabled:opacity-40 ${stake === v ? 'border-amber bg-amber/15 text-ink' : 'border-white/10 text-mute hover:text-ink'}`}>
                  {v === 0 ? 'Free' : v.toLocaleString()}
                </button>
              ))}
            </div>

            <h2 className="mt-6 text-lg font-semibold">Pick a category</h2>
            <p className="mt-1 text-sm text-mute">You share a room with players who picked the same stake and category.</p>
            <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Category">
              {categories === null
                ? [0, 1, 2, 3].map((i) => <div key={i} className="glass h-14 animate-pulse" />)
                : categories.map((c) => {
                    const color = (CATEGORY_STYLE[c.slug] ?? { color: '#8b5cf6' }).color;
                    const short = c.questions_count < 10;
                    return (
                      <button key={c.id} role="radio" aria-checked={category === c.slug} onClick={() => setCategory(c.slug)} disabled={short} className={`min-h-12 rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:opacity-40 ${category === c.slug ? 'text-ink' : 'border-white/10 text-mute hover:text-ink'}`} style={category === c.slug ? { borderColor: color, background: `${color}22` } : undefined}>
                        <span className="block font-semibold">{c.name}</span>
                        {short && <span className="block text-xs">Not enough questions yet</span>}
                      </button>
                    );
                  })}
            </div>

            {stake !== null && <Preview stake={stake} o={o} />}

            <button onClick={join} disabled={busy || stake === null || category === null || stake > (user.balance ?? 0)} className="btn btn-primary mt-5 w-full sm:w-auto">
              <Coins size={16} aria-hidden="true" />
              {busy ? 'Joining…' : stake === null ? 'Join a room' : category === null ? 'Pick a category' : stake === 0 ? 'Join a free room' : `Join a room for ${coins(stake)}`}
            </button>
            {stake !== null && stake > (user.balance ?? 0) && <p className="mt-2 text-sm text-mute">Your balance is too low for this stake.</p>}
          </section>
        )}

        {o && !o.mine && mode !== 'tournaments' && o.open.length > 0 && (
          <section className="mt-8" aria-label="Rooms waiting for players">
            <h2 className="mb-3 text-lg font-semibold">Rooms waiting for players</h2>
            <ul className="space-y-2">
              {o.open.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => {
                      setStake(r.stake);
                      if (r.category.slug) setCategory(r.category.slug);
                    }}
                    className="glass flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {r.category.name} <span className="text-mute">· {r.stake > 0 ? coins(r.stake) : 'Free'}</span>
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-mute">
                      {r.player_count}/{r.max_players}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-mute">Tap a room to pick its stake and category, then join.</p>
          </section>
        )}

        {o && o.recent.length > 0 && (
          <section className="mt-8" aria-label="Recent rooms">
            <h2 className="mb-3 text-lg font-semibold">Recent rooms</h2>
            <ul className="space-y-2">
              {o.recent.map((r) => (
                <li key={r.id} className="glass flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      Room #{r.id} <span className="font-normal text-mute">· {r.stake > 0 ? `${coins(r.stake)} stake` : 'free'} · {r.player_count} players</span>
                    </p>
                    <p className="text-sm text-mute">{r.status === 'cancelled' ? r.stake > 0 ? 'Cancelled. Your whole stake was returned and no fee was taken.' : 'Cancelled. Not enough players finished.' : r.me?.rank ? `You finished ${ordinal(r.me.rank)}.` : 'You did not place.'}</p>
                  </div>
                  <p className="font-mono text-sm tabular-nums" style={{ color: r.me && r.me.payout > r.stake ? COLORS.mint : r.status === 'settled' ? COLORS.hot : undefined }}>
                    {r.stake > 0 && (() => {
                      const net = r.status === 'settled' ? (r.me?.payout ?? 0) - r.stake : 0;
                      return (net >= 0 ? '+' : '−') + Math.abs(net).toLocaleString();
                    })()}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}

/** What 1st, 2nd and 3rd would win if the room fills up. */
function Preview({ stake, o }: { stake: number; o: RoomsOverview }) {
  if (stake === 0) {
    return (
      <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-4 text-sm">
        <p className="text-mute">
          {o.limits.min_players} to {o.limits.max_players} players. The room starts when it is full, or when the timer ends with at least {o.limits.min_players}. Everyone plays the same questions, and the best score ranks first. No coins are won or lost.
        </p>
      </div>
    );
  }

  const entry = Math.floor((stake * o.fee_percent) / 100);
  const pool = (stake - entry) * o.limits.max_players;
  const sum = o.prize_shares.reduce((a, b) => a + b, 0);
  const parts = o.prize_shares.map((s) => Math.floor((pool * s) / sum));
  parts[0] += pool - parts.reduce((a, b) => a + b, 0);

  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-4 text-sm">
      <p className="text-mute">
        {o.limits.min_players} to {o.limits.max_players} players. The room starts when it is full, or when the timer ends with at least {o.limits.min_players}. With fewer, everyone is refunded.
      </p>
      <p className="mt-3 text-mute">
        Your stake is only held while you wait. Leave, or have the room fall through, and all of it comes back. Once the room has been played, a {o.fee_percent}% fee ({coins(entry)} per player) is taken from the pool and the rest is shared out. If you join and do not play, you lose your stake.
      </p>
      <p className="mt-3 font-mono tabular-nums">
        With {o.limits.max_players} players the prize pool is {coins(pool)}: {parts.map((p, i) => `${ordinal(i + 1)} ${p.toLocaleString()}`).join(', ')}.
      </p>
    </div>
  );
}

function MyRoom({ room, at, busy, onLeave, onPlay }: { room: RoomSummary; at: number; busy: boolean; onLeave: () => void; onPlay: () => void }) {
  const open = room.status === 'open';
  const left = useCountdown(open ? room.fill_ends_in_ms : room.play_ends_in_ms, at, true);
  const need = Math.max(0, room.min_players - room.player_count);

  return (
    <section className="glass mt-6 p-5 sm:p-6" aria-label="Your room">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">
          Room #{room.id} <span className="font-normal text-mute">· {room.category.name} · {room.stake > 0 ? `${coins(room.stake)} stake` : 'free'}</span>
        </h2>
        <p className="font-mono text-2xl font-semibold tabular-nums" role="timer" aria-live="off">
          {formatSpan(left)}
        </p>
      </div>
      <p className="mt-1 text-sm text-mute" role="status">
        {open
          ? need > 0
            ? `Waiting for players: ${room.player_count} of ${room.max_players}. ${need} more needed to start, or you are refunded when the timer ends.`
            : `${room.player_count} of ${room.max_players} players. Starts when full or when the timer ends.`
          : room.me?.played
            ? 'Your score is in. Prizes are paid when the room closes.'
            : 'The room has started. Play your round before the time runs out.'}
      </p>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Players">
        {room.players.map((p) => (
          <li key={p.username} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${p.you ? 'border-amber/50 bg-amber/10' : 'border-white/10'}`}>
            <span className="truncate">{p.you ? `${p.username} (you)` : p.username}</span>
            {!open && <span className="font-mono text-xs text-mute">{p.played ? 'played' : 'not yet'}</span>}
          </li>
        ))}
      </ul>

      <p className="mt-4 font-mono text-sm tabular-nums text-mute">
        Prize pool {coins(room.pool)} · prizes now: {room.prizes.map((p, i) => `${ordinal(i + 1)} ${p.toLocaleString()}`).join(', ')}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {open ? (
          <>
            <button onClick={onLeave} disabled={busy} className="btn btn-ghost">
              Leave the room
            </button>
            <span className="text-sm text-mute">{room.stake > 0 ? `You get back all ${coins(room.stake)}. Once the room starts, leaving forfeits your stake.` : 'Nothing is at stake. You can leave any time before it starts.'}</span>
          </>
        ) : (
          room.me?.can_play && (
            <button onClick={onPlay} disabled={busy} className="btn btn-primary min-h-12">
              <Play size={16} aria-hidden="true" /> {busy ? 'Starting…' : 'Play your round'}
            </button>
          )
        )}
      </div>
    </section>
  );
}
