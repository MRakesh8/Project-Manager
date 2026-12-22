# Production Deployment Checklist & Rollback Procedures

## Pre-Deployment Checklist
- [ ] Neon production database provisioned and branch snapshot taken.
- [ ] `pnpm --filter @devvault/database db:migrate:rls` executed cleanly on `DIRECT_DATABASE_URL`.
- [ ] Managed Redis provisioned with TLS (`rediss://`).
- [ ] Fresh 64-char hex `SESSION_SECRET` and `ENCRYPTION_KEY` generated.
- [ ] Google OAuth 2.0 Authorized Redirect URI configured to `https://<api-domain>/api/v1/auth/google/callback`.
- [ ] Render `devvault-api` and `devvault-worker` environment variables configured.
- [ ] Vercel `apps/web` `NEXT_PUBLIC_API_URL` configured.
- [ ] Optional GitHub App webhook URL pointed to `https://<api-domain>/api/v1/github/webhooks`.

## Post-Deployment Verification
1. `GET https://<api-domain>/api/v1/health` returns `200 OK` with `databaseConfigured: true`.
2. Google sign-in succeeds and redirects to `/dashboard`.
3. Project CRUD, Tech/Integrations, Infrastructure, and Archive/Restore verified.
4. Cross-tenant isolation confirmed between two test accounts.
5. Public portfolio endpoint `/public/v1/portfolio/:publicId/projects` returns only published fields.

## Rollback Procedure
1. **Frontend / API / Worker**: Roll back to previous verified deployment in Vercel / Render dashboard.
2. **Database**: Restore Neon branch via Point-in-Time Restore (PITR) to pre-migration timestamp.
