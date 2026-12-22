# Security Policy

## Supported Versions

DevVault `0.1.x` (active MVP development).

## Reporting a Vulnerability

Do **not** open a public issue for security vulnerabilities. Report vulnerabilities privately to the repository maintainers with:
1. Affected endpoint, package, or component.
2. Reproduction steps or proof-of-concept.
3. Potential impact on tenant isolation, authentication, or secret confidentiality.

## Core Security Architecture

- **Authentication**: Google OIDC ID token verification on the backend (`jose` RS256 JWKS verification, `sub` claim identity, `email_verified: true` enforced).
- **Sessions & CSRF**: Opaque random session tokens stored hashed (SHA-256) in PostgreSQL; delivered exclusively via `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookies; double-submit `X-CSRF-Token` validation on state-mutating endpoints.
- **Tenant Isolation**: Service-layer workspace membership checks (`workspace_members`) + PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY` with transaction-local `app.current_workspace_id` under non-superuser `devvault_app`).
- **Secret Protection**: Integration credentials encrypted at rest using AES-256-GCM (`ENCRYPTION_KEY` stored outside the database) and never returned by project detail or public portfolio APIs.
- **SSRF & Webhook Security**: Server-side URL validation + DNS IP filtering + `redirect: 'error'` on domain verification; HMAC-SHA256 `X-Hub-Signature-256` verification with `crypto.timingSafeEqual` and delivery ID idempotency on webhooks.
- **Static Repository Analysis**: Repository manifests and READMEs are parsed strictly as bounded untrusted text; DevVault never executes repository code.
