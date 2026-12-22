import { sql } from 'drizzle-orm';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as relations from '../relations/index.js';
import * as schema from '../schema/index.js';

const { Pool } = pg;

export const fullSchema = { ...schema, ...relations };
export type FullSchema = typeof fullSchema;
export type DatabaseClient = NodePgDatabase<FullSchema>;
export type TransactionClient = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];

export function createDatabasePool(connectionString: string): pg.Pool {
  return new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
}

export function createDatabaseClient(pool: pg.Pool): DatabaseClient {
  return drizzlePg(pool, { schema: fullSchema });
}

export interface WorkspaceContextOptions {
  enforceAppRole?: boolean;
}

/**
 * Executes a database unit of work inside a transaction bound to `workspaceId`
 * via PostgreSQL's transaction-local `app.current_workspace_id` GUC and optional
 * non-superuser `devvault_app` role for strict RLS enforcement.
 */
export async function withWorkspaceContext<T>(
  db: DatabaseClient,
  workspaceId: string,
  fn: (tx: TransactionClient) => Promise<T>,
  options: WorkspaceContextOptions = { enforceAppRole: true },
): Promise<T> {
  return db.transaction(async (tx) => {
    if (options.enforceAppRole !== false) {
      await tx.execute(sql`SET LOCAL ROLE devvault_app`);
    }
    await tx.execute(sql`SELECT set_config('app.current_workspace_id', ${workspaceId}, true)`);
    return fn(tx);
  });
}
