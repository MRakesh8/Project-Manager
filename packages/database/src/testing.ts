import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { fullSchema, type DatabaseClient } from './client/index.js';
import { getMigrationFiles } from './migrate.js';
import { buildAppRoleSetupSql, buildRlsPoliciesSql } from './rls/policies.js';

export interface TestDatabaseHandle {
  db: DatabaseClient;
  pglite: PGlite;
  close: () => Promise<void>;
}

/**
 * Creates an isolated in-memory PostgreSQL (PGlite) database with all Drizzle
 * migrations and PostgreSQL Row-Level Security (RLS) policies applied.
 */
export async function createTestDatabase(): Promise<TestDatabaseHandle> {
  const pglite = new PGlite();
  const migrationsDir = path.resolve(import.meta.dirname, 'migrations');

  for (const filePath of getMigrationFiles(migrationsDir)) {
    const content = fs.readFileSync(filePath, 'utf8');
    const statements = content
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await pglite.exec(stmt);
    }
  }

  await pglite.exec(buildAppRoleSetupSql());
  await pglite.exec(buildRlsPoliciesSql());

  const db = drizzlePglite(pglite, { schema: fullSchema }) as unknown as DatabaseClient;

  return {
    db,
    pglite,
    close: async () => {
      await pglite.close();
    },
  };
}
