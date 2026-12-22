# DevVault — Architecture & Engineering Decisions (ADR)

| ID | Date | Decision | Rationale |
| --- | --- | --- | --- |
| **ADR-001** | 2026-12-17 | Build DevVault from scratch instead of forking `varunyn/Project-Hub` | `Project-Hub` is a local-first single-user tool without multi-tenant RLS, OIDC, GitHub App webhook orchestration, or portfolio adapter boundaries. |
| **ADR-002** | 2026-12-17 | Use pnpm workspaces without Turborepo overhead initially | Keeps workspace fast, explicit, and easy to run on Node 24 + pnpm 11 across Vercel and Render. |
| **ADR-003** | 2026-12-17 | Dual-layer tenant isolation (Service-layer + PostgreSQL RLS) | Ensures defense-in-depth so a missed `WHERE workspace_id = ...` clause cannot leak tenant data. |
| **ADR-004** | 2026-12-17 | Express + Zod + Drizzle in `apps/api` separate from `apps/web` | Matches Render + Vercel deployment topology and keeps database/GitHub credentials completely out of Next.js frontend bundles. |
| **ADR-005** | 2026-12-17 | Explicit local dev queue fallback when Redis is absent locally | Local Windows environment lacks Docker/Redis; dev mode logs an explicit notice and executes via local job dispatcher while still persisting `background_job_records`, while production strictly enforces `REDIS_URL` + BullMQ. |
| **ADR-006** | 2026-12-17 | Dual-mode DB test strategy (in-memory PGlite/Postgres + Neon verification) | Local Windows environment lacks `psql`/Docker; `@electric-sql/pglite` or Neon dev connection allows running real PostgreSQL SQL migrations & RLS integration tests locally without mocking away SQL behavior. |
| **ADR-007** | 2026-12-22 | Adopt Google Material 3 / Cloud Console inspired UI/UX design | User requested Google-style UI/UX: crisp light-first surfaces (`#FFFFFF`, `#F8F9FA`) with optional dark mode, Google Blue (`#1A73E8`) accents, `#E8F0FE` active pill navigation, hairline `#DADCE0` borders, omnibox search, and responsive workspace shell. |
