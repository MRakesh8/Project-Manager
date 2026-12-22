# DevVault Incident Response Runbook

## 1. Suspected Session / OAuth Compromise
1. Revoke affected user sessions in `sessions` (`UPDATE sessions SET revoked_at = NOW() WHERE user_id = ...`).
2. Rotate `SESSION_SECRET` in Render environment variables and restart API instances.
3. Review `audit_logs` for suspicious mutations within the incident window.

## 2. Suspected Encryption Key (`ENCRYPTION_KEY`) Exposure
1. Provision a new 64-char hex `ENCRYPTION_KEY`.
2. Notify affected workspace owners to rotate stored third-party integration keys.
3. Re-encrypt or clear affected `encrypted_secret_payload` entries.

## 3. Suspected GitHub App Key or Webhook Secret Exposure
1. Revoke and regenerate the GitHub App private key and webhook secret in GitHub Developer Settings.
2. Update `GITHUB_PRIVATE_KEY` and `GITHUB_WEBHOOK_SECRET` on Render API & Worker services immediately.
3. Inspect `github_webhook_events` and `github_sync_jobs` for unauthorized deliveries.

## 4. Database Rollback
1. Neon branches/Point-in-Time Restore (PITR) allow restoring to a timestamp prior to any faulty migration or incident.
2. Never run destructive migrations against production without taking a Neon branch snapshot first.
