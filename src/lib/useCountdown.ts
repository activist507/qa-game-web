import { useEffect, useState } from 'react';

/**
 * Counts down from the time the server last reported. This is for display only:
 * the server keeps the real clock and corrects us on every response.
 */
export function useCountdown(baseMs: number, receivedAt: number, active: boolean): number {
  const [ms, setMs] = useState(baseMs);

  useEffect(() => {
    if (!active) {
      setMs(0);
      return;
    }
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      const remaining = Math.max(0, baseMs - (performance.now() - receivedAt));
      if (t - last >= 50 || remaining === 0) {
        last = t;
        setMs(remaining);
      }
      if (remaining > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [baseMs, receivedAt, active]);

  return ms;
}
