import React from 'react';
import {
  Dumbbell,
  Users,
  Trophy,
  Flame,
  ChevronRight,
  Eye,
  LogIn,
  Utensils,
  RefreshCw,
  X,
} from 'lucide-react';
import type { User, UserSummary } from './types';

interface UsersHomeProps {
  users: UserSummary[];
  currentUser: User | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onViewStats: (username: string) => void;
  onLogin: () => void;
}

export default function UsersHome({
  users,
  currentUser,
  loading,
  error,
  onRetry,
  onViewStats,
  onLogin,
}: UsersHomeProps) {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-slate-800 p-6 sm:p-9 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-emerald-400">
              <Users className="w-4 h-4" />
              <span>Iron Quest Community</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              Registered Athletes
            </h1>
            <p className="text-sm text-slate-400 max-w-xl leading-relaxed">
              Browse everyone's strength progression and caloric deficit stats.
              You can view any athlete's stats, but only the logged-in owner can
              update their own.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-5 py-3 rounded-2xl bg-slate-950/80 border border-slate-800 text-center">
              <p className="text-2xl font-black text-emerald-400">{users.length}</p>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                Athletes
              </p>
            </div>
            {!currentUser && (
              <button
                onClick={onLogin}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-emerald-500/20 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Log In / Sign Up</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin text-emerald-400" />
          <p className="text-sm font-semibold">Loading athletes...</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
            <X className="w-6 h-6" />
          </div>
          <p className="text-sm text-rose-300">{error}</p>
          <button
            onClick={onRetry}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : users.length === 0 ? (
        <div className="text-center py-20 bg-slate-900/40 border border-dashed border-slate-800 rounded-3xl">
          <Users className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-300">No registered users yet</h3>
          <p className="text-sm text-slate-500 mt-1">
            Sign up to create the first athlete profile.
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {users.map((user) => {
            const isOwn = currentUser?.id === user.id;
            return (
              <div
                key={user.id}
                className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 p-5 shadow-lg transition-all flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-400/90 to-cyan-500/90 text-slate-950 font-black text-lg flex items-center justify-center">
                        {user.username.slice(0, 1).toUpperCase()}
                      </div>
                      <div>
                        <h2 className="text-lg font-extrabold text-white tracking-tight flex items-center gap-2">
                          {user.username}
                          {isOwn && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              You
                            </span>
                          )}
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          {user.goalCount} strength goals
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] font-bold text-slate-400">
                      <Eye className="w-3 h-3" />
                      View
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <span>Strength</span>
                        <Trophy className="w-3.5 h-3.5 text-amber-400" />
                      </div>
                      <p className="text-2xl font-black text-white mt-1">
                        {user.overallPct}%
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {user.completedCount}/{user.goalCount} milestones
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <span>Deficit</span>
                        <Utensils className="w-3.5 h-3.5 text-cyan-400" />
                      </div>
                      <p className="text-2xl font-black text-emerald-400 mt-1">
                        {user.caloriePlan ? `${user.caloriePlan.progressPct}%` : '—'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {user.caloriePlan
                          ? `${user.caloriePlan.hitDays}/${user.caloriePlan.totalDays} days hit`
                          : 'No plan yet'}
                      </p>
                    </div>
                  </div>

                  {user.caloriePlan && (
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      <span>
                        Daily cap: {user.caloriePlan.dailyCalorieGoal.toLocaleString()} kcal
                      </span>
                    </div>
                  )}
                </div>

                <button
                  onClick={() => onViewStats(user.username)}
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-emerald-500 text-slate-200 hover:text-slate-950 text-xs font-extrabold transition-all cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Dumbbell className="w-4 h-4" />
                    {isOwn ? 'View / Edit My Stats' : `View ${user.username}'s Stats`}
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </section>
      )}
    </main>
  );
}
