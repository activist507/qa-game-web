import type { AdminContactMessage, AdminMessages, AchievementsOverview, ContactPayload, PublicStats, Board, BoardPeriod, PlayerProfile, QuestClaim, QuestsOverview, Tournament, TournamentDetail, DuelSnapshot, DuelState, AdminList, AdminOption, AdminQuestion, AdminStat, AdminStatus, AnswerResult, Category, SessionState, User } from './types';

// VITE_API_BASE is the full API address in production (for example https://api.example.com/api).
// Empty or unset means "same site", which the dev server proxies to Laravel.
const BASE = ((import.meta.env.VITE_API_BASE as string | undefined) || '/api').replace(/\/+$/, '');
export const API_BASE = BASE;
const TOKEN_KEY = 'qa_token';

let token: string | null = null;
try {
  token = localStorage.getItem(TOKEN_KEY);
} catch {
  /* storage can be blocked; the session then lasts until the page closes */
}

export const getToken = () => token;

export function setToken(value: string | null) {
  token = value;
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string | null,
    message: string,
    public fieldErrors: Record<string, string[]> = {},
    public data: any = null,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', "Can't reach the server. Check your connection and try again.");
  }

  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* empty or non-JSON body */
  }

  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    throw new ApiError(res.status, json?.error ?? null, json?.message ?? 'Something went wrong. Try again.', json?.errors ?? {}, json);
  }
  return json as T;
}

export interface RegisterPayload {
  name: string;
  username: string;
  email: string;
  password: string;
  password_confirmation: string;
}

interface AuthResponse {
  user: User;
  token: string;
}

export interface AnswerResponse {
  result: AnswerResult | null;
  session: SessionState;
}

export interface AdminListParams {
  status: AdminStatus;
  category?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface AdminQuestionPatch {
  body?: string;
  difficulty?: 1 | 2 | 3;
  explanation?: string | null;
  status?: AdminStatus;
  options?: Pick<AdminOption, 'id' | 'body' | 'is_correct'>[];
}

export const api = {
  register: (p: RegisterPayload) => request<AuthResponse>('POST', '/auth/register', p),
  login: (email: string, password: string) => request<AuthResponse>('POST', '/auth/login', { email, password }),
  logout: () => request<{ message: string }>('POST', '/auth/logout'),
  forgotPassword: (email: string) => request<{ message: string }>('POST', '/auth/forgot-password', { email }),
  resetPassword: (p: { token: string; email: string; password: string; password_confirmation: string }) => request<{ message: string }>('POST', '/auth/reset-password', p),
  resendVerification: () => request<{ message: string }>('POST', '/auth/email/resend'),
  me: () => request<{ data: User }>('GET', '/me'),
  categories: () => request<{ data: Category[] }>('GET', '/categories'),
  startSession: (category: string) => request<{ data: SessionState }>('POST', '/sessions/start', { category }),
  activeSession: () => request<{ data: SessionState | null }>('GET', '/sessions/active'),
  answer: (sessionId: number, questionId: number, optionId: number) =>
    request<{ data: AnswerResponse }>('POST', `/sessions/${sessionId}/answer`, { question_id: questionId, option_id: optionId }),
  finish: (sessionId: number) => request<{ data: SessionState }>('POST', `/sessions/${sessionId}/finish`),

  // Leaderboard and profiles
  leaderboard: (period: BoardPeriod) => request<{ data: Board }>('GET', `/leaderboard?period=${period}`),
  player: (username: string) => request<{ data: PlayerProfile }>('GET', `/players/${encodeURIComponent(username)}`),

  // Public pages
  stats: () => request<{ data: PublicStats }>('GET', '/stats'),
  sendContact: (payload: ContactPayload) => request<{ data: { received: boolean } }>('POST', '/contact', payload),
  adminMessages: (page = 1) => request<AdminMessages>('GET', `/admin/messages?page=${page}`),
  adminMessageRead: (id: number) => request<{ data: AdminContactMessage }>('POST', `/admin/messages/${id}/read`),

  // Achievements
  achievements: () => request<{ data: AchievementsOverview }>('GET', '/achievements'),
  achievementsSeen: () => request<{ data: { ok: boolean } }>('POST', '/achievements/seen'),

  // Daily quests and streak
  quests: () => request<{ data: QuestsOverview }>('GET', '/quests'),
  claimQuest: (id: number) => request<{ data: QuestClaim }>('POST', `/quests/${id}/claim`),

  // Tournaments
  tournaments: () => request<{ data: { open: Tournament[]; closed: Tournament[] } }>('GET', '/tournaments'),
  tournament: (id: number) => request<{ data: TournamentDetail }>('GET', `/tournaments/${id}`),
  tournamentPlay: (id: number) => request<{ data: SessionState }>('POST', `/tournaments/${id}/play`),

  // 1v1 duels
  duelJoin: (category: string) => request<{ data: DuelSnapshot }>('POST', '/duels/queue', { category }),
  duelLeaveQueue: () => request<{ data: DuelSnapshot }>('DELETE', '/duels/queue'),
  duelActive: () => request<{ data: DuelSnapshot }>('GET', '/duels/active'),
  duelGet: (id: number) => request<{ data: DuelState }>('GET', `/duels/${id}`),
  duelAnswer: (id: number, questionId: number, optionId: number) =>
    request<{ data: { result: AnswerResult | null; duel: DuelState } }>('POST', `/duels/${id}/answer`, { question_id: questionId, option_id: optionId }),
  duelLeave: (id: number) => request<{ data: DuelState }>('POST', `/duels/${id}/leave`),

  // Question review (admins only)
  adminStats: () => request<{ data: AdminStat[] }>('GET', '/admin/stats'),
  adminQuestions: (p: AdminListParams) => {
    const qs = new URLSearchParams({ status: p.status, page: String(p.page ?? 1), per_page: String(p.per_page ?? 20) });
    if (p.category) qs.set('category', p.category);
    if (p.search) qs.set('search', p.search);
    return request<AdminList>('GET', `/admin/questions?${qs}`);
  },
  adminUpdate: (id: number, patch: AdminQuestionPatch) => request<{ data: AdminQuestion }>('PATCH', `/admin/questions/${id}`, patch),
  adminBulkStatus: (ids: number[], status: AdminStatus) => request<{ data: { updated: number } }>('POST', '/admin/questions/bulk-status', { ids, status }),
};
