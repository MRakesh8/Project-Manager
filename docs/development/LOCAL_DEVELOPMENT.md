# Local Development Guide

## Prerequisites
- Node.js `>=22`
- pnpm `>=10`

## Setup
1. Copy `.env.example` to `.env` and fill in your Neon dev `DATABASE_URL`, Google OAuth credentials, and 64-char hex keys.
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Build workspace packages and run migrations + RLS:
   ```bash
   pnpm build
   pnpm --filter @devvault/database db:migrate:rls
   ```
4. Start frontend, API, and worker in parallel:
   ```bash
   pnpm dev
   ```
5. Run automated tests (uses in-process PostgreSQL via `@electric-sql/pglite`, requiring zero external DB/Docker):
   ```bash
   pnpm test
   pnpm test:e2e
   ```
