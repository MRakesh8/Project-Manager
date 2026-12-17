# DevVault — Security Threat Model

**Version:** 1.0.0  
**Last Updated:** 2026-12-17

---

## 1. Scope & Assets

Critical assets:
1. User session tokens and OIDC identities (`users`, `oauth_accounts`, `sessions`).
2. Tenant-private project records, internal notes, private URLs, and encrypted integration secret payloads.
3. GitHub App private key and short-lived installation access tokens.
4. Portfolio domain verification records and public API privacy boundary.
5. Database integrity (`Neon PostgreSQL`) and background job queues (`Redis / BullMQ`).

---

## 2. STRIDE Threat Matrix & Mitigations

| Threat Category | Attack Vector | Risk | Mitigation in DevVault |
| --- | --- | --- | --- |
| **Broken Access Control / IDOR** | User A requests `/api/v1/projects/:id` owned by User B | Critical | Workspace membership middleware + `workspace_id` scoping in every SQL query + PostgreSQL RLS policies (`app.current_workspace_id`) + explicit cross-tenant integration tests. |
| **OAuth Account Takeover** | Forged Google email or client-supplied user ID | Critical | Never accept user identity from request body; verify Google ID token signature, `aud`, `iss`, `exp`, and `email_verified` on backend; key identity on immutable Google `sub`. |
| **Session Theft** | XSS reads token from `localStorage` | High | Store opaque session token only in `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookies; store only SHA-256 hash in `sessions` table; support revocation & expiration. |
| **CSRF** | Cross-origin form or fetch submits state mutation | High | Strict CORS allowlist + `SameSite=Lax` cookies + CSRF token verification (`X-CSRF-Token`) on mutating routes + Origin/Referer checks. |
| **XSS** | Malicious Markdown in project description or imported GitHub README | High | Sanitize rendered Markdown via strict allowlist (`rehype-sanitize` / DOMPurify); CSP headers; no `dangerouslySetInnerHTML` on unsanitized strings. |
| **SQL Injection** | Crafted query filters or sort params | Critical | Drizzle ORM parameterized queries everywhere; Zod-validated enum allowlists for dynamic sort columns. |
| **SSRF** | User supplies `http://169.254.169.254` or `http://127.0.0.1` as portfolio domain or integration URL | High | Dedicated SSRF guard (`packages/shared` + server DNS check) rejecting non-HTTP(S) schemes, loopback, private RFC1918, link-local (`169.254.0.0/16`), IPv6 ULA, and disabling unsafe redirects during domain verification fetches. |
| **Webhook Spoofing & Replay** | Forged POST to `/api/v1/github/webhooks` | High | Verify `X-Hub-Signature-256` with `crypto.timingSafeEqual` against `GITHUB_WEBHOOK_SECRET`; enforce `X-GitHub-Delivery` uniqueness in `github_webhook_events` for idempotency. |
| **Malicious Repository Content** | Poisoned `package.json` or prompt-injection in README | High | Never execute repo code (`npm install`, `eval`, child processes); parse JSON/TOML/YAML strictly as inert text with size limits and schema validation; treat README text as untrusted data. |
| **Token / Secret Exposure** | Secrets leaked in API responses, portfolio API, or Pino logs | Critical | Separate public metadata from `encrypted_secret_payload`; AES-256-GCM encryption with external `ENCRYPTION_KEY`; explicit Zod response projections; Pino `redact` config for headers/cookies/tokens. |
| **Rate-Limit Abuse** | Brute-force auth or scraping public portfolio endpoints | Medium | Express rate-limiters per endpoint tier (strict on `/auth/*` and `/public/v1/*`). |
| **Background Job Abuse** | Unbounded sync retries or duplicate job storms | Medium | BullMQ job deduplication keys, bounded exponential backoff, max attempts, and `background_job_records` status audit. |

---

## 3. Residual Risks & Operational Requirements

- Production requires TLS termination (provided by Vercel and Render), strong 32-byte hex `ENCRYPTION_KEY` & `SESSION_SECRET`, and managed Redis with TLS (`rediss://`).
- Any newly discovered vulnerability must be logged in `docs/KNOWN_ISSUES.md` and resolved prior to production release.
