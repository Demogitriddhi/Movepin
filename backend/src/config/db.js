import mysql from 'mysql2/promise';
import { env } from './env.js';

export const connectionOptions = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  charset: 'utf8mb4',
  timezone: 'Z',
  stringifyObjects: true,
};

// UTC everywhere, and strict mode even where the server default is lax (e.g. XAMPP).
export const SESSION_SQL =
  "SET time_zone = '+00:00', sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'";

export const pool = mysql.createPool({ ...connectionOptions, database: env.DB_NAME, connectionLimit: env.DB_POOL_SIZE });
pool.pool.on('connection', (conn) => {
  conn.query(SESSION_SQL);
  // No gap locks: under REPEATABLE READ, unrelated first-time purchases can deadlock each other.
  // Uniqueness is guaranteed by constraints and explicit row locks, not by gaps.
  conn.query('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
});

/** Rows from a parameterised query. Pass a transaction connection as `db` to join a transaction. */
export async function query(sql, params = [], db = pool) {
  const [rows] = await db.query(sql, params);
  return rows;
}

export async function one(sql, params = [], db = pool) {
  return (await query(sql, params, db))[0] ?? null;
}

const RETRYABLE = new Set(['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);

/** Runs `work` in a transaction, retrying when the database reports a deadlock. */
export async function transaction(work, attempts = 4) {
  for (let attempt = 1; ; attempt += 1) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await work(conn);
      await conn.commit();
      return result;
    } catch (error) {
      await conn.rollback().catch(() => {});
      if (!RETRYABLE.has(error.code) || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20 * attempt + Math.random() * 40));
    } finally {
      conn.release();
    }
  }
}
