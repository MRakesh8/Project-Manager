import { backgroundJobRecords, eq, type DatabaseClient } from '@devvault/database';

export interface DispatchedJobPayload {
  workspaceId: string | null;
  jobName: 'github.sync.repository' | 'github.webhook.process' | 'github.reconcile';
  payload: Record<string, unknown>;
}

export interface JobDispatcher {
  enqueue(job: DispatchedJobPayload): Promise<{ jobId: string }>;
}

export function createInlineDevJobDispatcher(
  db: DatabaseClient,
  handlers: {
    onSyncRepository: (payload: { workspaceId: string; repositoryRecordId: string }) => Promise<void>;
  },
): JobDispatcher {
  return {
    async enqueue(job) {
      const jobId = `inline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const [record] = await db
        .insert(backgroundJobRecords)
        .values({
          workspaceId: job.workspaceId,
          queueName: 'devvault-github-sync',
          jobId,
          jobName: job.jobName,
          status: 'running',
          attempts: 1,
          payloadSummary: job.payload,
        })
        .returning({ id: backgroundJobRecords.id });

      try {
        if (
          job.jobName === 'github.sync.repository' &&
          typeof job.payload.workspaceId === 'string' &&
          typeof job.payload.repositoryRecordId === 'string'
        ) {
          await handlers.onSyncRepository({
            workspaceId: job.payload.workspaceId,
            repositoryRecordId: job.payload.repositoryRecordId,
          });
        }

        await db
          .update(backgroundJobRecords)
          .set({ status: 'succeeded', updatedAt: new Date() })
          .where(eq(backgroundJobRecords.id, record!.id));
      } catch (err) {
        await db
          .update(backgroundJobRecords)
          .set({
            status: 'failed',
            lastError: err instanceof Error ? err.message : 'Unknown error',
            updatedAt: new Date(),
          })
          .where(eq(backgroundJobRecords.id, record!.id));
        throw err;
      }

      return { jobId };
    },
  };
}
