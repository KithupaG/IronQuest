import React, { useState, useEffect, useMemo } from 'react';
import {
  Trophy,
  Flame,
  TrendingUp,
  Plus,
  Minus,
  Edit3,
  CheckCircle2,
  Dumbbell,
  Award,
  Sparkles,
  RotateCcw,
  Target,
  Activity,
  Trash2,
  X,
  ChevronRight,
  Zap,
  Scale,
  History,
  Utensils
} from 'lucide-react';
import { api } from './api';
import type { CaloriePlan, Goal } from './types';
import CalorieTracker from './CalorieTracker';

/**
 * Calculates Epley Estimated 1RM or Effective Load Score so both weight AND rep increases
 * meaningfully move the progress bar forward!
 * For bodyweight exercises, assumes a reference 75kg body mass so rep jumps at BW still count.
 */
function calculateEffectiveScore(weight, reps, isBodyweight = false) {
  const effectiveLoad = isBodyweight ? 75 + weight : weight;
  // Epley formula: load * (1 + reps / 30)
  return effectiveLoad * (1 + reps / 30);
}

/**
 * Calculates percentage progress from baseline to target (0% to 100%).
 * Also checks if the exact target weight & target reps have been met/exceeded.
 */
function calculateGoalProgress(goal) {
  const exactTargetMet =
    goal.currentWeight >= goal.targetWeight && goal.currentReps >= goal.targetReps;

  if (exactTargetMet) return 100;

  const baseScore = calculateEffectiveScore(
    goal.baselineWeight,
    goal.baselineReps,
    goal.isBodyweight
  );
  const currentScore = calculateEffectiveScore(
    goal.currentWeight,
    goal.currentReps,
    goal.isBodyweight
  );
  const targetScore = calculateEffectiveScore(
    goal.targetWeight,
    goal.targetReps,
    goal.isBodyweight
  );

  if (targetScore <= baseScore) {
    return currentScore >= targetScore ? 100 : 0;
  }

  const rawPct = ((currentScore - baseScore) / (targetScore - baseScore)) * 100;
  // Cap at 99% unless exact weight & rep target is achieved
  return Math.max(0, Math.min(99, Math.round(rawPct)));
}

/**
 * Formats weight display cleanly (handles BW and BW +Xkg).
 */
function formatWeight(weight, isBodyweight) {
  if (!isBodyweight) return `${weight}kg`;
  if (weight === 0) return 'BW';
  return weight > 0 ? `BW +${weight}kg` : `BW ${weight}kg`;
}

/**
 * Determines Rank & Styling based on overall completion percentage.
 */
function getRankDetails(overallPct) {
  if (overallPct >= 100) {
    return {
      title: 'AESTHETIC TITAN',
      subtitle: 'All Strength Milestones Conquered',
      color: 'text-amber-400',
      badgeBg: 'bg-amber-500/20 border-amber-400/50 text-amber-300',
      glow: 'shadow-amber-500/20'
    };
  }
  if (overallPct >= 75) {
    return {
      title: 'ELITE VANGUARD',
      subtitle: 'Entering Peak Physique Territory',
      color: 'text-emerald-400',
      badgeBg: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300',
      glow: 'shadow-emerald-500/20'
    };
  }
  if (overallPct >= 40) {
    return {
      title: 'IRON CONTENDER',
      subtitle: 'Momentum Locked In',
      color: 'text-cyan-400',
      badgeBg: 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300',
      glow: 'shadow-cyan-500/20'
    };
  }
  if (overallPct >= 10) {
    return {
      title: 'RISING LIFTER',
      subtitle: 'Building Structural Density',
      color: 'text-lime-400',
      badgeBg: 'bg-lime-500/20 border-lime-400/50 text-lime-300',
      glow: 'shadow-lime-500/20'
    };
  }
  return {
    title: 'NOVICE INITIATE',
    subtitle: 'Baseline Set — Time to Climb',
    color: 'text-slate-300',
    badgeBg: 'bg-slate-700/60 border-slate-500/40 text-slate-200',
    glow: 'shadow-slate-900/40'
  };
}

/**
 * Lightweight SVG Sparkline component to visualize PR progression history on each card.
 */
function Sparkline({ history, isBodyweight, isCompleted }) {
  if (!history || history.length < 2) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-slate-500 italic">
        <History className="w-3.5 h-3.5" />
        <span>Log a PR to unlock trendline</span>
      </div>
    );
  }

  const scores = history.map((h) =>
    calculateEffectiveScore(h.weight, h.reps, isBodyweight)
  );
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const range = max - min || 1;

  const width = 120;
  const height = 28;
  const padding = 4;

  const points = scores
    .map((score, idx) => {
      const x =
        padding + (idx / (scores.length - 1)) * (width - padding * 2);
      const y =
        height -
        padding -
        ((score - min) / range) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(' ');

  const strokeColor = isCompleted ? '#fbbf24' : '#34d399';

  return (
    <div className="flex items-center gap-2">
      <svg
        width={width}
        height={height}
        className="overflow-visible"
        aria-label="Progress sparkline"
      >
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
        {scores.map((score, idx) => {
          const x =
            padding + (idx / (scores.length - 1)) * (width - padding * 2);
          const y =
            height -
            padding -
            ((score - min) / range) * (height - padding * 2);
          return (
            <circle
              key={idx}
              cx={x}
              cy={y}
              r={idx === scores.length - 1 ? 3 : 1.8}
              fill={strokeColor}
            />
          );
        })}
      </svg>
      <span className="text-[11px] font-medium text-slate-400">
        {history.length - 1} PR{history.length - 1 === 1 ? '' : 's'}
      </span>
    </div>
  );
}

/**
 * Celebratory Confetti Overlay triggered on PRs and Milestone Completions.
 */
function CelebrationOverlay({ burst }) {
  if (!burst) return null;

  const particles = Array.from({ length: burst.isMilestone ? 42 : 20 });
  const colors = burst.isMilestone
    ? ['#fbbf24', '#f59e0b', '#34d399', '#38bdf8', '#a3e635']
    : ['#34d399', '#a3e635', '#22d3ee', '#fbbf24'];

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {particles.map((_, i) => {
        const left = `${Math.random() * 100}%`;
        const delay = `${Math.random() * 0.25}s`;
        const duration = `${1.1 + Math.random() * 0.9}s`;
        const color = colors[i % colors.length];
        const size = burst.isMilestone ? 10 : 7;

        return (
          <span
            key={i}
            style={{
              left,
              top: '-12px',
              width: `${size}px`,
              height: `${size}px`,
              backgroundColor: color,
              animationDelay: delay,
              animationDuration: duration
            }}
            className="absolute rounded-sm opacity-90 animate-confetti-fall"
          />
        );
      })}
    </div>
  );
}

interface StatsDashboardProps {
  readOnly: boolean;
  username: string;
  onBack: () => void;
  onLogin: () => void;
}

export default function StatsDashboard({
  readOnly,
  username,
  onBack,
  onLogin,
}: StatsDashboardProps) {
  // Goals are loaded from the Postgres-backed API on mount.
  const [goals, setGoals] = useState<Goal[]>([]);
  const [caloriePlan, setCaloriePlan] = useState<CaloriePlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'lifts' | 'deficit'>('lifts');

  const [activeFilter, setActiveFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingGoal, setEditingGoal] = useState<any>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Toast & Celebration States
  const [toast, setToast] = useState<any>(null);
  const [confettiBurst, setConfettiBurst] = useState<any>(null);
  const [recentlyBoostedId, setRecentlyBoostedId] = useState<string | null>(null);

  // New Goal Form State
  const [newGoalForm, setNewGoalForm] = useState<any>({
    name: '',
    category: 'Push',
    muscleGroup: 'Chest',
    isBodyweight: false,
    baselineWeight: 20,
    baselineReps: 10,
    targetWeight: 35,
    targetReps: 8
  });

  // Fetch persisted goals and calorie plan for the viewed user.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (readOnly) {
          const data = await api.getUserStats(username);
          if (active) {
            setGoals(data.goals);
            setCaloriePlan(data.caloriePlan);
          }
        } else {
          const [data, plan] = await Promise.all([
            api.listGoals(),
            api.getCaloriePlan().catch(() => null)
          ]);
          if (active) {
            setGoals(data);
            setCaloriePlan(plan);
          }
        }
      } catch (e: any) {
        if (active) setLoadError(e?.message || 'Unknown error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [readOnly, username]);

  // Trigger visual celebration & toast notification
  const triggerReward = (message, xpGained, isMilestone = false, goalId = null) => {
    setToast({
      id: Date.now(),
      message,
      xp: xpGained,
      isMilestone
    });
    setConfettiBurst({ id: Date.now(), isMilestone });
    if (goalId) {
      setRecentlyBoostedId(goalId);
      setTimeout(() => setRecentlyBoostedId(null), 1200);
    }
  };

  // Surface persistence failures in the same toast area.
  const showApiError = (label, err) => {
    console.error(label, err);
    setToast({
      id: Date.now(),
      message: `${label}: ${err?.message || 'unknown error'}`,
      xp: 0,
      isMilestone: false,
      isError: true
    });
  };

  // Persist a single updated goal to Postgres (PUT upserts by id).
  const persistGoal = (goal: Goal) => {
    if (readOnly) return;
    api.updateGoal(goal).catch((err) => showApiError('Failed to save goal', err));
  };

  const persistCaloriePlan = (plan: CaloriePlan) => {
    if (readOnly) return;
    setCaloriePlan(plan);
    api.saveCaloriePlan(plan).catch((err) => showApiError('Failed to save deficit plan', err));
  };

  const handleDeleteCaloriePlan = () => {
    if (readOnly) return;
    setCaloriePlan(null);
    api.deleteCaloriePlan().catch((err) => showApiError('Failed to delete deficit plan', err));
    setToast({
      id: Date.now(),
      message: 'Deficit plan deleted',
      xp: 0,
      isMilestone: false
    });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!confettiBurst) return;
    const timer = setTimeout(() => setConfettiBurst(null), 2200);
    return () => clearTimeout(timer);
  }, [confettiBurst]);

  // Dashboard Metrics Calculation
  const dashboardStats = useMemo(() => {
    const progressList = goals.map((g) => ({
      goal: g,
      pct: calculateGoalProgress(g)
    }));

    const totalPct =
      progressList.length > 0
        ? Math.round(
            progressList.reduce((acc, item) => acc + item.pct, 0) /
              progressList.length
          )
        : 0;

    const completedCount = progressList.filter((item) => item.pct === 100).length;

    const totalXP = progressList.reduce((acc, item) => {
      const milestoneBonus = item.pct === 100 ? 250 : 0;
      return acc + item.pct * 10 + milestoneBonus;
    }, 0);

    // Push / Pull / Legs Breakdown
    const getCategoryAvg = (cat) => {
      const items = progressList.filter((i) => i.goal.category === cat);
      if (items.length === 0) return 0;
      return Math.round(
        items.reduce((sum, i) => sum + i.pct, 0) / items.length
      );
    };

    return {
      overallPct: totalPct,
      completedCount,
      totalGoals: goals.length,
      totalXP,
      pushAvg: getCategoryAvg('Push'),
      pullAvg: getCategoryAvg('Pull'),
      legsAvg: getCategoryAvg('Legs'),
      rank: getRankDetails(totalPct)
    };
  }, [goals]);

  // Quick update handler for + / - weight or rep steppers on cards
  const handleQuickAdjust = (goalId, field, delta) => {
    if (readOnly) return;
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) return;

    const oldPct = calculateGoalProgress(goal);
    const updated = { ...goal };

    if (field === 'weight') {
      updated.currentWeight = Math.max(
        0,
        Number((goal.currentWeight + delta).toFixed(2))
      );
    } else if (field === 'reps') {
      updated.currentReps = Math.max(1, goal.currentReps + delta);
    }

    // Bail if the value did not actually change
    if (
      updated.currentWeight === goal.currentWeight &&
      updated.currentReps === goal.currentReps
    ) {
      return;
    }

    const newPct = calculateGoalProgress(updated);

    // Append to history since the value changed
    const todayStr = new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    });
    updated.history = [
      ...(goal.history || []),
      {
        date: todayStr,
        weight: updated.currentWeight,
        reps: updated.currentReps
      }
    ].slice(-10);

    if (newPct === 100 && oldPct < 100) {
      triggerReward(
        `MILESTONE UNLOCKED: ${goal.name}!`,
        250,
        true,
        goal.id
      );
    } else if (newPct > oldPct) {
      const gained = Math.max(15, (newPct - oldPct) * 10);
      triggerReward(
        `New PR on ${goal.name}! (${newPct}%)`,
        gained,
        false,
        goal.id
      );
    }

    setGoals((prev) =>
      prev.map((g) => (g.id === goalId ? updated : g))
    );
    persistGoal(updated);
  };

  // Save full modal edits (current, baseline, or adjusted targets)
  const handleSaveEditModal = (e) => {
    e.preventDefault();
    if (readOnly || !editingGoal) return;

    const original = goals.find((g) => g.id === editingGoal.id);
    if (!original) {
      setEditingGoal(null);
      return;
    }

    const oldPct = calculateGoalProgress(original);
    const cleaned = {
      ...editingGoal,
      baselineWeight: Number(editingGoal.baselineWeight) || 0,
      baselineReps: Math.max(1, Number(editingGoal.baselineReps) || 1),
      currentWeight: Number(editingGoal.currentWeight) || 0,
      currentReps: Math.max(1, Number(editingGoal.currentReps) || 1),
      targetWeight: Number(editingGoal.targetWeight) || 0,
      targetReps: Math.max(1, Number(editingGoal.targetReps) || 1)
    };

    const newPct = calculateGoalProgress(cleaned);

    if (
      cleaned.currentWeight !== original.currentWeight ||
      cleaned.currentReps !== original.currentReps
    ) {
      const todayStr = new Date().toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric'
      });
      cleaned.history = [
        ...(original.history || []),
        {
          date: todayStr,
          weight: cleaned.currentWeight,
          reps: cleaned.currentReps
        }
      ].slice(-10);
    }

    if (newPct === 100 && oldPct < 100) {
      triggerReward(
        `MILESTONE UNLOCKED: ${cleaned.name}!`,
        250,
        true,
        cleaned.id
      );
    } else if (newPct > oldPct) {
      triggerReward(
        `Updated ${cleaned.name} (+${newPct - oldPct}%)`,
        (newPct - oldPct) * 10,
        false,
        cleaned.id
      );
    }

    setGoals((prev) => prev.map((g) => (g.id === cleaned.id ? cleaned : g)));
    persistGoal(cleaned);
    setEditingGoal(null);
  };

  // Add new strength goal
  const handleAddNewGoal = (e) => {
    e.preventDefault();
    if (readOnly || !newGoalForm.name.trim()) return;

    const baseW = Number(newGoalForm.baselineWeight) || 0;
    const baseR = Math.max(1, Number(newGoalForm.baselineReps) || 1);

    const created: Goal = {
      id: `custom-${Date.now()}`,
      name: newGoalForm.name.trim(),
      category: newGoalForm.category,
      muscleGroup: newGoalForm.muscleGroup.trim() || newGoalForm.category,
      isBodyweight: Boolean(newGoalForm.isBodyweight),
      baselineWeight: baseW,
      baselineReps: baseR,
      currentWeight: baseW,
      currentReps: baseR,
      targetWeight: Number(newGoalForm.targetWeight) || baseW + 10,
      targetReps: Math.max(1, Number(newGoalForm.targetReps) || baseR),
      history: [{ date: 'Start', weight: baseW, reps: baseR }]
    };

    setGoals((prev) => [created, ...prev]);
    api
      .createGoal(created)
      .catch((err) => showApiError('Failed to create goal', err));

    setIsAddModalOpen(false);
    setNewGoalForm({
      name: '',
      category: 'Push',
      muscleGroup: 'Chest',
      isBodyweight: false,
      baselineWeight: 20,
      baselineReps: 10,
      targetWeight: 35,
      targetReps: 8
    });
    triggerReward(`New Quest Added: ${created.name}`, 50, false, created.id);
  };

  // Delete goal
  const handleDeleteGoal = (id) => {
    if (readOnly) return;
    setGoals((prev) => prev.filter((g) => g.id !== id));
    setEditingGoal(null);
    api.deleteGoal(id).catch((err) => showApiError('Failed to delete goal', err));
  };

  // Reset all progress back to initial defaults
  const handleResetAll = async () => {
    if (readOnly) return;
    try {
      const data = await api.resetGoals();
      setGoals(data);
      setConfirmResetOpen(false);
      setToast({
        id: Date.now(),
        message: 'All lifts reset to starting baseline',
        xp: 0,
        isMilestone: false
      });
    } catch (err: any) {
      setConfirmResetOpen(false);
      showApiError('Failed to reset goals', err);
    }
  };

  // Filtered goals for display
  const filteredGoals = useMemo(() => {
    return goals.filter((goal) => {
      const matchesCat =
        activeFilter === 'All' || goal.category === activeFilter;
      const matchesSearch =
        goal.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        goal.muscleGroup.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [goals, activeFilter, searchQuery]);

  const getCategoryBadgeStyle = (category) => {
    switch (category) {
      case 'Push':
        return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
      case 'Pull':
        return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
      case 'Legs':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      default:
        return 'bg-slate-700/40 text-slate-300 border-slate-600';
    }
  };

  // ----- Loading / connection states -----
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 animate-pulse">
          <Dumbbell className="w-7 h-7 text-slate-950 stroke-[2.5]" />
        </div>
        <p className="text-sm font-semibold text-slate-400">
          Loading your Iron Quest…
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
          <X className="w-7 h-7" />
        </div>
        <div>
          <h1 className="text-lg font-extrabold text-white">
            Couldn't reach the API
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-md">{loadError}</p>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200 pb-20">
      {/* Custom Keyframe Animations */}
      <style>{`
        @keyframes confettiFall {
          0% {
            transform: translateY(0) rotate(0deg) scale(1);
            opacity: 1;
          }
          100% {
            transform: translateY(100vh) rotate(720deg) scale(0.6);
            opacity: 0;
          }
        }
        .animate-confetti-fall {
          animation-name: confettiFall;
          animation-timing-function: cubic-bezier(0.25, 0.46, 0.45, 0.94);
          animation-fill-mode: forwards;
        }
        @keyframes pulseGlow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.4); }
          50% { box-shadow: 0 0 24px 4px rgba(52, 211, 153, 0.35); }
        }
        .animate-pr-glow {
          animation: pulseGlow 1s ease-in-out;
        }
      `}</style>

      {/* Confetti Overlay */}
      <CelebrationOverlay burst={confettiBurst} />

      {/* Floating XP / PR Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm animate-bounce">
          <div
            className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl border backdrop-blur-xl shadow-2xl ${
              toast.isError
                ? 'bg-rose-950/90 border-rose-400/60 text-rose-100 shadow-rose-500/20'
                : toast.isMilestone
                ? 'bg-amber-950/90 border-amber-400/60 text-amber-100 shadow-amber-500/20'
                : 'bg-slate-900/95 border-emerald-400/50 text-emerald-100 shadow-emerald-500/20'
            }`}
          >
            <div
              className={`p-2 rounded-xl ${
                toast.isError
                  ? 'bg-rose-500/20 text-rose-300'
                  : toast.isMilestone
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {toast.isError ? (
                <X className="w-5 h-5" />
              ) : toast.isMilestone ? (
                <Trophy className="w-5 h-5" />
              ) : (
                <Zap className="w-5 h-5" />
              )}
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold leading-tight">{toast.message}</p>
              {toast.xp > 0 && (
                <p
                  className={`text-xs font-extrabold mt-0.5 ${
                    toast.isMilestone ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  +{toast.xp} XP EARNED
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 cursor-pointer" onClick={onBack}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Dumbbell className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                IRON QUEST
              </h1>
              <p className="text-[11px] uppercase tracking-widest text-emerald-400 font-semibold hidden sm:block">
                12% BF Aesthetic Blueprint
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              onClick={() => setActiveTab('lifts')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'lifts'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Dumbbell className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lifts</span>
            </button>
            <button
              onClick={() => setActiveTab('deficit')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'deficit'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Caloric Deficit</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {readOnly ? (
              <>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Read-only
                </span>
                <button
                  onClick={onLogin}
                  className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Login / Sign up
                </button>
                <button
                  onClick={onBack}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 font-bold text-xs cursor-pointer"
                >
                  All Users
                </button>
              </>
            ) : (
              activeTab === 'lifts' && (
                <>
                  <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800">
                    <Flame className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold text-slate-300">
                      {dashboardStats.totalXP.toLocaleString()} XP
                    </span>
                  </div>

                  <button
                    onClick={() => setIsAddModalOpen(true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-bold text-xs sm:text-sm transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Add Goal</span>
                  </button>

                  <button
                    onClick={() => setConfirmResetOpen(true)}
                    title="Reset all lifts to starting baseline"
                    className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </>
              )
            )}
          </div>
        </div>
      </header>

      {activeTab === 'deficit' ? (
        <CalorieTracker
          plan={caloriePlan}
          readOnly={readOnly}
          onSavePlan={persistCaloriePlan}
          onDeletePlan={handleDeleteCaloriePlan}
          onNotify={(message, isMilestone = false) =>
            triggerReward(message, 0, isMilestone)
          }
        />
      ) : (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6 sm:space-y-8">
        {readOnly && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-900/90 border border-cyan-500/30">
            <p className="text-sm text-slate-300">
              Viewing <span className="font-extrabold text-white">{username}</span>'s stats in read-only mode. Only the account owner can make changes.
            </p>
            <button
              onClick={onLogin}
              className="text-xs font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              Log in to edit your own stats &rarr;
            </button>
          </div>
        )}
        {/* Top Hero Summary Dashboard */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Overall Completion */}
          <div className="relative overflow-hidden rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col justify-between shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Overall Completion
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl sm:text-4xl font-black text-white">
                    {dashboardStats.overallPct}%
                  </span>
                  <span className="text-xs font-semibold text-emerald-400">
                    to target
                  </span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4">
              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-lime-400 to-cyan-400 rounded-full transition-all duration-500"
                  style={{ width: `${dashboardStats.overallPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                {100 - dashboardStats.overallPct}% remaining across{' '}
                {dashboardStats.totalGoals} key lifts
              </p>
            </div>
          </div>

          {/* Card 2: Milestones Unlocked */}
          <div className="relative overflow-hidden rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col justify-between shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Milestones Unlocked
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl sm:text-4xl font-black text-amber-400">
                    {dashboardStats.completedCount}
                  </span>
                  <span className="text-base font-bold text-slate-500">
                    / {dashboardStats.totalGoals}
                  </span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400">
                <Trophy className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-1.5">
              {goals.map((g) => {
                const done = calculateGoalProgress(g) === 100;
                return (
                  <div
                    key={g.id}
                    title={`${g.name}: ${calculateGoalProgress(g)}%`}
                    className={`h-2 flex-1 rounded-full transition-all duration-300 ${
                      done ? 'bg-amber-400 shadow-sm shadow-amber-400/50' : 'bg-slate-800'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Card 3: Rank / Athlete Level */}
          <div
            className={`relative overflow-hidden rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col justify-between shadow-xl ${dashboardStats.rank.glow}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Current Rank
                </p>
                <h2
                  className={`text-xl sm:text-2xl font-black tracking-tight mt-1 ${dashboardStats.rank.color}`}
                >
                  {dashboardStats.rank.title}
                </h2>
              </div>
              <div className="p-2.5 rounded-xl bg-cyan-500/15 text-cyan-400 shrink-0">
                <Award className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                {dashboardStats.rank.subtitle}
              </span>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${dashboardStats.rank.badgeBg}`}
              >
                {dashboardStats.totalXP} XP
              </span>
            </div>
          </div>

          {/* Card 4: Push / Pull / Legs Balance */}
          <div className="relative overflow-hidden rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col justify-between shadow-xl">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Split Balance
              </p>
              <Scale className="w-4 h-4 text-slate-400" />
            </div>

            <div className="space-y-2.5">
              {/* Push */}
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-cyan-300">Push</span>
                  <span className="text-slate-300">{dashboardStats.pushAvg}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 rounded-full transition-all duration-500"
                    style={{ width: `${dashboardStats.pushAvg}%` }}
                  />
                </div>
              </div>

              {/* Pull */}
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-indigo-300">Pull</span>
                  <span className="text-slate-300">{dashboardStats.pullAvg}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-400 rounded-full transition-all duration-500"
                    style={{ width: `${dashboardStats.pullAvg}%` }}
                  />
                </div>
              </div>

              {/* Legs */}
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-emerald-300">Legs</span>
                  <span className="text-slate-300">{dashboardStats.legsAvg}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 rounded-full transition-all duration-500"
                    style={{ width: `${dashboardStats.legsAvg}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Filter Tabs & Search Bar */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 border border-slate-800/80 p-3 rounded-2xl">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {['All', 'Push', 'Pull', 'Legs'].map((tab) => {
              const count =
                tab === 'All'
                  ? goals.length
                  : goals.filter((g) => g.category === tab).length;
              const isActive = activeFilter === tab;

              return (
                <button
                  key={tab}
                  onClick={() => setActiveFilter(tab)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                      : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span>{tab}</span>
                  <span
                    className={`text-[11px] px-1.5 py-0.2 rounded-md ${
                      isActive
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-slate-700/80 text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter lifts or muscles..."
              className="w-full bg-slate-950/90 border border-slate-800 focus:border-emerald-500/60 rounded-xl px-3.5 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>

        {/* Strength Goals Grid */}
        {filteredGoals.length === 0 ? (
          <div className="text-center py-16 bg-slate-900/40 border border-dashed border-slate-800 rounded-3xl">
            <Dumbbell className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-300">No lifts found</h3>
            <p className="text-sm text-slate-500 mt-1">
              Try switching category tabs or adding a new strength goal.
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredGoals.map((goal) => {
              const progressPct = calculateGoalProgress(goal);
              const isCompleted = progressPct === 100;
              const isBoosted = recentlyBoostedId === goal.id;

              // Determine appropriate weight increment step (+2.5kg default, +1.25kg for smaller isolation/raises)
              const weightStep =
                goal.targetWeight <= 25 && !goal.isBodyweight ? 1.25 : 2.5;

              return (
                <div
                  key={goal.id}
                  className={`group relative rounded-2xl border p-5 transition-all duration-300 flex flex-col justify-between ${
                    isCompleted
                      ? 'bg-gradient-to-b from-amber-950/25 via-slate-900 to-slate-900 border-amber-400/50 shadow-lg shadow-amber-500/10'
                      : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-lg'
                  } ${isBoosted ? 'animate-pr-glow' : ''}`}
                >
                  {/* Top Row: Tags & Edit Button */}
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${getCategoryBadgeStyle(
                            goal.category
                          )}`}
                        >
                          {goal.category}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-400">
                          {goal.muscleGroup}
                        </span>
                        {isCompleted && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/40">
                            <Sparkles className="w-3 h-3" />
                            UNLOCKED
                          </span>
                        )}
                      </div>

                      {!readOnly && (
                        <button
                          onClick={() => setEditingGoal({ ...goal })}
                          title="Edit current stats or adjust target"
                          className="p-2 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Lift Title */}
                    <h3 className="text-lg font-extrabold text-white mt-3 tracking-tight flex items-center gap-2">
                      <span>{goal.name}</span>
                      {isCompleted && (
                        <CheckCircle2 className="w-5 h-5 text-amber-400 shrink-0" />
                      )}
                    </h3>

                    {/* Current vs Target Comparison Box */}
                    <div className="mt-4 grid grid-cols-2 gap-2.5 bg-slate-950/75 border border-slate-800/90 rounded-xl p-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                          Current Lift
                        </span>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          <span
                            className={`text-base sm:text-lg font-black ${
                              isCompleted ? 'text-amber-300' : 'text-emerald-400'
                            }`}
                          >
                            {formatWeight(goal.currentWeight, goal.isBodyweight)}
                          </span>
                          <span className="text-xs font-bold text-slate-400">
                            × {goal.currentReps}
                          </span>
                        </div>
                      </div>

                      <div className="border-l border-slate-800 pl-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                          <Target className="w-3 h-3 text-amber-400" />
                          Target Goal
                        </span>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          <span className="text-base sm:text-lg font-black text-slate-100">
                            {formatWeight(goal.targetWeight, goal.isBodyweight)}
                          </span>
                          <span className="text-xs font-bold text-slate-400">
                            × {goal.targetReps}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Animated Progress Bar */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                        <span className="text-slate-400">
                          Start: {formatWeight(goal.baselineWeight, goal.isBodyweight)} ×{' '}
                          {goal.baselineReps}
                        </span>
                        <span
                          className={
                            isCompleted ? 'text-amber-400' : 'text-emerald-400'
                          }
                        >
                          {progressPct}%
                        </span>
                      </div>

                      <div className="w-full h-3 bg-slate-950 rounded-full p-0.5 border border-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isCompleted
                              ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300'
                              : 'bg-gradient-to-r from-emerald-500 via-lime-400 to-cyan-400'
                          }`}
                          style={{ width: `${Math.max(4, progressPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Bottom Interactive Quick Steppers & Sparkline */}
                  <div className="mt-5 pt-3.5 border-t border-slate-800/80 space-y-3">
                    {!readOnly && (
                    <div className="grid grid-cols-2 gap-2">
                      {/* Weight Stepper */}
                      <div className="flex items-center justify-between bg-slate-950/90 border border-slate-800 rounded-xl px-2 py-1.5">
                        <button
                          onClick={() =>
                            handleQuickAdjust(goal.id, 'weight', -weightStep)
                          }
                          aria-label="Decrease weight"
                          className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 active:scale-90 transition-all cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <div className="text-center">
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 block leading-none">
                            Weight
                          </span>
                          <span className="text-xs font-bold text-slate-200">
                            ±{weightStep}kg
                          </span>
                        </div>
                        <button
                          onClick={() =>
                            handleQuickAdjust(goal.id, 'weight', weightStep)
                          }
                          aria-label="Increase weight"
                          className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 active:scale-90 transition-all cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Reps Stepper */}
                      <div className="flex items-center justify-between bg-slate-950/90 border border-slate-800 rounded-xl px-2 py-1.5">
                        <button
                          onClick={() => handleQuickAdjust(goal.id, 'reps', -1)}
                          aria-label="Decrease reps"
                          className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 active:scale-90 transition-all cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <div className="text-center">
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 block leading-none">
                            Reps
                          </span>
                          <span className="text-xs font-bold text-slate-200">
                            ±1 rep
                          </span>
                        </div>
                        <button
                          onClick={() => handleQuickAdjust(goal.id, 'reps', 1)}
                          aria-label="Increase reps"
                          className="p-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 active:scale-90 transition-all cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    )}

                    {/* Sparkline & Full Update Trigger */}
                    <div className="flex items-center justify-between pt-0.5">
                      <Sparkline
                        history={goal.history}
                        isBodyweight={goal.isBodyweight}
                        isCompleted={isCompleted}
                      />

                      {!readOnly && (
                        <button
                          onClick={() => setEditingGoal({ ...goal })}
                          className="text-xs font-bold text-slate-400 hover:text-emerald-400 inline-flex items-center gap-0.5 transition-colors cursor-pointer"
                        >
                          <span>Edit</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </main>
      )}

      {/* Edit Lift & Target Modal */}
      {!readOnly && editingGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700/80 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Update Lift & Targets
                </span>
                <h3 className="text-xl font-extrabold text-white">
                  {editingGoal.name}
                </h3>
              </div>
              <button
                onClick={() => setEditingGoal(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditModal} className="mt-5 space-y-4">
              {/* Current Stats */}
              <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-emerald-500/20 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Current Performance
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      {editingGoal.isBodyweight
                        ? 'Added Load (+kg)'
                        : 'Current Weight (kg)'}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={editingGoal.currentWeight}
                      onChange={(e) =>
                        setEditingGoal({
                          ...editingGoal,
                          currentWeight: e.target.value
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Current Reps
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editingGoal.currentReps}
                      onChange={(e) =>
                        setEditingGoal({
                          ...editingGoal,
                          currentReps: e.target.value
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Target Stats */}
              <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-amber-500/20 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Target Milestone Goal
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      {editingGoal.isBodyweight
                        ? 'Target Added (+kg)'
                        : 'Target Weight (kg)'}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={editingGoal.targetWeight}
                      onChange={(e) =>
                        setEditingGoal({
                          ...editingGoal,
                          targetWeight: e.target.value
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Target Reps
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editingGoal.targetReps}
                      onChange={(e) =>
                        setEditingGoal({
                          ...editingGoal,
                          targetReps: e.target.value
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Baseline Stats */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Starting Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={editingGoal.baselineWeight}
                    onChange={(e) =>
                      setEditingGoal({
                        ...editingGoal,
                        baselineWeight: e.target.value
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Starting Reps
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editingGoal.baselineReps}
                    onChange={(e) =>
                      setEditingGoal({
                        ...editingGoal,
                        baselineReps: e.target.value
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => handleDeleteGoal(editingGoal.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingGoal(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-emerald-500/20 cursor-pointer"
                  >
                    Save Progress
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Strength Goal Modal */}
      {!readOnly && isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700/80 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                  New Milestone
                </span>
                <h3 className="text-xl font-extrabold text-white">
                  Add Strength Goal
                </h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddNewGoal} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Exercise Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Weighted Dips or Cable Flyes"
                  value={newGoalForm.name}
                  onChange={(e) =>
                    setNewGoalForm({ ...newGoalForm, name: e.target.value })
                  }
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Movement Split
                  </label>
                  <select
                    value={newGoalForm.category}
                    onChange={(e) =>
                      setNewGoalForm({
                        ...newGoalForm,
                        category: e.target.value
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none"
                  >
                    <option value="Push">Push</option>
                    <option value="Pull">Pull</option>
                    <option value="Legs">Legs</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Muscle Group
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Chest, Back, Quads"
                    value={newGoalForm.muscleGroup}
                    onChange={(e) =>
                      setNewGoalForm({
                        ...newGoalForm,
                        muscleGroup: e.target.value
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newGoalForm.isBodyweight}
                  onChange={(e) =>
                    setNewGoalForm({
                      ...newGoalForm,
                      isBodyweight: e.target.checked
                    })
                  }
                  className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                />
                <span>Bodyweight exercise (track added +kg load)</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                  <span className="text-[11px] font-bold uppercase text-slate-400 block">
                    Starting Baseline
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 block">
                        Weight (kg)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={newGoalForm.baselineWeight}
                        onChange={(e) =>
                          setNewGoalForm({
                            ...newGoalForm,
                            baselineWeight: e.target.value
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">
                        Reps
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={newGoalForm.baselineReps}
                        onChange={(e) =>
                          setNewGoalForm({
                            ...newGoalForm,
                            baselineReps: e.target.value
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold text-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-amber-500/25 space-y-2">
                  <span className="text-[11px] font-bold uppercase text-amber-400 block">
                    Target Goal
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 block">
                        Weight (kg)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={newGoalForm.targetWeight}
                        onChange={(e) =>
                          setNewGoalForm({
                            ...newGoalForm,
                            targetWeight: e.target.value
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">
                        Reps
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={newGoalForm.targetReps}
                        onChange={(e) =>
                          setNewGoalForm({
                            ...newGoalForm,
                            targetReps: e.target.value
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold text-white"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-emerald-500/20 cursor-pointer"
                >
                  Create Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Reset Confirmation Modal (No browser confirm() used) */}
      {!readOnly && confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-700 p-6 shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto mb-3">
              <RotateCcw className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-white">
              Reset All Strength Progress?
            </h3>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              This will restore all 12 lifts back to your original starting
              baselines and clear your logged PR history.
            </p>
            <div className="flex items-center justify-center gap-3 mt-6">
              <button
                onClick={() => setConfirmResetOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Keep Progress
              </button>
              <button
                onClick={handleResetAll}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Yes, Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
