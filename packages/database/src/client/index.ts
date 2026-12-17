import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from '../schema/index.js';

const { Pool } = pg;

export type DatabaseClient = ReturnType<typeof drizzle<typeof schema>>;

export function createDatabasePool(connectionString: string): pg.Pool {
  return new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
}

export function createDatabaseClient(pool: pg.Pool): DatabaseClient {
  return drizzle(pool, { schema });
}
