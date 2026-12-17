# DevVault — Implementation Roadmap

| Phase | Name | Primary Deliverables | Exit Criteria |
| --- | --- | --- | --- |
| **Phase 0** | Discovery & Planning | PRD, Architecture, ER Diagram, Threat Model, Roadmap, Trackers | Planning suite complete; protected projects untouched |
| **Phase 1** | Monorepo Foundation | pnpm workspace, `apps/web`, `apps/api`, `apps/worker`, shared packages, healthcheck | All apps start; lint, typecheck, build pass |
| **Phase 2** | Database & Auth | Drizzle schema (25 tables), migrations, RLS, Google OIDC, sessions, workspace isolation | Sign-in & cross-tenant isolation verified |
| **Phase 3** | Core Project Management | Project CRUD API/UI, archive/restore, duplicate, search, filter, sort, pagination, activity logs | Full project lifecycle tests pass |
| **Phase 4** | Tech & Integration Registry | Unlimited tech & integration CRUD, 20 standard + custom categories, URLs, secret separation | Arbitrary entries work; secrets never leak |
| **Phase 5** | Infrastructure Management | Multi-record infra per project (FE/BE/DB/other), environments, safe refs | Multi-environment infra UI & API pass |
| **Phase 6** | GitHub App Integration | App install, repo discovery, safe manifest/README analysis, draft import, webhooks, BullMQ sync | Import draft, manual override lock & webhook tests pass |
| **Phase 7** | Portfolio Adapter System | Adapter contract, `rakesh-static-portfolio` adapter, domain verification, publish/hide, public API | Public API returns only published fields; existing repo untouched |
| **Phase 8** | Frontend Completion | Complete responsive dashboard, tabs, settings, skeletons, empty/error states, accessibility | Desktop & mobile workflow verified |
| **Phase 9** | Security Hardening | Security audit, SSRF/CSRF/XSS/RLS checks, dependency audit, `SECURITY.md` | Zero unresolved critical/high issues |
| **Phase 10** | Complete QA & E2E | Unit, integration, Playwright E2E, QA report | All test suites executed & verified |
| **Phase 11** | Deployment Prep | Vercel, Render API/Worker, Neon, Redis configs, `.env.example`, rollback & checklists | Deployment manifests & docs ready |
| **Phase 12** | Production Deployment | Live deployment & verification (requires explicit user approval & credentials) | Blocked pending user credentials & go-live authorization |
