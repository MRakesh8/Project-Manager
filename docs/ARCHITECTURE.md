# DevVault — System Architecture

**Version:** 1.0.0  
**Last Updated:** 2026-12-17

---

## 1. High-Level Architecture

DevVault uses a clean, modular **pnpm monorepo** separating the presentation tier (Vercel), API tier (Render Web Service), asynchronous worker tier (Render Background Worker), relational database (Neon PostgreSQL), and job queue/cache (Managed Redis).

```mermaid
flowchart LR
    User["Developer Browser"] -->|HTTPS| Web["apps/web (Next.js on Vercel)"]
    Portfolio["External Portfolio (e.g. rakesh-portfolio08)"] -->|HTTPS Public Read| API["apps/api (Express on Render)"]
    Web -->|HTTPS + HTTP-only Cookie| API
    GitHub["GitHub App Webhooks & API"] -->|Signed Webhook POST| API
    API -->|Drizzle + RLS Context| Neon["Neon PostgreSQL"]
    API -->|Enqueue Jobs| Redis["Managed Redis"]
    Worker["apps/worker (BullMQ on Render)"] -->|Consume Jobs| Redis
    Worker -->|Drizzle + RLS Context| Neon
    Worker -->|Installation Token Read| GitHub
```

---

## 2. Monorepo Package Boundaries

| Path | Responsibility | Deployment Target |
| --- | --- | --- |
| `apps/web` | Next.js App Router UI, Tailwind CSS, shadcn-style primitives, TanStack Query, RHF + Zod | Vercel |
| `apps/api` | Express REST API (`/api/v1` & `/public/v1`), OIDC auth, CSRF, rate limiting, RBAC, Swagger/OpenAPI | Render Web Service |
| `apps/worker` | Standalone BullMQ processors (repo sync, webhook ingestion, reconciliation, notifications) | Render Background Worker |
| `packages/database` | Drizzle schema, SQL migrations, RLS SQL helpers, typed DB client | Shared (API & Worker only) |
| `packages/shared` | Shared TypeScript types, Zod validation schemas, constants, error codes, SSRF URL validator | Shared across all apps |
| `packages/github` | GitHub App JWT/installation token client, manifest parser, evidence-based tech detector, webhook verifier | API & Worker |
| `packages/portfolio-adapters` | Portfolio adapter interface, canonical public project mapper, `rakesh-static-portfolio` adapter | API |
| `packages/config` | Shared ESLint and TypeScript configurations | Dev tooling |

**Boundary Rules:**
1. `apps/web` NEVER imports `packages/database` or holds database/GitHub secrets.
2. `packages/shared` NEVER imports runtime server SDKs (`pg`, `ioredis`, `express`).
3. Circular dependencies across packages are prohibited.

---

## 3. Request & Tenant Isolation Flow

Every authenticated API request executes through the following pipeline:

1. **Ingress Security**: Helmet headers, strict CORS allowlist, request ID correlation, structured Pino logging (secret-redacted).
2. **Rate Limiting**: Tiered IP & user rate limits (`auth`, `api`, `public-portfolio`, `webhooks`).
3. **Session & CSRF Middleware**:
   - Validates signed/hashed HTTP-only session cookie against `sessions` table.
   - Verifies CSRF token (`X-CSRF-Token` double-submit or origin verification) on state-mutating requests.
4. **Workspace Context Resolution**:
   - Resolves active `workspaceId` (from route parameter or default user workspace) and verifies `workspace_members` record for `req.user.id`.
5. **Service & Repository Layer**:
   - Executes database operations inside `withWorkspaceTransaction(workspaceId, userId, fn)`, setting PostgreSQL transaction-local variables (`SET LOCAL app.current_workspace_id = ...`, `SET LOCAL app.current_user_id = ...`) so **PostgreSQL RLS** enforces tenant boundaries even if an application query omits a `WHERE` filter.

---

## 4. Background Processing & Local Dev Mode

- **Production**: `apps/api` enqueues jobs into BullMQ (`github-sync`, `github-webhook`, `reconciliation`). `apps/worker` processes jobs independently with exponential backoff and dead-letter persistence in `background_job_records`.
- **Local Development**: When `REDIS_URL` is unset and `NODE_ENV=development` (with explicit `DEV_INLINE_QUEUE=true`), jobs log a clear warning and run through an explicit local development dispatcher that still records `background_job_records`. In production (`NODE_ENV=production`), missing `REDIS_URL` fails startup validation fast.

---

## 5. External Integrations & Security Controls

- **Google OIDC**: Authorization code flow with PKCE/state cookie; backend exchanges code and verifies Google ID token signature, issuer, audience, and `sub` claim.
- **GitHub App**: Short-lived installation access tokens minted from App private key (stored encrypted/env-injected, never sent to client); webhook payloads verified via HMAC-SHA256 using `crypto.timingSafeEqual`.
- **Portfolio Adapters**: Adapters transform canonical `PublicProjectDTO` into target schema; public endpoints explicitly project only safe public fields and require verified domain ownership.
