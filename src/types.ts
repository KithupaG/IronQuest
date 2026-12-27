export interface HistoryEntry {
  date: string;
  weight: number;
  reps: number;
}

export interface Goal {
  id: string;
  name: string;
  category: string;
  muscleGroup: string;
  isBodyweight: boolean;
  baselineWeight: number;
  baselineReps: number;
  currentWeight: number;
  currentReps: number;
  targetWeight: number;
  targetReps: number;
  history: HistoryEntry[];
}

export type CalorieDayStatus = 'hit' | 'missed';

export interface CalorieDay {
  date: string;
  status: CalorieDayStatus;
}

export interface CaloriePlan {
  id: string;
  startDate: string;
  endDate: string;
  dailyCalorieGoal: number;
  days: CalorieDay[];
}

export interface User {
  id: number;
  username: string;
}

export interface AuthResult {
  token: string;
  user: User;
}

export interface UserSummary extends User {
  createdAt: string;
  goalCount: number;
  overallPct: number;
  completedCount: number;
  caloriePlan: {
    dailyCalorieGoal: number;
    totalDays: number;
    hitDays: number;
    progressPct: number;
  } | null;
}

export interface UserStats {
  user: User;
  goals: Goal[];
  caloriePlan: CaloriePlan | null;
}
