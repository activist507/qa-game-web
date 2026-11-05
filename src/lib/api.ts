import type { AnswerResult, Category, SessionState, User } from './types';

const BASE = import.meta.env.VITE_API_BASE ?? '/api';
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

export const api = {
  register: (p: RegisterPayload) => request<AuthResponse>('POST', '/auth/register', p),
  login: (email: string, password: string) => request<AuthResponse>('POST', '/auth/login', { email, password }),
  logout: () => request<{ message: string }>('POST', '/auth/logout'),
  me: () => request<{ data: User }>('GET', '/me'),
  categories: () => request<{ data: Category[] }>('GET', '/categories'),
  startSession: (category: string) => request<{ data: SessionState }>('POST', '/sessions/start', { category }),
  activeSession: () => request<{ data: SessionState | null }>('GET', '/sessions/active'),
  answer: (sessionId: number, questionId: number, optionId: number) =>
    request<{ data: AnswerResponse }>('POST', `/sessions/${sessionId}/answer`, { question_id: questionId, option_id: optionId }),
  finish: (sessionId: number) => request<{ data: SessionState }>('POST', `/sessions/${sessionId}/finish`),
};
