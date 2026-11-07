import { Check, Flame } from 'lucide-react';
import { COLORS } from '../config';
import { formatSpan } from '../lib/format';
import { useCountdown } from '../lib/useCountdown';
import { useQuests } from '../store/quests';

/** Today's three quests and the play streak. Shown on the lobby. */
export function QuestsPanel() {
  const overview = useQuests((s) => s.overview);
  const receivedAt = useQuests((s) => s.receivedAt);
  const claiming = useQuests((s) => s.claiming);
  const lastClaim = useQuests((s) => s.lastClaim);
  const error = useQuests((s) => s.error);
  const resetsIn = useCountdown(overview?.resets_in_ms ?? 0, receivedAt, !!overview);

  if (!overview) return <div className="glass mt-5 h-56 animate-pulse" aria-hidden="true" />;

  const { streak, quests } = overview;
  const readyToClaim = quests.filter((q) => q.completed && !q.claimed).length;
  const allClaimed = quests.length > 0 && quests.every((q) => q.claimed);

  return (
    <section className="glass mt-5 p-5 sm:p-6" aria-labelledby="quests-title">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="quests-title" className="text-lg font-semibold">
            Daily quests
          </h2>
          <p className="text-sm text-mute">
            New quests in <span className="font-mono tabular-nums text-ink">{formatSpan(resetsIn)}</span>
            {readyToClaim > 0 && <span style={{ color: COLORS.mint }}>, {readyToClaim} ready to claim</span>}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl" style={{ background: streak.days > 0 ? `${COLORS.amber}22` : 'rgb(255 255 255 / 0.06)', color: streak.days > 0 ? COLORS.amber : 'rgb(255 255 255 / 0.4)' }}>
            <Flame size={20} aria-hidden="true" />
          </span>
          <div>
            <p className="font-mono text-lg font-semibold tabular-nums leading-tight">
              {streak.days} {streak.days === 1 ? 'day' : 'days'}
            </p>
            <p className="text-sm text-mute">play streak</p>
          </div>
        </div>
      </div>

      <p className="mt-3 text-sm" style={{ color: streak.at_risk ? COLORS.amber : undefined }} role="status">
        {streak.at_risk ? (
          <>Play a round today to keep your {streak.days}-day streak.</>
        ) : (
          <span className="text-mute">
            Day {streak.next_milestone.days} of your streak pays {streak.next_milestone.bonus} points.
          </span>
        )}
      </p>

      <ul className="mt-4 space-y-3">
        {quests.map((q) => {
          const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
          return (
            <li key={q.id} className="rounded-xl border border-white/8 bg-white/[0.03] p-3.5">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className={`font-medium ${q.claimed ? 'text-mute line-through decoration-white/30' : ''}`}>{q.title}</p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8" role="progressbar" aria-valuemin={0} aria-valuemax={q.target} aria-valuenow={q.progress} aria-label={q.title}>
                      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: q.completed ? COLORS.mint : `linear-gradient(90deg, ${COLORS.violet}, ${COLORS.cyan})` }} />
                    </div>
                    <span className="font-mono text-sm tabular-nums text-mute">
                      {q.progress.toLocaleString()}/{q.target.toLocaleString()}
                    </span>
                  </div>
                </div>

                {q.claimed ? (
                  <span className="flex shrink-0 items-center gap-1.5 text-sm text-mute">
                    <Check size={16} aria-hidden="true" style={{ color: COLORS.mint }} /> Claimed
                  </span>
                ) : q.completed ? (
                  <button onClick={() => useQuests.getState().claim(q.id)} disabled={claiming !== null} className="btn btn-primary min-h-10 shrink-0 px-4 text-sm">
                    {claiming === q.id ? 'Claiming…' : `Claim +${q.reward_points}`}
                  </button>
                ) : (
                  <span className="shrink-0 font-mono text-sm tabular-nums" style={{ color: COLORS.amber }}>
                    +{q.reward_points}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-sm text-mute" role="status" aria-live="polite">
        {error ? (
          <span className="text-hot">{error}</span>
        ) : lastClaim ? (
          <span style={{ color: COLORS.mint }}>
            +{lastClaim.reward} points{lastClaim.bonus > 0 ? `, plus ${lastClaim.bonus} for finishing all three` : ''}.
          </span>
        ) : allClaimed ? (
          'All done for today. Come back tomorrow.'
        ) : (
          `Claim all three for ${overview.complete_bonus} bonus points. Progress is added when a round ends.`
        )}
      </p>
    </section>
  );
}
