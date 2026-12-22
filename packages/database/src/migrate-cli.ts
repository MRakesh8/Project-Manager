import { createDatabasePool } from './client/index.js';
import { runSqlMigrationsAndRls } from './migrate.js';

async function main() {
  const connectionString = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DIRECT_DATABASE_URL or DATABASE_URL must be set to run migrations');
  }

  const pool = createDatabasePool(connectionString);
  try {
    await runSqlMigrationsAndRls(pool);
    console.log('DevVault SQL migrations and PostgreSQL RLS policies applied successfully.');
  } finally {
    await pool.end();
  }
}

void main();
