# DevVault Data Protection & Encryption Standard

## 1. Classification of Data

| Tier | Examples | Storage & Projection Rules |
| --- | --- | --- |
| **Public Portfolio Data** | Published project title, summary, public URLs, tech stack names | Exposed only via `/public/v1/portfolio/:publicId/projects` when `isPublished = true` AND `pubStatus = 'published'`. |
| **Tenant Private Data** | Draft/hidden projects, private notes, private links, audit logs, infra references | Protected by service auth + PostgreSQL RLS (`workspace_id`). Never exposed publicly. |
| **Sensitive Credentials** | Integration API keys (`secretValue`) | Encrypted with AES-256-GCM (`v1:<iv>:<authTag>:<ciphertext>`) using `ENCRYPTION_KEY` stored outside the database. Never returned in API responses or logs. |

## 2. Key Management & Rotation

- `ENCRYPTION_KEY` must be a 32-byte (64 hex character) secret injected via environment variables on Render.
- `SESSION_SECRET` must be rotated independently from `ENCRYPTION_KEY`.
- Key rotation procedure: introduce `v2:` prefix support in `crypto.ts`, re-encrypt existing `v1:` rows via a maintenance script, then retire the old key.

## 3. Log Redaction

Pino logger (`apps/api/src/utils/logger.ts`) automatically redacts `authorization`, `cookie`, `set-cookie`, `password`, `secret`, `secretValue`, `token`, `encryptedSecretPayload`, and `privateKey`.
