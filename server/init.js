import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';
import { INITIAL_GOALS } from './seed-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Poll until Postgres accepts connections (useful when the DB boots in Docker). */
export async function waitForDb(retries = 20, delayMs = 1000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      console.log(`[db] waiting for database... (${attempt}/${retries})`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('Could not connect to the database');
}

/** Apply the SQL schema (idempotent). */
export async function migrate() {
  const sql = fs.readFileSync(
    path.join(__dirname, '..', 'db', 'schema.sql'),
    'utf8'
  );
  await pool.query(sql);
}

/** Map a `goals` row + its history rows to the shape the frontend expects. */
export function rowToGoal(row, historyRows) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    muscleGroup: row.muscle_group,
    isBodyweight: row.is_bodyweight,
    baselineWeight: Number(row.baseline_weight),
    baselineReps: row.baseline_reps,
    currentWeight: Number(row.current_weight),
    currentReps: row.current_reps,
    targetWeight: Number(row.target_weight),
    targetReps: row.target_reps,
    history: historyRows.map((h) => ({
      date: h.date_label,
      weight: Number(h.weight),
      reps: h.reps,
    })),
  };
}

export async function fetchGoals(userId, client = pool) {
  const goalsRes = await client.query(
    `SELECT * FROM goals WHERE user_id = $1
      ORDER BY sort_order ASC, created_at ASC, id ASC`,
    [userId]
  );
  const histRes = await client.query(
    `SELECT h.* FROM goal_history h
       JOIN goals g ON g.id = h.goal_id
      WHERE g.user_id = $1
      ORDER BY h.goal_id ASC, h.position ASC, h.id ASC`,
    [userId]
  );

  const byGoal = new Map();
  for (const h of histRes.rows) {
    if (!byGoal.has(h.goal_id)) byGoal.set(h.goal_id, []);
    byGoal.get(h.goal_id).push(h);
  }

  return goalsRes.rows.map((row) => rowToGoal(row, byGoal.get(row.id) || []));
}

export async function fetchGoal(id, userId, client = pool) {
  const goalRes = await client.query(
    'SELECT * FROM goals WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  if (goalRes.rows.length === 0) return null;

  const histRes = await client.query(
    'SELECT * FROM goal_history WHERE goal_id = $1 ORDER BY position ASC, id ASC',
    [id]
  );
  return rowToGoal(goalRes.rows[0], histRes.rows);
}

/** Coerce untrusted request input into a clean, validated goal object. */
export function normalizeGoal(input = {}, fallbackId) {
  const num = (v, d = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  };
  const int = (v, d = 1, min = 1) =>
    Math.max(min, Math.round(num(v, d)));

  const id = String(input.id || fallbackId || '').trim();
  const category = ['Push', 'Pull', 'Legs'].includes(input.category)
    ? input.category
    : 'Push';

  return {
    id,
    name: String(input.name ?? '').trim(),
    category,
    muscleGroup:
      String(input.muscleGroup ?? '').trim() || category,
    isBodyweight: Boolean(input.isBodyweight),
    baselineWeight: num(input.baselineWeight),
    baselineReps: int(input.baselineReps),
    currentWeight: num(input.currentWeight),
    currentReps: int(input.currentReps),
    targetWeight: num(input.targetWeight),
    targetReps: int(input.targetReps),
    history: Array.isArray(input.history)
      ? input.history.slice(-10).map((h) => ({
          date: String(h?.date ?? ''),
          weight: num(h?.weight),
          reps: int(h?.reps),
        }))
      : [],
  };
}

async function writeHistory(client, goalId, history) {
  await client.query('DELETE FROM goal_history WHERE goal_id = $1', [goalId]);
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    await client.query(
      `INSERT INTO goal_history (goal_id, position, date_label, weight, reps)
       VALUES ($1, $2, $3, $4, $5)`,
      [goalId, i, h.date, h.weight, h.reps]
    );
  }
}

/** Insert a goal (and its history) or update it if the id already exists for this user. */
export async function upsertGoal(goal, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT user_id, sort_order FROM goals WHERE id = $1',
      [goal.id]
    );
    if (existing.rows.length > 0 && existing.rows[0].user_id !== userId) {
      const err = new Error('You cannot modify another user\'s goal');
      err.statusCode = 403;
      throw err;
    }
    let sortOrder;
    if (existing.rows.length > 0) {
      sortOrder = existing.rows[0].sort_order;
    } else {
      // New goals float to the top of the list, matching the UI's behavior.
      const minRes = await client.query(
        'SELECT COALESCE(MIN(sort_order), 1) - 1 AS next_order FROM goals WHERE user_id = $1',
        [userId]
      );
      sortOrder = minRes.rows[0].next_order;
    }

    await client.query(
      `INSERT INTO goals (
         id, user_id, name, category, muscle_group, is_bodyweight,
         baseline_weight, baseline_reps, current_weight, current_reps,
         target_weight, target_reps, sort_order
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         category = EXCLUDED.category,
         muscle_group = EXCLUDED.muscle_group,
         is_bodyweight = EXCLUDED.is_bodyweight,
         baseline_weight = EXCLUDED.baseline_weight,
         baseline_reps = EXCLUDED.baseline_reps,
         current_weight = EXCLUDED.current_weight,
         current_reps = EXCLUDED.current_reps,
         target_weight = EXCLUDED.target_weight,
         target_reps = EXCLUDED.target_reps,
         updated_at = now()
       WHERE goals.user_id = EXCLUDED.user_id`,
      [
        goal.id,
        userId,
        goal.name,
        goal.category,
        goal.muscleGroup,
        goal.isBodyweight,
        goal.baselineWeight,
        goal.baselineReps,
        goal.currentWeight,
        goal.currentReps,
        goal.targetWeight,
        goal.targetReps,
        sortOrder,
      ]
    );

    await writeHistory(client, goal.id, goal.history);

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const saved = await fetchGoal(goal.id, userId);
  if (!saved) {
    const err = new Error('Goal not found for this user');
    err.statusCode = 404;
    throw err;
  }
  return saved;
}

/** Insert the 12 baseline lifts with their starting history. */
export async function seedGoals(userId, idPrefix = '') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < INITIAL_GOALS.length; i++) {
      const g = INITIAL_GOALS[i];
      const id = `${idPrefix}${g.id}`;
      await client.query(
        `INSERT INTO goals (
           id, user_id, name, category, muscle_group, is_bodyweight,
           baseline_weight, baseline_reps, current_weight, current_reps,
           target_weight, target_reps, sort_order
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           category = EXCLUDED.category,
           muscle_group = EXCLUDED.muscle_group,
           is_bodyweight = EXCLUDED.is_bodyweight,
           baseline_weight = EXCLUDED.baseline_weight,
           baseline_reps = EXCLUDED.baseline_reps,
           current_weight = EXCLUDED.current_weight,
           current_reps = EXCLUDED.current_reps,
           target_weight = EXCLUDED.target_weight,
           target_reps = EXCLUDED.target_reps,
           sort_order = EXCLUDED.sort_order,
           updated_at = now()
         WHERE goals.user_id = EXCLUDED.user_id`,
        [
          id,
          userId,
          g.name,
          g.category,
          g.muscleGroup,
          g.isBodyweight,
          g.baselineWeight,
          g.baselineReps,
          g.currentWeight,
          g.currentReps,
          g.targetWeight,
          g.targetReps,
          i,
        ]
      );
      await writeHistory(client, id, g.history);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Wipe every goal for a user and restore the original baseline data. */
export async function resetGoals(userId) {
  const sample = await pool.query('SELECT id FROM goals WHERE user_id = $1 LIMIT 1', [userId]);
  const prefix = sample.rows[0]?.id.startsWith(`u${userId}-`) ? `u${userId}-` : '';
  await pool.query('DELETE FROM goals WHERE user_id = $1', [userId]);
  await seedGoals(userId, prefix);
  return fetchGoals(userId);
}
