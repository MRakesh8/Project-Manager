# DevVault Threat Model

For the complete STRIDE threat matrix and architectural mitigations, see [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Summary of Evaluated Threats & Implemented Controls

- **Broken Access Control / Cross-Tenant Leakage**: Enforced via `resolveWorkspace` middleware + PostgreSQL Row-Level Security (`devvault_app` role + `withWorkspaceContext`).
- **OAuth Account Takeover**: Google ID tokens verified cryptographically against Google JWKS; `email_verified === true` required; identity keyed on immutable `sub`.
- **Session Theft & CSRF**: HTTP-only cookies only (no `localStorage` tokens), SHA-256 DB token hashing, CSRF header verification, CORS allowlist.
- **SQL Injection & XSS**: Parameterized Drizzle ORM queries; HTML-stripped README ingestion; CSP and Helmet security headers.
- **SSRF**: URL validator + server DNS resolution checks blocking loopback, private RFC1918, and link-local metadata ranges (`169.254.169.254`).
- **Webhook Spoofing & Replay**: Timing-safe HMAC-SHA256 signature verification + `delivery_id` uniqueness table.
- **Secret Exposure**: AES-256-GCM field encryption (`v1:` format), Pino secret log redaction, explicit non-secret DB projections.
