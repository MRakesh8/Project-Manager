import fs from 'node:fs';
import path from 'node:path';
import type pg from 'pg';
import { buildAppRoleSetupSql, buildRlsPoliciesSql } from './rls/policies.js';

export function getMigrationFiles(migrationsDir: string): string[] {
  if (!fs.existsSync(migrationsDir)) return [];
  return fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => path.join(migrationsDir, file));
}

export async function runSqlMigrationsAndRls(
  pool: pg.Pool,
  migrationsDir = path.resolve(import.meta.dirname, 'migrations'),
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const filePath of getMigrationFiles(migrationsDir)) {
      const content = fs.readFileSync(filePath, 'utf8');
      const statements = content
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const stmt of statements) {
        await client.query(stmt);
      }
    }
    await client.query(buildAppRoleSetupSql());
    await client.query(buildRlsPoliciesSql());
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
