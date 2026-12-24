import type { CaloriePlan, Goal } from './types';

// In dev, Vite proxies "/api" to the Express server (see vite.config.ts).
// Set VITE_API_URL to point at a different host in production.
const API_BASE = (import.meta.env.VITE_API_URL as string) || '/api';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`API ${res.status} ${res.statusText}${detail ? `: ${detail}` : ''}`);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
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
