# DevVault — Known Issues & Environment Notes

| ID | Severity | Status | Description | Mitigation / Action |
| --- | --- | --- | --- | --- |
| **KI-001** | Info | Open | Local workstation does not have Docker, local `psql`, `redis-server`, or `gh` CLI installed. | Use real PostgreSQL-compatible test runner (`@electric-sql/pglite` for local integration tests + Neon dev URL when supplied by user) and explicit `DEV_INLINE_QUEUE` fallback locally while keeping BullMQ/Redis strict in production. |
| **KI-002** | Info | Blocked (External) | Real Google OAuth, Neon DB, Redis, and GitHub App credentials are not yet configured. | Phase 1–11 execute with `.env.example`, safe local dev/test configs, and mocks; Phase 12 awaits user credentials and approval. |
