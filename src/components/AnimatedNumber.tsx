import { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

/** Counts up to a value. Shows the final number straight away if motion is reduced. */
export function AnimatedNumber({ value, duration = 1.1 }: { value: number; duration?: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);

  useEffect(() => {
    if (reduce) {
      setShown(value);
      return;
    }
    const controls = animate(0, value, { duration, ease: 'easeOut', onUpdate: (v) => setShown(Math.round(v)) });
    return () => controls.stop();
  }, [value, duration, reduce]);

  return <>{shown.toLocaleString()}</>;
}
