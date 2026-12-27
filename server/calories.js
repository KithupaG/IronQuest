import { pool } from './db.js';

const PLAN_ID = 'default';
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_DAYS = 366;

function badRequest(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

export function parseDate(value) {
  const match = DATE_RE.exec(String(value || '').trim());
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

export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

export function countDays(startDate, endDate) {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
}

export function normalizeCaloriePlan(input = {}) {
  const startDate = String(input.startDate ?? '').trim();
  const endDate = String(input.endDate ?? '').trim();
  if (!parseDate(startDate) || !parseDate(endDate)) {
    throw badRequest('startDate and endDate must be valid YYYY-MM-DD dates');
  }

  const totalDays = countDays(startDate, endDate);
  if (totalDays < 1) {
    throw badRequest('endDate must be on or after startDate');
  }
  if (totalDays > MAX_DAYS) {
    throw badRequest(`time period cannot exceed ${MAX_DAYS} days`);
  }

  const dailyCalorieGoal = Number(input.dailyCalorieGoal);
  if (
    !Number.isFinite(dailyCalorieGoal) ||
    !Number.isInteger(Math.round(dailyCalorieGoal)) ||
    Math.round(dailyCalorieGoal) < 300 ||
    Math.round(dailyCalorieGoal) > 10000
  ) {
    throw badRequest('dailyCalorieGoal must be between 300 and 10000 kcal');
  }

  const byDate = new Map();
  if (Array.isArray(input.days)) {
    for (const entry of input.days) {
      const date = String(entry?.date ?? '').trim();
      const status = entry?.status;
      if (!parseDate(date) || date < startDate || date > endDate) continue;
      if (status !== 'hit' && status !== 'missed') continue;
      byDate.set(date, status);
    }
  }

  return {
    startDate,
    endDate,
    dailyCalorieGoal: Math.round(dailyCalorieGoal),
    days: Array.from(byDate.entries())
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([date, status]) => ({ date, status })),
  };
}

export async function fetchCaloriePlan(userId) {
  const planRes = await pool.query(
    `SELECT id,
            to_char(start_date, 'YYYY-MM-DD') AS start_date,
            to_char(end_date, 'YYYY-MM-DD') AS end_date,
            daily_calorie_goal
       FROM calorie_plans WHERE user_id = $1`,
    [userId]
  );
  if (planRes.rows.length === 0) return null;

  const row = planRes.rows[0];
  const daysRes = await pool.query(
    `SELECT to_char(day_date, 'YYYY-MM-DD') AS day_date, status
       FROM calorie_days WHERE plan_id = $1 ORDER BY day_date ASC`,
    [row.id]
  );
  return {
    id: row.id,
    startDate: row.start_date,
    endDate: row.end_date,
    dailyCalorieGoal: row.daily_calorie_goal,
    days: daysRes.rows.map((d) => ({ date: d.day_date, status: d.status })),
  };
}

export async function upsertCaloriePlan(plan, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await pool.query(
      'SELECT id FROM calorie_plans WHERE user_id = $1',
      [userId]
    );
    const planId = existing.rows[0]?.id || `u${userId}-${PLAN_ID}`;
    await client.query(
      `INSERT INTO calorie_plans (id, user_id, start_date, end_date, daily_calorie_goal)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET
         start_date = EXCLUDED.start_date,
         end_date = EXCLUDED.end_date,
         daily_calorie_goal = EXCLUDED.daily_calorie_goal,
         updated_at = now()
       WHERE calorie_plans.user_id = EXCLUDED.user_id`,
      [planId, userId, plan.startDate, plan.endDate, plan.dailyCalorieGoal]
    );
    await client.query('DELETE FROM calorie_days WHERE plan_id = $1', [planId]);
    for (const day of plan.days) {
      await client.query(
        `INSERT INTO calorie_days (plan_id, user_id, day_date, status)
         VALUES ($1, $2, $3, $4)`,
        [planId, userId, day.date, day.status]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return fetchCaloriePlan(userId);
}

export async function deleteCaloriePlan(userId) {
  await pool.query('DELETE FROM calorie_days WHERE user_id = $1', [userId]);
  await pool.query('DELETE FROM calorie_plans WHERE user_id = $1', [userId]);
}
