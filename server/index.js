import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { pool } from './db.js';
import {
  waitForDb,
  migrate,
  fetchGoals,
  fetchGoal,
  upsertGoal,
  normalizeGoal,
  resetGoals,
} from './init.js';
import {
  normalizeCaloriePlan,
  fetchCaloriePlan,
  upsertCaloriePlan,
  deleteCaloriePlan,
} from './calories.js';
import {
  createUser,
  authenticate,
  createSession,
  deleteSession,
  tokenFromRequest,
  requireAuth,
  ensureDefaultUser,
} from './auth.js';

const PORT = Number(process.env.PORT) || 4000;

const app = express();
app.use(cors());
app.use(express.json({ limit: '256kb' }));

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function effectiveScore(weight, reps, isBodyweight) {
  const effectiveLoad = isBodyweight ? 75 + weight : weight;
  return effectiveLoad * (1 + reps / 30);
}

function goalProgressPct(g) {
  if (
    Number(g.current_weight) >= Number(g.target_weight) &&
    Number(g.current_reps) >= Number(g.target_reps)
  ) {
    return 100;
  }
  const base = effectiveScore(g.baseline_weight, g.baseline_reps, g.is_bodyweight);
  const current = effectiveScore(g.current_weight, g.current_reps, g.is_bodyweight);
  const target = effectiveScore(g.target_weight, g.target_reps, g.is_bodyweight);
  if (target <= base) return current >= target ? 100 : 0;
  return Math.max(0, Math.min(99, Math.round(((current - base) / (target - base)) * 100)));
}

app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  })
);

app.post(
  '/api/auth/signup',
  asyncHandler(async (req, res) => {
    const { username, password } = req.body || {};
    const user = await createUser(username, password);
    const token = await createSession(user.id);
    res.status(201).json({ token, user: { id: user.id, username: user.username } });
  })
);

app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const { username, password } = req.body || {};
    const user = await authenticate(username, password);
    if (!user) return res.status(401).json({ error: 'Invalid username or password' });
    const token = await createSession(user.id);
    res.json({ token, user });
  })
);

app.post(
  '/api/auth/logout',
  asyncHandler(async (req, res) => {
    await deleteSession(tokenFromRequest(req));
    res.status(204).end();
  })
);

app.get(
  '/api/auth/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user });
  })
);

app.get(
  '/api/users',
  asyncHandler(async (_req, res) => {
    const usersRes = await pool.query(
      'SELECT id, username, created_at FROM users ORDER BY created_at ASC, id ASC'
    );
    const goalsRes = await pool.query(
      `SELECT user_id, is_bodyweight, baseline_weight, baseline_reps,
              current_weight, current_reps, target_weight, target_reps
         FROM goals`
    );
    const plansRes = await pool.query(
      `SELECT p.user_id, p.daily_calorie_goal,
              to_char(p.start_date, 'YYYY-MM-DD') AS start_date,
              to_char(p.end_date, 'YYYY-MM-DD') AS end_date
         FROM calorie_plans p`
    );
    const daysRes = await pool.query(
      `SELECT d.user_id, to_char(d.day_date, 'YYYY-MM-DD') AS day_date, d.status
         FROM calorie_days d`
    );

    const goalsByUser = new Map();
    for (const g of goalsRes.rows) {
      if (!goalsByUser.has(g.user_id)) goalsByUser.set(g.user_id, []);
      goalsByUser.get(g.user_id).push(g);
    }
    const plansByUser = new Map();
    for (const p of plansRes.rows) plansByUser.set(p.user_id, p);
    const daysByUser = new Map();
    for (const d of daysRes.rows) {
      if (!daysByUser.has(d.user_id)) daysByUser.set(d.user_id, []);
      daysByUser.get(d.user_id).push(d);
    }

    const users = usersRes.rows.map((u) => {
      const goals = goalsByUser.get(u.id) || [];
      const pcts = goals.map(goalProgressPct);
      const overallPct =
        pcts.length > 0
          ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length)
          : 0;
      const plan = plansByUser.get(u.id);
      const planDays = plan ? daysByUser.get(u.id) || [] : [];
      const startMs = plan ? Date.parse(`${plan.start_date}T00:00:00Z`) : 0;
      const endMs = plan ? Date.parse(`${plan.end_date}T00:00:00Z`) : 0;
      const totalDays =
        plan && endMs >= startMs
          ? Math.round((endMs - startMs) / 86400000) + 1
          : 0;
      const hitDays = planDays.filter(
        (d) => d.status === 'hit' && d.day_date >= plan.start_date && d.day_date <= plan.end_date
      ).length;
      return {
        id: u.id,
        username: u.username,
        createdAt: u.created_at,
        goalCount: goals.length,
        overallPct,
        completedCount: pcts.filter((p) => p === 100).length,
        caloriePlan: plan
          ? {
              dailyCalorieGoal: plan.daily_calorie_goal,
              totalDays,
              hitDays,
              progressPct: totalDays > 0 ? Math.round((hitDays / totalDays) * 100) : 0,
            }
          : null,
      };
    });
    res.json(users);
  })
);

app.get(
  '/api/users/:username/stats',
  asyncHandler(async (req, res) => {
    const userRes = await pool.query(
      'SELECT id, username FROM users WHERE lower(username) = lower($1)',
      [req.params.username]
    );
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = userRes.rows[0];
    const [goals, caloriePlan] = await Promise.all([
      fetchGoals(user.id),
      fetchCaloriePlan(user.id),
    ]);
    res.json({ user: { id: user.id, username: user.username }, goals, caloriePlan });
  })
);

// All stats read/write routes below require authentication and are scoped to req.user.id.
app.get(
  '/api/goals',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await fetchGoals(req.user.id));
  })
);

app.post(
  '/api/goals',
  requireAuth,
  asyncHandler(async (req, res) => {
    const goal = normalizeGoal(req.body || {});
    if (!goal.id) goal.id = `custom-${Date.now()}`;
    if (goal.id.startsWith('custom-')) goal.id = `u${req.user.id}-${goal.id}`;
    if (!goal.name) {
      return res.status(400).json({ error: 'name is required' });
    }
    const saved = await upsertGoal(goal, req.user.id);
    res.status(201).json(saved);
  })
);

app.put(
  '/api/goals/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const goal = normalizeGoal(req.body || {}, req.params.id);
    goal.id = req.params.id;
    if (!goal.name) {
      return res.status(400).json({ error: 'name is required' });
    }
    const saved = await upsertGoal(goal, req.user.id);
    res.json(saved);
  })
);

app.delete(
  '/api/goals/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await pool.query(
      'DELETE FROM goals WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'not found' });
    }
    res.status(204).end();
  })
);

app.post(
  '/api/reset',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await resetGoals(req.user.id));
  })
);

app.get(
  '/api/goals/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const goal = await fetchGoal(req.params.id, req.user.id);
    if (!goal) return res.status(404).json({ error: 'not found' });
    res.json(goal);
  })
);

app.get(
  '/api/calorie-plan',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await fetchCaloriePlan(req.user.id));
  })
);

app.put(
  '/api/calorie-plan',
  requireAuth,
  asyncHandler(async (req, res) => {
    const plan = normalizeCaloriePlan(req.body || {});
    res.json(await upsertCaloriePlan(plan, req.user.id));
  })
);

app.delete(
  '/api/calorie-plan',
  requireAuth,
  asyncHandler(async (req, res) => {
    await deleteCaloriePlan(req.user.id);
    res.status(204).end();
  })
);

// In production (`npm run build` then `npm start`), serve the built SPA too.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  if (err.statusCode) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  console.error('[api] error:', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

async function start() {
  await waitForDb();
  await migrate();
  await ensureDefaultUser();

  app.listen(PORT, () => {
    console.log(`[api] listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[api] failed to start:', err);
  process.exit(1);
});
