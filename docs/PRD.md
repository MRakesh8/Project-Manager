# DevVault — Product Requirements Document (PRD)

**Version:** 1.0.0  
**Status:** Approved for Phase 1 Execution  
**Last Updated:** 2026-12-17

---

## 1. Executive Summary

**DevVault** is a multi-user Developer Project Management & GitHub Intelligence SaaS platform. It gives software developers and engineering teams a centralized, tenant-isolated workspace to organize every project—its architecture, technologies, external APIs, infrastructure endpoints, documentation, GitHub synchronization state, and optional public portfolio publishing.

DevVault delivers immediate standalone value without requiring GitHub or a portfolio connection, while seamlessly enriching project records when either optional integration is enabled.

---

## 2. Protected Project Boundaries

DevVault is developed strictly in its own separate repository and workspace (`d:\Project\Project Manager`). The following existing projects and repositories are **strictly protected** and must never be modified or pushed to:

- Existing Portfolio: `https://rakesh-portfolio08.vercel.app/` (`https://github.com/MRakesh8/portfolio`, local `d:\Project\MR portfolio`)
- `NOVA AI API HUB`
- `Jarvis AI`
- All other pre-existing repositories in `d:\Project`

Reference candidate evaluation:
- `varunyn/Project-Hub` was evaluated as a local-first single-user dashboard. It lacks multi-tenant PostgreSQL Row-Level Security, OIDC authentication, modular SaaS boundaries, GitHub App webhook orchestration, and portfolio adapter decoupling. **Decision:** Build DevVault from scratch using a clean pnpm monorepo architecture.

---

## 3. Target Users & Roles

### Primary Persona (MVP)
- **Workspace Owner**: Individual developer or technical founder managing 5–100+ active, archived, or planned software projects across multiple tech stacks, cloud providers, and APIs.

### Future Roles (Schema-Ready)
- `owner`, `admin`, `manager`, `developer`, `viewer` via `workspace_members` RBAC.

---

## 4. Core Functional Requirements

### FR-1: Multi-User Authentication & Workspace Isolation
- Public marketing landing page accessible without authentication.
- Google OAuth 2.0 / OpenID Connect login with backend ID token verification using Google's immutable `sub` claim.
- Secure HTTP-only session cookies (`SameSite=Lax`, `Secure` in production, CSRF protection).
- Automatic private workspace provisioning on first sign-in.
- Dual-layer tenant isolation: service-layer authorization + PostgreSQL Row-Level Security (RLS).

### FR-2: Project Management Module
- Full CRUD for projects: name, slug, short description, detailed description (Markdown), category, logo/thumbnail, screenshots, tags, custom fields, notes, and external links.
- Independent **Development Status** (`planning`, `in_development`, `completed`, `maintenance`, `on_hold`).
- Independent **Publication Status** (`draft`, `published`, `hidden`).
- Separate **Archive / Restore** lifecycle (`archived_at`) distinct from deletion and publication.
- Duplicate project action, search, multi-facet filtering, sorting, and cursor/offset pagination.
- Confirmation dialogs for destructive actions.

### FR-3: Flexible Technology & Integration Registry
- Unlimited entries per project with custom categories alongside 20 standard categories (`Frontend`, `Backend`, `Database`, `ORM`, `Framework`, `Library`, `Authentication`, `Hosting`, `Deployment`, `DevOps`, `Infrastructure`, `AI / ML`, `AI API`, `Payment API`, `Storage`, `Analytics`, `Monitoring`, `Communication`, `External API`, `Other`).
- Metadata fields: name, category, description, website URL, documentation URL, version, provider, environment label, notes, sort order.
- Strict separation between public/display metadata and sensitive credentials (API keys, secrets, connection strings never exposed in project detail or public portfolio APIs; optional AES-256-GCM encrypted credential references kept isolated).

### FR-4: Project Infrastructure Management
- Multiple optional infrastructure records per project (Frontend, Backend, Database, Hosting, Storage, CDN, Domain, Monitoring, CI/CD, Documentation).
- Provider, deployment URL, service/project reference ID, environment label (`development`, `staging`, `production`, custom), and notes.
- No assumptions that every project has a frontend, backend, or database; zero automatic guessing of production URLs.

### FR-5: Optional GitHub App Integration
- Least-privilege GitHub App installation flow (no broad classic OAuth scope).
- Repository discovery listing owner, name, visibility, default branch, URL, archived status.
- Selective import & explicit opt-in import-all (never auto-importing private repos without user action).
- Safe static repository analysis (README, `package.json`, `requirements.txt`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `pom.xml`, `build.gradle`, `composer.json`, `Dockerfile`, `docker-compose.yml`). Evidence-only detection; zero arbitrary code execution.
- Generated projects always start in `draft` publication status.
- Manual override protection: sync tracks field provenance (`manual` vs `github_sync`) and never overwrites user-edited fields.
- Background sync, webhook signature verification (`X-Hub-Signature-256`), idempotent delivery tracking, rate-limit handling, and periodic reconciliation.

### FR-6: Optional Portfolio Adapter System
- Pluggable adapter interface mapping DevVault's canonical published project model to external portfolio schemas.
- First built-in adapter: `rakesh-static-portfolio` targeting the existing HTML/CSS/JS portfolio structure (`.projects-grid`, `.project-card`, `.project-thumb`, `.project-body`, `.tech-row`, `.tech-pill`) without modifying the existing portfolio repository.
- Domain ownership verification (verification file & HTML meta tag; DNS TXT planned).
- Publish / Hide / Unpublish / Preview / Reorder workflow.
- Read-only public API (`/public/v1/portfolio/:publicId/projects`) with strict public-field allowlisting, pagination, caching headers, and rate limiting.

---

## 5. Non-Functional Requirements

- **Security**: Zero cross-tenant leakage, SSRF validation on all external URLs, XSS sanitization on Markdown, CSRF protection, rate limiting, structured audit logs without secrets.
- **Performance**: API p95 < 250ms for workspace reads; background jobs decoupled via BullMQ/Redis.
- **Reliability**: Graceful local fallback mode clearly documented when Redis is absent; strict BullMQ worker execution in production.
- **Maintainability**: Modular pnpm monorepo with shared Zod contracts, strict TypeScript, unit/integration/E2E test suites.
