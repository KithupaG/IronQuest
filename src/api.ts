import type { AuthResult, CaloriePlan, Goal, User, UserStats, UserSummary } from './types';

// In dev, Vite proxies "/api" to the Express server (see vite.config.ts).
// Set VITE_API_URL to point at a different host in production.
const API_BASE = (import.meta.env.VITE_API_URL as string) || '/api';
const TOKEN_KEY = 'ironquest_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`API ${res.status} ${res.statusText}${detail ? `: ${detail}` : ''}`);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  signup: (username: string, password: string) =>
    request<AuthResult>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  login: (username: string, password: string) =>
    request<AuthResult>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  me: () => request<{ user: User }>('/auth/me'),
  listUsers: () => request<UserSummary[]>('/users'),
  getUserStats: (username: string) =>
    request<UserStats>(`/users/${encodeURIComponent(username)}/stats`),

  listGoals: () => request<Goal[]>('/goals'),
  createGoal: (goal: Goal) =>
    request<Goal>('/goals', { method: 'POST', body: JSON.stringify(goal) }),
  updateGoal: (goal: Goal) =>
    request<Goal>(`/goals/${encodeURIComponent(goal.id)}`, {
      method: 'PUT',
      body: JSON.stringify(goal),
    }),
  deleteGoal: (id: string) =>
    request<void>(`/goals/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  resetGoals: () => request<Goal[]>('/reset', { method: 'POST' }),
  getCaloriePlan: () => request<CaloriePlan | null>('/calorie-plan'),
  saveCaloriePlan: (plan: CaloriePlan) =>
    request<CaloriePlan>('/calorie-plan', {
      method: 'PUT',
      body: JSON.stringify(plan),
    }),
  deleteCaloriePlan: () =>
    request<void>('/calorie-plan', { method: 'DELETE' }),
};
