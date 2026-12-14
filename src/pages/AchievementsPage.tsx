import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Award } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { BadgeIcon } from '../components/BadgeIcon';
import { COLORS } from '../config';
import { useAchievements } from '../store/achievements';

export default function AchievementsPage() {
  const nav = useNavigate();
  const overview = useAchievements((s) => s.overview);
  const [failed, setFailed] = useState(false);
  // What was new when the page opened. The flag clears on the server right away, but the tags stay for this visit.
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  useEffect(() => {
    let live = true;
    useAchievements
      .getState()
      .load()
      .then((o) => {
        if (!live) return;
        if (!o) return setFailed(true);
        setFresh(new Set(o.items.filter((i) => i.is_new).map((i) => i.key)));
        if (o.items.some((i) => i.is_new)) useAchievements.getState().markSeen();
      });
    return () => {
      live = false;
    };
  }, []);

  // Earned first, then the closest to done.
  const items = overview
    ? [...overview.items].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.progress / b.target - a.progress / a.target)
    : [];

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-5 sm:px-6">
        <button onClick={() => nav('/lobby')} className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Lobby
        </button>

        <div className="mt-8 flex items-center gap-4">
          <span className="grid size-12 place-items-center rounded-xl bg-violet/15 text-violet">
            <Award size={24} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Badges</h1>
            <p className="text-mute">{overview ? `${overview.unlocked} of ${overview.total} earned. Each one pays points once.` : 'Loading your badges.'}</p>
          </div>
        </div>

        {failed && (
          <p role="alert" className="mt-6 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            Couldn't load your badges. Refresh to try again.
          </p>
        )}
        {!overview && !failed && <div className="glass mt-6 h-96 animate-pulse" aria-hidden="true" />}

        {overview && (
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((b) => {
              const pct = Math.round((b.progress / b.target) * 100);
              return (
                <li key={b.key} data-unlocked={b.unlocked} className={`glass flex gap-4 p-4 ${b.unlocked ? '' : 'opacity-70'}`}>
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-xl"
                    style={b.unlocked ? { background: `${COLORS.amber}22`, color: COLORS.amber, boxShadow: `0 0 18px ${COLORS.amber}33` } : { background: 'rgb(255 255 255 / 0.06)', color: 'rgb(255 255 255 / 0.4)' }}
                  >
                    <BadgeIcon name={b.icon} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold">
                      <span className="truncate">{b.title}</span>
                      {fresh.has(b.key) && <span className="rounded-full bg-mint/20 px-2 py-0.5 text-xs font-medium text-mint">New</span>}
                    </p>
                    <p className="text-sm text-mute">{b.description}</p>
                    {b.unlocked ? (
                      <p className="mt-2 text-sm" style={{ color: COLORS.mint }}>
                        Earned +{b.reward_points} points
                      </p>
                    ) : (
                      <div className="mt-2 flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8" role="progressbar" aria-valuemin={0} aria-valuemax={b.target} aria-valuenow={b.progress} aria-label={b.title}>
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${COLORS.violet}, ${COLORS.cyan})` }} />
                        </div>
                        <span className="font-mono text-sm tabular-nums text-mute">
                          {b.progress.toLocaleString()}/{b.target.toLocaleString()}
                        </span>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
