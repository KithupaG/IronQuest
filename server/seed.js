import { pool } from './db.js';
import { waitForDb, migrate } from './init.js';
import { ensureDefaultUser } from './auth.js';

try {
  await waitForDb();
  await migrate();
  await ensureDefaultUser();
  console.log('[db] default user ready and existing data assigned.');
} catch (err) {
  console.error('[db] seed failed:', err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
