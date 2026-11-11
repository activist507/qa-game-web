import { useEffect, useState } from 'react';

/**
 * Counts down from the time the server last reported. This is for display only:
 * the server keeps the real clock and corrects us on every response.
 *
 * While `paused` the number holds still. The server does not charge the time an answer spends
 * on the way to it and back, so the display should not drain during that wait either.
 */
export function useCountdown(baseMs: number, receivedAt: number, active: boolean, paused = false): number {
  const [ms, setMs] = useState(baseMs);

  useEffect(() => {
    if (!active) {
      setMs(0);
      return;
    }
    if (paused) return;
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
  }, [baseMs, receivedAt, active, paused]);

  return ms;
}
