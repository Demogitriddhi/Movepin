import fs from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { BACKEND_ROOT, env } from '../src/config/env.js';
import { connectionOptions, SESSION_SQL } from '../src/config/db.js';

/** Applies migrations/*.sql in order, once each. Creates the database if it is missing. */
export async function migrate({ log = console.log } = {}) {
  const conn = await mysql.createConnection({ ...connectionOptions, multipleStatements: true });
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${env.DB_NAME}\``);
    await conn.query(SESSION_SQL);
    const [[{ locked }]] = await conn.query("SELECT GET_LOCK('parknudge_migrate', 30) AS locked");
    if (!locked) throw new Error('Another migration is running.');
    await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(120) PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    const [done] = await conn.query('SELECT name FROM schema_migrations');
    const applied = new Set(done.map((r) => r.name));
    const dir = path.join(BACKEND_ROOT, 'migrations');
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      await conn.query(await fs.readFile(path.join(dir, file), 'utf8'));
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      log(`applied ${file}`);
    }
    log('Database is up to date.');
  } finally {
    await conn.end();
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('migrate.js')) {
  try {
    await migrate();
    process.exit(0);
  } catch (error) {
    console.error(`Migration failed: ${error.message}`);
    process.exit(1);
  }
}
