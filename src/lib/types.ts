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
  balance: number;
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
  /** For instant feedback: sha256("answer_salt:id:correct option id"). Missing when the server turns it off. */
  answer_key?: string;
  answer_salt?: string;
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
  /** How long the current question has been on the server's clock. */
  question_elapsed_ms?: number;
  question: Question | null;
  /** The question after this one, sent ahead so it can be shown the moment an answer is tapped. */
  next_question?: Question | null;
  /** The scoring rules, so a tap can be scored on the spot. The server's reply confirms it. */
  rules?: RoundRules;
  xp_awarded: number;
  points_awarded: number;
  tournament_id?: number;
  /** Set on a finished prize-room round, so results can link back to the room. */
  room_id?: number | null;
}

/** Mirrors config/game.php. Keys of bonus_ms and points are difficulties (1, 2, 3). */
export interface RoundRules {
  max_bank_ms: number;
  bonus_ms: Record<number, number>;
  penalty_ms: number;
  points: Record<number, number>;
  combo_step: number;
  max_multiplier: number;
  sudden_death_ms: number;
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
  joined?: boolean;
  prize_coins?: number;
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
  /** Staked tournaments only (stake 0 means free, with points prizes). */
  stake: number;
  entry_fee: number;
  min_players: number;
  /** 0 means no limit. */
  max_players: number;
  /** Players who have paid in. Null for a free tournament. */
  joined: number | null;
  /** A staked tournament cannot be played until enough players have joined. */
  started: boolean;
  /** What 1st, 2nd and 3rd would win in coins with the players so far. */
  coin_prizes: number[];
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
  prize_coins?: number;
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
  stake: number;
  /** Paid into the balance: the pool minus the fee for a win, the stake back for a draw. */
  payout: number;
  fee: number;
}

export interface DuelState {
  id: number;
  stake: number;
  fee_percent: number;
  status: 'countdown' | 'active' | 'finished';
  category: string;
  starts_in_ms: number;
  me: SessionState;
  opponent: DuelOpponent;
  result: DuelResult | null;
}

export interface DuelQueue {
  category: string;
  stake: number;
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

// ---- Money ----

export interface LedgerRow {
  id: number;
  type: 'credit' | 'stake' | 'refund' | 'prize' | 'fee';
  amount: number;
  balance_after: number | null;
  note: string | null;
  at: string | null;
}

export interface WalletInfo {
  balance: number;
  symbol: string;
  stakes: { duel: number[]; room: number[] };
  fees: { duel_percent: number; room_percent: number };
  history: LedgerRow[];
}

export interface RoomPlayerRow {
  username: string;
  level: number;
  you: boolean;
  played: boolean;
  score: number | null;
  rank: number | null;
  payout: number | null;
}

export interface RoomSummary {
  id: number;
  status: 'open' | 'running' | 'settled' | 'cancelled';
  stake: number;
  category: { slug: string | null; name: string | null };
  min_players: number;
  max_players: number;
  player_count: number;
  fee_percent: number;
  pool: number;
  fee: number;
  /** Taken from each player's stake on joining; never returned. */
  entry_fee: number;
  prizes: number[];
  fill_ends_in_ms: number;
  play_ends_in_ms: number;
  players: RoomPlayerRow[];
  me: { joined: boolean; can_play: boolean; played: boolean; score: number; rank: number | null; payout: number } | null;
}

export interface RoomsOverview {
  mine: RoomSummary | null;
  open: RoomSummary[];
  recent: RoomSummary[];
  stakes: number[];
  limits: { min_players: number; max_players: number };
  fee_percent: number;
  prize_shares: number[];
}

export type CompetitionMode = 'rooms' | 'tournaments' | 'both';

export interface AppSettings {
  /** False means practice mode: no wallet needed and every game is free. */
  wallet_live: boolean;
  competition_mode: CompetitionMode;
  rooms: { min_players: number; max_players: number };
  fees: { duel_percent: number; room_percent: number; tournament_percent: number };
  prize_shares: number[];
  referral_percent: number;
}

export interface Referrals {
  code: string;
  percent: number;
  enabled: boolean;
  stats: { friends: number; earned: number; games: number };
  friends: Array<{ username: string; joined_at: string | null; games: number; earned: number }>;
  recent: Array<{ amount: number; source: 'duel' | 'room' | 'tournament'; friend: string; created_at: string }>;
}

export type TournamentEntryType = 'daily' | 'weekly' | 'monthly';
export type TournamentEntrySettings = Record<TournamentEntryType, { stake: number; min_players: number; max_players: number }>;

export interface StakeRow {
  amount: number;
  enabled: boolean;
}
export type EarningSource = 'duel' | 'room' | 'tournament';
export interface EarningRow {
  id: number;
  amount: number;
  source: EarningSource;
  game_id: number | null;
  label: string;
  created_at: string;
}
export interface Earnings {
  symbol: string;
  totals: { all_time: number; today: number; last_7_days: number; last_30_days: number; filtered: number; referrals_all_time: number; referrals_last_30_days: number };
  by_source: Record<EarningSource, { total: number; games: number }>;
  daily: Array<{ date: string; total: number }>;
  entries: EarningRow[];
  meta: { page: number; last_page: number; total: number };
}

export type StakeKind = 'duel' | 'room';

export interface AdminSettings {
  /** False means practice mode: no wallet needed and every game is free. */
  wallet_live: boolean;
  competition_mode: CompetitionMode;
  referral: { percent: number; max_percent: number };
  stakes: Record<StakeKind, StakeRow[]>;
  tournament_entry: TournamentEntrySettings;
  tournament_fee_percent: number;
  rooms: { min_players: number; max_players: number; hard_min: number; hard_max: number };
  fees: { duel_percent: number; room_percent: number };
  house_fees_total: number;
  rooms_open: number;
  symbol: string;
}
