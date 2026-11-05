import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { COLORS, SUDDEN_DEATH_MS, WARN_MS } from '../config';

const SEGMENTS = 90; // one per second of the largest bank the server allows
const RADIUS = 88;

interface Props {
  /** Time left in the bank, in milliseconds. */
  ms: number;
  /** Changes whenever time is won or lost, to fire the pulse. */
  flashSeq?: number;
  flashKind?: 'gain' | 'loss' | null;
  className?: string;
}

/**
 * The time bank, drawn as a ring of 90 segments, one per second. It visibly
 * grows when the player earns time and drains as the clock runs.
 */
export function TimerRing({ ms, flashSeq = 0, flashKind = null, className = '' }: Props) {
  const secs = ms / 1000;
  const color = ms <= SUDDEN_DEATH_MS ? COLORS.hot : ms <= WARN_MS ? COLORS.amber : COLORS.cyan;
  const urgent = ms > 0 && ms <= SUDDEN_DEATH_MS;
  const indexes = useMemo(() => Array.from({ length: SEGMENTS }, (_, i) => i), []);

  const segment = (i: number) => ({
    x1: 0,
    y1: -(RADIUS - 9),
    x2: 0,
    y2: -(RADIUS + 9),
    transform: `rotate(${(i * 360) / SEGMENTS})`,
    strokeLinecap: 'round' as const,
  });

  return (
    <div className={`relative aspect-square ${className}`} role="timer" aria-label={`${Math.ceil(secs)} seconds left`}>
      <svg viewBox="-112 -112 224 224" className="h-full w-full overflow-visible" aria-hidden="true">
        <g>
          {indexes.map((i) => (
            <line key={i} {...segment(i)} stroke="white" strokeOpacity="0.08" strokeWidth="3.4" />
          ))}
        </g>

        <g className={urgent ? 'ring-pulse' : ''} style={{ filter: `drop-shadow(0 0 5px ${color})` }}>
          {indexes.map((i) => {
            const lit = Math.min(1, Math.max(0, secs - i));
            if (lit <= 0) return null;
            return (
              <line
                key={i}
                {...segment(i)}
                strokeWidth="3.4"
                strokeOpacity={0.25 + lit * 0.75}
                style={{ stroke: color, transition: 'stroke 0.4s' }}
              />
            );
          })}
        </g>

        {flashSeq > 0 && (
          <motion.circle
            key={flashSeq}
            cx="0"
            cy="0"
            fill="none"
            strokeWidth="3"
            stroke={flashKind === 'loss' ? COLORS.hot : COLORS.mint}
            initial={{ r: RADIUS, opacity: 0.8 }}
            animate={{ r: RADIUS + 26, opacity: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
          />
        )}
      </svg>

      <div className="absolute inset-0 grid place-items-center">
        <div className="flex items-baseline gap-1 font-mono tabular-nums" style={{ color: urgent ? COLORS.hot : undefined, transition: 'color 0.4s' }}>
          <span className="text-[2.6rem] font-semibold leading-none sm:text-[3.2rem]">{secs.toFixed(1)}</span>
          <span className="text-base text-mute">s</span>
        </div>
      </div>
    </div>
  );
}
