import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import pino from 'pino';
import { loadWorkerEnv } from './config/env.js';

export const GITHUB_SYNC_QUEUE = 'devvault-github-sync';

export async function startWorker() {
  const env = loadWorkerEnv();
  const logger = pino({ level: env.LOG_LEVEL });

  if (!env.REDIS_URL) {
    if (!env.DEV_INLINE_QUEUE) {
      throw new Error('REDIS_URL is unset and DEV_INLINE_QUEUE is disabled.');
    }
    logger.warn(
      'REDIS_URL is not configured. Running in documented local development mode (BullMQ standby).',
    );
    return null;
  }

  const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  const worker = new Worker(
    GITHUB_SYNC_QUEUE,
    async (job) => {
      logger.info({ jobId: job.id, jobName: job.name }, 'Processing background job');
      return { processed: true };
    },
    { connection },
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Worker job failed');
  });

  const shutdown = async () => {
    logger.info('Shutting down DevVault worker');
    await worker.close();
    await connection.quit();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  logger.info('DevVault BullMQ worker connected and listening');
  return worker;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) {
  void startWorker();
}
