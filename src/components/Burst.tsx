import { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { COLORS } from '../config';

const PALETTE = [COLORS.violet, COLORS.cyan, COLORS.mint];

/** A short particle burst from the centre. Fires each time `seq` changes. */
export function Burst({ seq }: { seq: number }) {
  const reduce = useReducedMotion();

  const particles = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        angle: (i / 18) * Math.PI * 2 + Math.random() * 0.35,
        distance: 95 + Math.random() * 70,
        size: 4 + Math.random() * 5,
        color: PALETTE[i % PALETTE.length],
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seq],
  );

  if (!seq || reduce) return null;

  return (
    <div key={seq} className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
      {particles.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-[2px]"
          style={{ width: p.size, height: p.size, background: p.color, boxShadow: `0 0 10px ${p.color}` }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1, rotate: 0 }}
          animate={{ x: Math.cos(p.angle) * p.distance, y: Math.sin(p.angle) * p.distance, opacity: 0, scale: 0.3, rotate: 200 }}
          transition={{ duration: 0.85, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}
