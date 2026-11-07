import { CalendarCheck, CircleCheck, Flame, Play, Swords, Target, TrendingUp, Trophy, Zap, type LucideIcon } from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  play: Play,
  target: Target,
  zap: Zap,
  flame: Flame,
  'trending-up': TrendingUp,
  calendar: CalendarCheck,
  swords: Swords,
  trophy: Trophy,
  check: CircleCheck,
};

/** The glyph for a badge. An icon name the app does not know yet falls back to a trophy. */
export function BadgeIcon({ name, size = 22, className }: { name: string; size?: number; className?: string }) {
  const Icon = ICONS[name] ?? Trophy;
  return <Icon size={size} className={className} aria-hidden="true" />;
}
