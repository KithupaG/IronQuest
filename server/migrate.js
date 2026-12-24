import { pool } from './db.js';
import { waitForDb, migrate } from './init.js';

try {
  await waitForDb();
  await migrate();
  console.log('[db] schema applied successfully.');
} catch (err) {
  console.error('[db] migration failed:', err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
