export interface User {
  id: number;
  name: string;
  username: string;
  email: string;
  xp: number;
  level: number;
  points: number;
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
