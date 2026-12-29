import { createApp } from './app.js';
import { pool } from './config/db.js';
import { env } from './config/env.js';
import { startJobs } from './jobs/index.js';
import { log } from './utils/logger.js';

const server = createApp().listen(env.PORT, (error) => {
  if (error) {
    log.error('server could not start', { error });
    process.exit(1);
  }
  log.info('API listening', { port: env.PORT, mode: env.NODE_ENV });
});
const stopJobs = startJobs();

function shutdown() {
  stopJobs();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
