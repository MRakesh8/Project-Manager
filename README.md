# DevVault

Multi-user Developer Project Management & GitHub Intelligence SaaS.

## Architecture

- `apps/web` — Next.js App Router frontend (Vercel)
- `apps/api` — Express REST API & OpenAPI service (Render Web Service)
- `apps/worker` — BullMQ background worker (Render Background Worker)
- `packages/database` — Drizzle ORM schema, migrations & PostgreSQL RLS helpers (Neon)
- `packages/shared` — Shared Zod schemas, TypeScript contracts, constants & SSRF validators
- `packages/github` — GitHub App client, safe manifest analyzer & webhook signature verifier
- `packages/portfolio-adapters` — Pluggable portfolio adapter system
- `packages/config` — Shared TypeScript & ESLint configs

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` and populate required variables.
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Run typecheck, lint, and tests:
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   ```
4. Start local services:
   ```bash
   pnpm dev
   ```

## Documentation

- [PRD](docs/PRD.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Database Design & ER Diagram](docs/DATABASE_DESIGN.md)
- [Threat Model](docs/THREAT_MODEL.md)
- [Roadmap](docs/ROADMAP.md)
- [Task Tracker](docs/TASKS.md)
