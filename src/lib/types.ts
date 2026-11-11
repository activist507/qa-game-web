export interface User {
  id: number;
  name: string;
  username: string;
  email: string | null;
  wallet_address: string | null;
  is_guest: boolean;
  xp: number;
  level: number;
  points: number;
  is_admin?: boolean;
  email_verified?: boolean;
  duel_rating?: number;
  duels_won?: number;
  duels_lost?: number;
  duels_drawn?: number;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
  questions_count: number;
}

export interface QuestionOption {
  id: number;
  body: string;
}

export interface Question {
  id: number;
  body: string;
  difficulty: 1 | 2 | 3;
  options: QuestionOption[];
}

export type EndReason = 'time_up' | 'quit' | 'pool_exhausted' | 'round_cap';

/** A round as the server describes it. Never includes which option is correct. */
export interface SessionState {
  id: number;
  status: 'active' | 'finished';
  end_reason: EndReason | null;
  category: string;
  score: number;
  streak: number;
  best_streak: number;
  multiplier: number;
  correct_count: number;
  wrong_count: number;
  time_remaining_ms: number;
  question: Question | null;
  xp_awarded: number;
  points_awarded: number;
  tournament_id?: number;
}

export interface AnswerResult {
  correct: boolean;
  correct_option_id: number;
  explanation: string | null;
  points_awarded: number;
  multiplier: number;
  sudden_death: boolean;
  time_delta_ms: number;
}

// ---- Leaderboard and profiles ----

export type BoardPeriod = 'week' | 'month' | 'all' | 'duels';

export interface BoardEntry {
  rank: number;
  user_id: number;
  username: string;
  level: number;
  score: number;
}

export interface Board {
  period: BoardPeriod;
  metric: 'xp' | 'rating';
  resets_at: string | null;
  entries: BoardEntry[];
  me: { rank: number; score: number } | null;
}

export interface PlayerProfile {
  username: string;
  level: number;
  xp: number;
  joined_at: string | null;
  rank_all_time: number | null;
  rank_this_week: number | null;
  rounds_played: number;
  answers: number;
  accuracy: number | null;
  best_score: number;
  best_combo: number;
  favourite_category: string | null;
  best_streak_days: number;
  duels: { rating: number; played: number; won: number; lost: number; drawn: number; win_rate: number | null };
  badges: { unlocked: number; total: number; items: { key: string; title: string; icon: string }[] };
}

// ---- Public pages ----

export interface PublicStats {
  players_online: number;
  players_total: number;
  questions_total: number;
  rounds_played: number;
}

export interface ContactPayload {
  name: string;
  email: string;
  message: string;
  /** Honeypot: stays empty for real visitors. */
  website: string;
}

export interface AdminContactMessage {
  id: number;
  name: string;
  email: string;
  message: string;
  created_at: string | null;
  read: boolean;
}

export interface AdminMessages {
  data: AdminContactMessage[];
  meta: { current_page: number; last_page: number; total: number };
  unread: number;
}

// ---- Achievements ----

export interface Achievement {
  key: string;
  title: string;
  description: string;
  icon: string;
  reward_points: number;
  target: number;
  progress: number;
  unlocked: boolean;
  unlocked_at: string | null;
  /** Unlocked, but the player has not been shown it yet. */
  is_new: boolean;
}

export interface AchievementsOverview {
  unlocked: number;
  total: number;
  items: Achievement[];
}

// ---- Daily quests and streak ----

export interface Quest {
  id: number;
  type: string;
  title: string;
  progress: number;
  target: number;
  reward_points: number;
  completed: boolean;
  claimed: boolean;
}

export interface Streak {
  days: number;
  best: number;
  active_today: boolean;
  /** Alive, but nothing played yet today: a round keeps it going. */
  at_risk: boolean;
  next_milestone: { days: number; bonus: number };
}

export interface QuestsOverview {
  date: string;
  resets_in_ms: number;
  complete_bonus: number;
  quests: Quest[];
  streak: Streak;
}

export interface QuestClaim {
  reward_points: number;
  bonus_points: number;
  points: number;
  overview: QuestsOverview;
}

// ---- Tournaments ----

export type TournamentType = 'daily' | 'weekly' | 'monthly';

export interface TournamentMe {
  attempts_used: number;
  attempts_left: number;
  best_score: number;
  rank: number | null;
  prize_points: number;
}

export interface Tournament {
  id: number;
  type: TournamentType;
  name: string;
  category: { slug: string; name: string };
  starts_at: string;
  ends_at: string;
  status: 'open' | 'closing' | 'closed';
  ends_in_ms: number;
  max_attempts: number;
  prize_pool: number;
  /** Prizes for 1st, 2nd and 3rd when the board is full. */
  prizes: number[];
  entrants: number;
  me: TournamentMe | null;
}

export interface LeaderboardRow {
  rank: number;
  user_id: number;
  username: string;
  level: number;
  best_score: number;
  best_correct: number;
  prize_points: number;
}

export interface TournamentDetail extends Tournament {
  leaderboard: LeaderboardRow[];
}

// ---- Duels ----

export interface DuelOpponent {
  username: string;
  level: number;
  rating: number;
  score: number;
  streak: number;
  correct_count: number;
  wrong_count: number;
  finished: boolean;
  time_remaining_ms: number;
}

export interface DuelResult {
  outcome: 'win' | 'loss' | 'draw';
  my_score: number;
  opponent_score: number;
  rating_before: number;
  rating_after: number;
  rating_delta: number;
  xp_awarded: number;
  points_awarded: number;
}

export interface DuelState {
  id: number;
  status: 'countdown' | 'active' | 'finished';
  category: string;
  starts_in_ms: number;
  me: SessionState;
  opponent: DuelOpponent;
  result: DuelResult | null;
}

export interface DuelQueue {
  category: string;
  waited_seconds: number;
  rating: number;
  rating_window: number;
}

export interface DuelSnapshot {
  queue: DuelQueue | null;
  duel: DuelState | null;
}

// ---- Admin review ----

export type AdminStatus = 'draft' | 'published' | 'retired';

export interface AdminOption {
  id: number;
  body: string;
  is_correct: boolean;
  position: number;
}

export interface AdminQuestion {
  id: number;
  body: string;
  difficulty: 1 | 2 | 3;
  explanation: string | null;
  source: 'own' | 'import';
  status: AdminStatus;
  category: { slug: string; name: string };
  options: AdminOption[];
}

export interface AdminStat {
  category: string;
  status: AdminStatus;
  total: number | string;
}

export interface AdminList {
  data: AdminQuestion[];
  meta: { current_page: number; last_page: number; total: number };
}
