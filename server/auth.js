import crypto from 'node:crypto';
import { pool } from './db.js';
import { seedGoals } from './init.js';

const SESSION_DAYS = 30;
const USERNAME_RE = /^[A-Za-z0-9_-]{3,30}$/;
export const DEFAULT_USERNAME = 'Kithupa';
export const DEFAULT_PASSWORD = 'Kithupa';

function badRequest(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function normalizeUsername(raw) {
  return String(raw ?? '').trim();
}

export function validateCredentials(rawUsername, rawPassword) {
  const username = normalizeUsername(rawUsername);
  const password = String(rawPassword ?? '');
  if (!USERNAME_RE.test(username)) {
    throw badRequest('Username must be 3-30 characters (letters, numbers, _ or -)');
  }
  if (password.length < 4 || password.length > 128) {
    throw badRequest('Password must be between 4 and 128 characters');
  }
  return { username, password };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored ?? '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export async function createUser(rawUsername, rawPassword) {
  const { username, password } = validateCredentials(rawUsername, rawPassword);
  const passwordHash = hashPassword(password);
  let result;
  try {
    result = await pool.query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       RETURNING id, username, created_at`,
      [username, passwordHash]
    );
  } catch (err) {
    if (err.code === '23505') throw badRequest('Username is already taken', 409);
    throw err;
  }
  await seedGoals(result.rows[0].id, `u${result.rows[0].id}-`);
  return result.rows[0];
}

export async function authenticate(rawUsername, rawPassword) {
  const username = normalizeUsername(rawUsername);
  const password = String(rawPassword ?? '');
  const res = await pool.query(
    'SELECT id, username, password_hash FROM users WHERE lower(username) = lower($1)',
    [username]
  );
  const row = res.rows[0];
  if (!row || !verifyPassword(password, row.password_hash)) return null;
  return { id: row.id, username: row.username };
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  await pool.query(
    'INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)',
    [token, userId, expiresAt]
  );
  return token;
}

export async function getSessionUser(token) {
  if (!token) return null;
  const res = await pool.query(
    `SELECT u.id, u.username
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token = $1 AND s.expires_at > now()`,
    [token]
  );
  return res.rows[0] || null;
}

export async function deleteSession(token) {
  if (!token) return;
  await pool.query('DELETE FROM sessions WHERE token = $1', [token]);
}

export function tokenFromRequest(req) {
  const header = String(req.headers.authorization || '');
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : '';
}

export async function requireAuth(req, res, next) {
  try {
    const user = await getSessionUser(tokenFromRequest(req));
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function ensureDefaultUser() {
  const existing = await pool.query(
    'SELECT id FROM users WHERE lower(username) = lower($1)',
    [DEFAULT_USERNAME]
  );
  let userId = existing.rows[0]?.id;
  if (!userId) {
    const inserted = await pool.query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       ON CONFLICT (lower(username)) DO UPDATE SET username = EXCLUDED.username
       RETURNING id`,
      [DEFAULT_USERNAME, hashPassword(DEFAULT_PASSWORD)]
    );
    userId = inserted.rows[0].id;
  }

  await pool.query('UPDATE goals SET user_id = $1 WHERE user_id IS NULL', [userId]);
  await pool.query('UPDATE calorie_plans SET user_id = $1 WHERE user_id IS NULL', [userId]);
  await pool.query('UPDATE calorie_days SET user_id = $1 WHERE user_id IS NULL', [userId]);

  const countRes = await pool.query(
    'SELECT COUNT(*)::int AS count FROM goals WHERE user_id = $1',
    [userId]
  );
  if (countRes.rows[0].count === 0) {
    await seedGoals(userId);
  }
  return userId;
}
