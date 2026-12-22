import { createDatabaseClient, createDatabasePool } from '@devvault/database';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './utils/logger.js';

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);

const pool = env.DATABASE_URL ? createDatabasePool(env.DATABASE_URL) : null;
const db = pool ? createDatabaseClient(pool) : undefined;

if (!db) {
  logger.warn('DATABASE_URL is not configured; database-backed API routes are disabled.');
}

const app = createApp(env, { db });

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'DevVault API server listening');
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down DevVault API server');
  server.close(async () => {
    if (pool) {
      await pool.end();
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
