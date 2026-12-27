import React, { useEffect, useMemo, useState } from 'react';
import {
  Utensils,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  XCircle,
  Flame,
  Check,
  X,
  Save,
  RotateCcw,
  Sparkles,
  Target,
  Zap
} from 'lucide-react';
import type { CalorieDayStatus, CaloriePlan } from './types';

function parseDate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function toLocalDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function addDays(dateStr: string, amount: number): string {
  const date = parseDate(dateStr);
  if (!date) return dateStr;
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function countDays(startDate: string, endDate: string): number {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
}

function enumerateDates(startDate: string, endDate: string): string[] {
  const total = countDays(startDate, endDate);
  if (total <= 0 || total > 366) return [];
  return Array.from({ length: total }, (_, i) => addDays(startDate, i));
}

function formatShortDate(dateStr: string): string {
  const date = parseDate(dateStr);
  if (!date) return dateStr;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  });
}

function formatRangeDate(dateStr: string): string {
  const date = parseDate(dateStr);
  if (!date) return dateStr;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

function weekdayLabel(dateStr: string): string {
  const date = parseDate(dateStr);
  if (!date) return '';
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    timeZone: 'UTC'
  });
}

interface CalorieTrackerProps {
  plan: CaloriePlan | null;
  readOnly?: boolean;
  onSavePlan: (plan: CaloriePlan) => void;
  onDeletePlan: () => void;
  onNotify: (message: string, isMilestone?: boolean) => void;
}

export default function CalorieTracker({
  plan,
  readOnly = false,
  onSavePlan,
  onDeletePlan,
  onNotify
}: CalorieTrackerProps) {
  const today = useMemo(() => toLocalDateString(new Date()), []);
  const defaultStart = today;
  const defaultEnd = addDays(today, 29);

  const [form, setForm] = useState({
    startDate: plan?.startDate || defaultStart,
    endDate: plan?.endDate || defaultEnd,
    dailyCalorieGoal: String(plan?.dailyCalorieGoal ?? 2000)
  });

  useEffect(() => {
    if (!plan) return;
    setForm({
      startDate: plan.startDate,
      endDate: plan.endDate,
      dailyCalorieGoal: String(plan.dailyCalorieGoal)
    });
  }, [plan?.id, plan?.startDate, plan?.endDate, plan?.dailyCalorieGoal]);

  const formDays = countDays(form.startDate, form.endDate);
  const formGoal = Number(form.dailyCalorieGoal);
  const formValid =
    formDays >= 1 &&
    formDays <= 366 &&
    Number.isInteger(formGoal) &&
    formGoal >= 300 &&
    formGoal <= 10000;

  const formError = !formValid
    ? formDays < 1
      ? 'End date must be on or after the start date.'
      : formDays > 366
      ? 'Choose a time period of 366 days or fewer.'
      : 'Daily calorie cap must be between 300 and 10,000 kcal.'
    : null;

  const formChanged =
    !plan ||
    form.startDate !== plan.startDate ||
    form.endDate !== plan.endDate ||
    Number(form.dailyCalorieGoal) !== plan.dailyCalorieGoal;

  const dayDates = useMemo(
    () => (plan ? enumerateDates(plan.startDate, plan.endDate) : []),
    [plan?.startDate, plan?.endDate]
  );

  const statusByDate = useMemo(() => {
    const map = new Map<string, CalorieDayStatus>();
    for (const day of plan?.days || []) map.set(day.date, day.status);
    return map;
  }, [plan?.days]);

  const totalDays = dayDates.length;
  const hitDays = dayDates.filter((d) => statusByDate.get(d) === 'hit').length;
  const missedDays = dayDates.filter((d) => statusByDate.get(d) === 'missed').length;
  const progressPct =
    totalDays > 0 ? Math.round((hitDays / totalDays) * 100) : 0;

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !formValid) return;

    const keptStatuses = statusByDate;
    const days = enumerateDates(form.startDate, form.endDate)
      .filter((date) => keptStatuses.has(date))
      .map((date) => ({ date, status: keptStatuses.get(date)! }));

    const updated: CaloriePlan = {
      id: plan?.id || 'default',
      startDate: form.startDate,
      endDate: form.endDate,
      dailyCalorieGoal: formGoal,
      days
    };

    onSavePlan(updated);
    onNotify(`Deficit plan saved — ${countDays(form.startDate, form.endDate)} days`);
  };

  const handleDayStatus = (date: string, status: CalorieDayStatus) => {
    if (readOnly || !plan) return;
    const nextStatus: CalorieDayStatus | undefined =
      statusByDate.get(date) === status ? undefined : status;

    const updatedMap = new Map(statusByDate);
    if (nextStatus) updatedMap.set(date, nextStatus);
    else updatedMap.delete(date);

    const days = Array.from(updatedMap.entries())
      .filter(([d]) => d >= plan.startDate && d <= plan.endDate)
      .map(([d, dayStatus]) => ({ date: d, status: dayStatus }));

    const updated: CaloriePlan = { ...plan, days };
    const newHitDays = days.filter((d) => d.status === 'hit').length;
    const newPct = totalDays > 0 ? Math.round((newHitDays / totalDays) * 100) : 0;

    onSavePlan(updated);

    if (nextStatus === 'hit') {
      if (newPct === 100 && progressPct < 100) {
        onNotify('Caloric deficit complete — 100%!', true);
      } else {
        onNotify(`Calorie goal hit on ${formatShortDate(date)} — ${newPct}%`);
      }
    } else if (nextStatus === 'missed') {
      onNotify(
        `Marked missed on ${formatShortDate(date)} — progress unchanged (${progressPct}%)`
      );
    } else {
      onNotify(`Cleared ${formatShortDate(date)}`);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6 sm:space-y-8">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-slate-800 p-5 sm:p-7 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-emerald-400">
              <Utensils className="w-4 h-4" />
              <span>Caloric Deficit Tracker</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {plan ? formatRangeDate(plan.startDate) : 'Set Your Deficit Window'}
              {plan && (
                <>
                  <span className="text-slate-500 mx-2">→</span>
                  {formatRangeDate(plan.endDate)}
                </>
              )}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800">
                <Target className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-bold text-slate-200">
                  {plan ? plan.dailyCalorieGoal.toLocaleString() : formGoal.toLocaleString()} kcal
                </span>
                <span>/ day cap</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800">
                <CalendarRange className="w-3.5 h-3.5 text-cyan-400" />
                <span className="font-bold text-slate-200">{totalDays || formDays}</span>
                <span>days in period</span>
              </span>
            </div>
          </div>

          <div className="w-full lg:max-w-md">
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Deficit Progress
              </span>
              <span
                className={`text-3xl font-black ${
                  progressPct === 100 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {progressPct}%
              </span>
            </div>
            <div className="relative w-full h-4 bg-slate-950 rounded-full p-0.5 border border-slate-800">
              <div
                className={`relative h-full rounded-full transition-all duration-500 ${
                  progressPct === 100
                    ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300'
                    : 'bg-gradient-to-r from-emerald-500 via-lime-400 to-cyan-400'
                }`}
                style={{ width: `${progressPct}%` }}
              >
                {progressPct > 0 && (
                  <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-4 h-4 rounded-full bg-white border-2 border-emerald-400 shadow-md shadow-emerald-400/50" />
                )}
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              {plan ? (
                <>
                  <span className="font-bold text-emerald-400">{hitDays}</span> of{' '}
                  <span className="font-bold text-slate-200">{totalDays}</span> days hit
                  {' · '}
                  {totalDays - hitDays} more to reach 100%
                </>
              ) : (
                'Create a plan to start logging your daily calorie goals.'
              )}
            </p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Days
            </p>
            <CalendarDays className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-3xl font-black text-white mt-2">{totalDays}</p>
          <p className="text-[11px] text-slate-500 mt-1">Days in your window</p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Days Hit
            </p>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-black text-emerald-400 mt-2">{hitDays}</p>
          <p className="text-[11px] text-slate-500 mt-1">Advanced the slider</p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Days Missed
            </p>
            <XCircle className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-3xl font-black text-rose-400 mt-2">{missedDays}</p>
          <p className="text-[11px] text-slate-500 mt-1">Slider left unchanged</p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Days Remaining
            </p>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-3xl font-black text-amber-400 mt-2">
            {Math.max(0, totalDays - hitDays)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Hits needed for 100%</p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-4 rounded-2xl bg-slate-900/90 border border-slate-800 p-5 shadow-xl h-fit">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                Goal Time Period
              </span>
              <h3 className="text-lg font-extrabold text-white mt-0.5">
                Deficit Setup
              </h3>
            </div>
            <CalendarRange className="w-5 h-5 text-emerald-400" />
          </div>

          <form onSubmit={handleSavePlan} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                readOnly={readOnly}
                value={form.startDate}
                onChange={(e) =>
                  setForm({ ...form, startDate: e.target.value })
                }
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Goal End Date
              </label>
              <input
                type="date"
                required
                readOnly={readOnly}
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none disabled:opacity-70"
              />
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
              <span className="text-xs text-slate-400">Individual days</span>
              <span className="text-sm font-extrabold text-cyan-400">
                {formDays > 0 ? formDays : 0} days
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Daily Calorie Cap (kcal)
              </label>
              <input
                type="number"
                required
                readOnly={readOnly}
                min="300"
                max="10000"
                step="50"
                value={form.dailyCalorieGoal}
                onChange={(e) =>
                  setForm({ ...form, dailyCalorieGoal: e.target.value })
                }
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white focus:outline-none disabled:opacity-70"
              />
              <p className="text-[11px] text-slate-500 mt-1.5">
                Stay at or under this cap to hit a day.
              </p>
            </div>

            {formError && (
              <p className="text-xs font-semibold text-rose-400">{formError}</p>
            )}

            {readOnly && (
              <p className="text-xs text-slate-400 pt-1">
                Read-only view. Log in as the owner to edit this plan.
              </p>
            )}

            {!readOnly && (
            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={!formValid || !formChanged}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-950 text-xs font-extrabold transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{plan ? 'Save Period' : 'Start Deficit Plan'}</span>
              </button>
              {plan && (
                <button
                  type="button"
                  onClick={onDeletePlan}
                  title="Delete deficit plan and all logged days"
                  className="p-2.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
            )}
          </form>
        </section>

        <section className="lg:col-span-8 rounded-2xl bg-slate-900/90 border border-slate-800 p-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                Daily Log
              </span>
              <h3 className="text-lg font-extrabold text-white mt-0.5">
                Mark Each Day
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-500" />
                Hit (+progress)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-rose-500" />
                Missed (no change)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-slate-800 border border-slate-700" />
                Unmarked
              </span>
            </div>
          </div>

          {!plan ? (
            <div className="text-center py-14">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto mb-3">
                <Utensils className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-slate-200">
                Set your goal time period to begin
              </h4>
              <p className="text-xs text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
                Choose your start and end dates plus a daily calorie cap, then
                mark each day you hit your goal to move the progress slider.
              </p>
            </div>
          ) : (
            <>
              {!readOnly && (
                <p className="text-[11px] text-slate-500 mt-3 mb-4 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Hit advances the progress slider · Miss records the day without
                  changing it · Click an active button again to clear.
                </p>
              )}
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 gap-2">
                {dayDates.map((date) => {
                  const status = statusByDate.get(date);
                  const isToday = date === today;
                  const dayNumber = parseDate(date)!.getUTCDate();

                  return (
                    <div
                      key={date}
                      title={`${formatRangeDate(date)} — ${
                        status === 'hit'
                          ? 'Goal Hit'
                          : status === 'missed'
                          ? 'Missed'
                          : 'Unmarked'
                      }`}
                      className={`relative rounded-xl border p-2.5 text-left transition-all flex flex-col justify-between min-h-[92px] ${
                        status === 'hit'
                          ? 'bg-emerald-500/20 border-emerald-400/60 shadow-md shadow-emerald-500/10'
                          : status === 'missed'
                          ? 'bg-rose-500/15 border-rose-400/50'
                          : 'bg-slate-950/80 border-slate-800 hover:border-slate-600'
                      } ${isToday ? 'ring-2 ring-cyan-400/70 ring-offset-1 ring-offset-slate-900' : ''}`}
                    >
                      <div className="flex items-start justify-between">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            status === 'hit'
                              ? 'text-emerald-300'
                              : status === 'missed'
                              ? 'text-rose-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {weekdayLabel(date)}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {formatShortDate(date).split(' ')[0]}
                        </span>
                      </div>
                      <span
                        className={`text-lg font-black leading-none my-1 ${
                          status === 'hit'
                            ? 'text-emerald-300'
                            : status === 'missed'
                            ? 'text-rose-300'
                            : 'text-slate-200'
                        }`}
                      >
                        {dayNumber}
                      </span>
                      {readOnly ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          {status === 'hit'
                            ? 'Hit'
                            : status === 'missed'
                            ? 'Missed'
                            : '—'}
                        </span>
                      ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDayStatus(date, 'hit')}
                          aria-label={`Mark ${formatRangeDate(date)} as hit`}
                          title="Hit calorie goal (+progress)"
                          className={`flex-1 flex items-center justify-center rounded-md py-1 border transition-all active:scale-90 cursor-pointer ${
                            status === 'hit'
                              ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                              : 'bg-slate-900/80 border-slate-800 text-slate-500 hover:text-emerald-400 hover:border-emerald-500/40'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDayStatus(date, 'missed')}
                          aria-label={`Mark ${formatRangeDate(date)} as missed`}
                          title="Missed calorie goal (slider unchanged)"
                          className={`flex-1 flex items-center justify-center rounded-md py-1 border transition-all active:scale-90 cursor-pointer ${
                            status === 'missed'
                              ? 'bg-rose-500 border-rose-400 text-slate-950'
                              : 'bg-slate-900/80 border-slate-800 text-slate-500 hover:text-rose-400 hover:border-rose-500/40'
                          }`}
                        >
                          <X className="w-3.5 h-3.5 stroke-[3]" />
                        </button>
                      </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {progressPct === 100 && (
                <div className="mt-5 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Every day hit — caloric deficit goal conquered!</span>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
