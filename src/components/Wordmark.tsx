import { APP_NAME } from '../config';

/** The name, led by a small segmented-ring glyph echoing the timer. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg width="26" height="26" viewBox="-13 -13 26 26" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <line
            key={i}
            x1="0"
            y1="-8"
            x2="0"
            y2="-12"
            transform={`rotate(${i * 30})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            style={{ stroke: i < 8 ? 'var(--color-cyan)' : 'rgb(255 255 255 / 0.18)' }}
          />
        ))}
      </svg>
      <span className="text-lg font-bold tracking-tight">{APP_NAME}</span>
    </div>
  );
}
