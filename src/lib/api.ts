import type { Referrals, EarningSource, Earnings, StakeKind, StakeRow, TournamentEntrySettings, AdminSettings, AppSettings, CompetitionMode, RoomSummary, RoomsOverview, WalletInfo, AdminContactMessage, AdminMessages, AchievementsOverview, ContactPayload, PublicStats, Board, BoardPeriod, PlayerProfile, QuestClaim, QuestsOverview, Tournament, TournamentDetail, DuelSnapshot, DuelState, AdminList, AdminOption, AdminQuestion, AdminStat, AdminStatus, AnswerResult, Category, SessionState, User } from './types';

// VITE_API_BASE is the full API address in production (for example https://api.example.com/api).
// Empty or unset means "same site", which the dev server proxies to Laravel.
const BASE = ((import.meta.env.VITE_API_BASE as string | undefined) || '/api').replace(/\/+$/, '');
export const API_BASE = BASE;
import { clearRef, getRef } from './referral';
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
  guest: () => request<AuthResponse>('POST', '/auth/guest'),
  walletNonce: (address: string) => request<{ nonce: string; message: string }>('POST', '/auth/wallet/nonce', { address }),
  walletVerify: async (p: { address: string; nonce: string; signature: string }) => {
    // A friend's invite code rides along, and only counts if this sign-in creates the account.
    const res = await request<AuthResponse>('POST', '/auth/wallet/verify', { ...p, ref: getRef() });
    clearRef();
    return res;
  },
  referrals: () => request<{ data: Referrals }>('GET', '/referrals'),
  adminSetWallet: (live: boolean) => request<{ data: AdminSettings }>('PUT', '/admin/settings/wallet', { live }),
  adminSetReferral: (percent: number) => request<{ data: AdminSettings }>('PUT', '/admin/settings/referral', { percent }),
  logout: () => request<{ message: string }>('POST', '/auth/logout'),
  me: () => request<{ data: User }>('GET', '/me'),
  rename: (username: string) => request<{ data: User }>('PATCH', '/me', { username }),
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
  tournamentJoin: (id: number) => request<{ data: Tournament }>('POST', `/tournaments/${id}/join`),
  tournamentLeave: (id: number) => request<{ data: Tournament }>('POST', `/tournaments/${id}/leave`),
  adminSetTournamentEntry: (settings: TournamentEntrySettings) => request<{ data: AdminSettings }>('PUT', '/admin/settings/tournaments', settings),
  tournamentPlay: (id: number) => request<{ data: SessionState }>('POST', `/tournaments/${id}/play`),

  // 1v1 duels
  duelJoin: (category: string, stake = 0) => request<{ data: DuelSnapshot }>('POST', '/duels/queue', { category, stake }),
  appSettings: () => request<{ data: AppSettings }>('GET', '/settings'),
  adminSetMode: (mode: CompetitionMode) => request<{ data: AdminSettings }>('PUT', '/admin/settings/mode', { mode }),
  wallet: () => request<{ data: WalletInfo }>('GET', '/wallet'),
  rooms: () => request<{ data: RoomsOverview }>('GET', '/rooms'),
  room: (id: number) => request<{ data: RoomSummary }>('GET', `/rooms/${id}`),
  roomJoin: (stake: number, category: string) => request<{ data: RoomSummary }>('POST', '/rooms/join', { stake, category }),
  adminEarnings: (q: { source?: EarningSource | ''; from?: string; to?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (q.source) p.set('source', q.source);
    if (q.from) p.set('from', q.from);
    if (q.to) p.set('to', q.to);
    if (q.page && q.page > 1) p.set('page', String(q.page));
    return request<{ data: Earnings }>('GET', `/admin/earnings${p.size ? `?${p}` : ''}`);
  },
  /** The CSV needs the sign-in header, so it is fetched and saved rather than opened as a link. */
  adminEarningsCsv: async (q: { source?: EarningSource | ''; from?: string; to?: string }) => {
    const p = new URLSearchParams();
    if (q.source) p.set('source', q.source);
    if (q.from) p.set('from', q.from);
    if (q.to) p.set('to', q.to);
    const res = await fetch(`${BASE}/admin/earnings/export${p.size ? `?${p}` : ''}`, { headers: { Accept: 'text/csv', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    if (!res.ok) throw new ApiError(res.status, null, 'Could not export. Try again.');
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = `wikkirush-earnings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
  adminSetStakes: (kind: StakeKind, stakes: StakeRow[]) => request<{ data: AdminSettings }>('PUT', '/admin/settings/stakes', { kind, stakes }),
  roomLeave: (id: number) => request<{ data: { left: boolean } }>('POST', `/rooms/${id}/leave`),
  roomPlay: (id: number) => request<{ data: SessionState }>('POST', `/rooms/${id}/play`),
  adminSettings: () => request<{ data: AdminSettings }>('GET', '/admin/settings'),
  adminSetRoomLimits: (min_players: number, max_players: number) => request<{ data: AdminSettings }>('PUT', '/admin/settings/rooms', { min_players, max_players }),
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
