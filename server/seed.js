import { pool } from './db.js';
import { waitForDb, migrate, seedGoals } from './init.js';

try {
  await waitForDb();
  await migrate();

  const countRes = await pool.query('SELECT COUNT(*)::int AS count FROM goals');
  if (countRes.rows[0].count > 0) {
    console.log(
      `[db] ${countRes.rows[0].count} goal(s) already present — skipping seed.`
    );
  } else {
    await seedGoals();
    console.log('[db] seeded baseline goals.');
  }
} catch (err) {
  console.error('[db] seed failed:', err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
