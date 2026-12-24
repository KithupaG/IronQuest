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

const PORT = Number(process.env.PORT) || 4000;

const app = express();
app.use(cors());
app.use(express.json({ limit: '256kb' }));

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  })
);

// Read every goal (ordered) with its PR history.
app.get(
  '/api/goals',
  asyncHandler(async (_req, res) => {
    res.json(await fetchGoals());
  })
);

// Create (or upsert) a goal.
app.post(
  '/api/goals',
  asyncHandler(async (req, res) => {
    const goal = normalizeGoal(req.body || {});
    if (!goal.id) goal.id = `custom-${Date.now()}`;
    if (!goal.name) {
      return res.status(400).json({ error: 'name is required' });
    }
    const saved = await upsertGoal(goal);
    res.status(201).json(saved);
  })
);

// Update a single goal by id (used by steppers, edit modal, etc.).
app.put(
  '/api/goals/:id',
  asyncHandler(async (req, res) => {
    const goal = normalizeGoal(req.body || {}, req.params.id);
    goal.id = req.params.id;
    if (!goal.name) {
      return res.status(400).json({ error: 'name is required' });
    }
    const saved = await upsertGoal(goal);
    res.json(saved);
  })
);

// Delete a single goal (history cascades).
app.delete(
  '/api/goals/:id',
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM goals WHERE id = $1', [req.params.id]);
    res.status(204).end();
  })
);

// Reset every goal back to the seeded baseline.
app.post(
  '/api/reset',
  asyncHandler(async (_req, res) => {
    res.json(await resetGoals());
  })
);

// Surface a single goal (handy for debugging / future use).
app.get(
  '/api/goals/:id',
  asyncHandler(async (req, res) => {
    const goal = await fetchGoal(req.params.id);
    if (!goal) return res.status(404).json({ error: 'not found' });
    res.json(goal);
  })
);

// Caloric deficit plan (period, daily calorie cap, and per-day hit/miss statuses).
app.get(
  '/api/calorie-plan',
  asyncHandler(async (_req, res) => {
    res.json(await fetchCaloriePlan());
  })
);

app.put(
  '/api/calorie-plan',
  asyncHandler(async (req, res) => {
    const plan = normalizeCaloriePlan(req.body || {});
    res.json(await upsertCaloriePlan(plan));
  })
);

app.delete(
  '/api/calorie-plan',
  asyncHandler(async (_req, res) => {
    await deleteCaloriePlan();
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

  const countRes = await pool.query('SELECT COUNT(*)::int AS count FROM goals');
  if (countRes.rows[0].count === 0) {
    console.log('[api] empty database detected — seeding baseline goals...');
    const { seedGoals } = await import('./init.js');
    await seedGoals();
  }

  app.listen(PORT, () => {
    console.log(`[api] listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[api] failed to start:', err);
  process.exit(1);
});
