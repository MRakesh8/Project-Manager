# DevVault — Known Issues & Environment Notes

| ID | Severity | Status | Description | Mitigation / Action |
| --- | --- | --- | --- | --- |
| **KI-001** | Info | Open | Local workstation does not have Docker, local `psql`, `redis-server`, or `gh` CLI installed. | Use real PostgreSQL-compatible test runner (`@electric-sql/pglite` for local integration tests + Neon dev URL when supplied by user) and explicit `DEV_INLINE_QUEUE` fallback locally while keeping BullMQ/Redis strict in production. |
| **KI-002** | Info | Blocked (External) | Real Google OAuth, Neon DB, Redis, and GitHub App credentials are not yet configured. | Phase 1–11 execute with `.env.example`, safe local dev/test configs, and mocks; Phase 12 awaits user credentials and approval. |
| **KI-003** | Low (Mitigated) | Mitigated | `pnpm audit --prod` reports `next > postcss <=8.5.17` (build-time CSS source-map comment check, never exposed to untrusted CSS at runtime) and `zod <4.6.6` (major-version v4 upgrade gated by `@hookform/resolvers`; mitigated at runtime via `express.json({ limit: '1mb' })` and explicit `.max()` array bounds on all schemas). `drizzle-orm` was upgraded to `^0.45.2` directly. | Track Next.js / Zod v4 ecosystem compatibility in post-MVP maintenance. |
