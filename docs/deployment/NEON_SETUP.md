# Neon PostgreSQL Setup & Migration Guide

## 1. Separate Environments
Create two isolated Neon databases/branches:
- **Development**: `devvault_dev`
- **Production**: `devvault_prod`

Use Neon's pooled connection string for `DATABASE_URL` (runtime API/Worker) and Neon's direct (non-pooled) connection string for `DIRECT_DATABASE_URL` (migrations).

## 2. Running Migrations & RLS Setup (Controlled Process)
Before running against production:
1. Create a Neon snapshot/branch backup.
2. Build `@devvault/database` (`pnpm --filter @devvault/database build`).
3. Run migrations + `devvault_app` RLS policy enforcement:
   ```bash
   DIRECT_DATABASE_URL="postgresql://..." pnpm --filter @devvault/database db:migrate:rls
   ```

## 3. Backup & Rollback
- Rely on Neon Point-in-Time Restore (PITR) and branch snapshots prior to every production migration.
- Never run destructive `DROP` migrations automatically during application startup.
