import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Medal } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { RankBadge } from '../components/RankBadge';
import { COLORS } from '../config';
import { api } from '../lib/api';
import type { Board, BoardPeriod } from '../lib/types';
import { useAuth } from '../store/auth';

const TABS: { id: BoardPeriod; label: string; blurb: string }[] = [
  { id: 'week', label: 'This week', blurb: 'XP earned since Monday.' },
  { id: 'month', label: 'This month', blurb: 'XP earned since the 1st.' },
  { id: 'all', label: 'All time', blurb: 'Total XP.' },
  { id: 'duels', label: 'Duels', blurb: 'Duel rating, for players with at least one duel.' },
];

const PODIUM = [COLORS.amber, '#c7d0e0', '#d08a52'];

export default function LeaderboardPage() {
  const nav = useNavigate();
  const me = useAuth((s) => s.user);
  const [period, setPeriod] = useState<BoardPeriod>('week');
  const [boards, setBoards] = useState<Partial<Record<BoardPeriod, Board>>>({});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setFailed(false);
    api
      .leaderboard(period)
      .then((r) => live && setBoards((b) => ({ ...b, [period]: r.data })))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [period]);

  const board = boards[period];
  const tab = TABS.find((t) => t.id === period)!;
  const unit = board?.metric === 'rating' ? 'rating' : 'XP';
  const onBoard = board?.entries.some((e) => e.username === me?.username) ?? false;

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
        <button onClick={() => nav('/lobby')} className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Lobby
        </button>

        <div className="mt-8 flex items-center gap-4">
          <span className="grid size-12 place-items-center rounded-xl bg-cyan/15 text-cyan">
            <Medal size={24} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Leaderboard</h1>
            <p className="text-mute">{tab.blurb}</p>
          </div>
        </div>

        <div role="tablist" aria-label="Leaderboard period" className="mt-6 flex gap-1 overflow-x-auto rounded-xl border border-white/8 bg-white/[0.03] p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={period === t.id}
              onClick={() => setPeriod(t.id)}
              className={`min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-lg px-1.5 text-[13px] sm:px-3 sm:text-sm font-medium transition-colors ${period === t.id ? 'bg-white/12 text-ink' : 'text-mute hover:text-ink'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {failed && (
          <p role="alert" className="mt-6 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            Couldn't load the leaderboard. Pick a tab again to retry.
          </p>
        )}

        {!board && !failed && <div className="glass mt-4 h-96 animate-pulse" aria-hidden="true" />}

        {board && board.entries.length === 0 && (
          <div className="glass mt-4 p-6">
            <p className="font-semibold">No one is ranked yet</p>
            <p className="mt-1 text-sm text-mute">{period === 'duels' ? 'Play a 1v1 duel to get a rating on the board.' : 'Finish a round to put your name on the board.'}</p>
          </div>
        )}

        {board && board.entries.length > 0 && (
          <ol className="glass mt-4 divide-y divide-white/6 overflow-hidden p-0" aria-label={`${tab.label} ranking`}>
            {board.entries.map((e) => {
              const mine = e.username === me?.username;
              return (
                <li key={e.user_id} aria-current={mine ? 'true' : undefined} className={mine ? 'bg-violet/10' : ''}>
                  <Link to={`/players/${e.username}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.04]">
                    <span className="w-8 shrink-0 text-center font-mono text-lg font-semibold tabular-nums" style={{ color: PODIUM[e.rank - 1] ?? 'rgb(255 255 255 / 0.5)' }}>
                      {e.rank}
                    </span>
                    <RankBadge level={e.level} size={32} />
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {e.username}
                      {mine && <span className="ml-2 text-sm text-mute">you</span>}
                    </span>
                    <span className="font-mono tabular-nums">
                      {e.score.toLocaleString()} <span className="text-sm text-mute">{unit}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}

        {board && !onBoard && (
          <p className="mt-4 text-center text-sm text-mute" role="status">
            {board.me ? (
              <>
                You are <span className="font-mono text-ink">#{board.me.rank.toLocaleString()}</span> with {board.me.score.toLocaleString()} {unit}.
              </>
            ) : period === 'duels' ? (
              'Play a duel to get a rating.'
            ) : (
              'You have no XP in this period yet.'
            )}
          </p>
        )}
      </main>
    </>
  );
}
