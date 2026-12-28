// Placeholder product name: change it here and it updates everywhere.
export const APP_NAME = 'wikkiRush';

// These mirror config/game.php on the server. They only drive visuals;
// the server decides every real outcome.
export const MAX_BANK_MS = 90_000;
export const SUDDEN_DEATH_MS = 10_000;
export const WARN_MS = 20_000;

// The clock rules, mirroring config/game.php. Shown on the home and about pages and used by the demo.
export const RULES = {
  startSeconds: 60,
  bonusSeconds: { easy: 2, medium: 3.5, hard: 5 },
  penaltySeconds: 3,
  maxSeconds: 90,
  doubleUnderSeconds: 10,
} as const;

export const COLORS = {
  violet: '#8b5cf6',
  cyan: '#22d3ee',
  mint: '#34f5a5',
  amber: '#fbbf24',
  hot: '#ff4d6d',
} as const;

/** Level n needs 100 * (n-1)^2 XP, matching GameEngine::levelFor on the server. */
export const xpForLevel = (level: number) => 100 * Math.pow(level - 1, 2);

export function levelProgress(xp: number, level: number) {
  const floor = xpForLevel(level);
  const ceil = xpForLevel(level + 1);
  const into = Math.max(0, xp - floor);
  const need = ceil - floor;
  return { into, need, pct: Math.min(1, into / need) };
}

export interface Rank {
  name: string;
  from: string;
  to: string;
}

const RANKS: Array<Rank & { minLevel: number }> = [
  { minLevel: 25, name: 'Diamond', from: '#7dd3fc', to: '#d8b4fe' },
  { minLevel: 15, name: 'Platinum', from: '#5eead4', to: '#e6fffb' },
  { minLevel: 10, name: 'Gold', from: '#d99a1f', to: '#ffe08a' },
  { minLevel: 5, name: 'Silver', from: '#8b95a7', to: '#e8ecf3' },
  { minLevel: 1, name: 'Bronze', from: '#b4672b', to: '#f3b98a' },
];

export const rankFor = (level: number): Rank => RANKS.find((r) => level >= r.minLevel) ?? RANKS[RANKS.length - 1];

export const CATEGORY_STYLE: Record<string, { color: string; icon: 'globe' | 'bitcoin' | 'goal' | 'landmark' }> = {
  'general-knowledge': { color: COLORS.violet, icon: 'globe' },
  crypto: { color: COLORS.cyan, icon: 'bitcoin' },
  football: { color: COLORS.mint, icon: 'goal' },
  history: { color: COLORS.amber, icon: 'landmark' },
};

export const END_REASON_TEXT: Record<string, string> = {
  time_up: "Time's up",
  quit: 'Round ended',
  pool_exhausted: 'You answered every question in this category',
  round_cap: 'Round limit reached',
};

export const DIFFICULTY_LABEL = { 1: 'Easy', 2: 'Medium', 3: 'Hard' } as const;

/** What the in-app money is called. Set VITE_COIN_SYMBOL to your coin's ticker. */
export const COIN = ((import.meta.env.VITE_COIN_SYMBOL as string | undefined) || 'coins').trim();
export const coins = (n: number) => `${n.toLocaleString()} ${COIN}`;
