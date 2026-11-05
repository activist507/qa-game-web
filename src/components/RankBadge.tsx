import { rankFor } from '../config';

/** A metallic hexagon showing the player's level, tinted by their rank. */
export function RankBadge({ level, size = 44 }: { level: number; size?: number }) {
  const rank = rankFor(level);

  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size * 1.1, filter: `drop-shadow(0 0 ${size / 6}px ${rank.from}66)` }}
      role="img"
      aria-label={`${rank.name} rank, level ${level}`}
    >
      <div className="hex absolute inset-0" style={{ background: `linear-gradient(150deg, ${rank.to}, ${rank.from} 55%, ${rank.to})` }} />
      <div className="hex absolute" style={{ inset: Math.max(2, size / 14), background: '#0d0a1c' }} />
      <span className="relative font-mono font-semibold leading-none" style={{ fontSize: size * 0.36, color: rank.to }}>
        {level}
      </span>
    </div>
  );
}
