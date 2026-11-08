import { useEffect, useState } from 'react';
import { COLORS } from '../config';
import { api } from '../lib/api';
import type { PublicStats } from '../lib/types';

/** Players online right now, plus a few totals. Refreshes while the page is open. */
export function LiveStats() {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const load = () => {
      if (document.hidden) return; // nobody is looking: skip the request
      api
        .stats()
        .then((r) => live && (setStats(r.data), setFailed(false)))
        .catch(() => live && setFailed(true));
    };
    load();
    const id = window.setInterval(load, 30_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);

  if (failed && !stats) return null; // a broken counter is worse than none

  const n = (v: number | undefined) => (v === undefined ? '–' : v.toLocaleString());

  return (
    <section className="glass flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8" aria-label="Live numbers">
      <div className="flex items-center gap-4">
        <span className="relative flex size-3" aria-hidden="true">
          <span className="absolute inline-flex size-full animate-ping rounded-full opacity-60" style={{ background: COLORS.mint }} />
          <span className="relative inline-flex size-3 rounded-full" style={{ background: COLORS.mint }} />
        </span>
        <div>
          <p className="font-mono text-4xl font-semibold tabular-nums leading-none sm:text-5xl" aria-live="polite">
            {n(stats?.players_online)}
          </p>
          <p className="mt-1.5 text-mute">{stats?.players_online === 1 ? 'player online now' : 'players online now'}</p>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-6 sm:gap-10">
        <div className="flex flex-col-reverse">
          <dt className="text-sm text-mute">players</dt>
          <dd className="font-mono text-xl font-semibold tabular-nums">{n(stats?.players_total)}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-sm text-mute">questions</dt>
          <dd className="font-mono text-xl font-semibold tabular-nums">{n(stats?.questions_total)}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-sm text-mute">rounds played</dt>
          <dd className="font-mono text-xl font-semibold tabular-nums">{n(stats?.rounds_played)}</dd>
        </div>
      </dl>
    </section>
  );
}
