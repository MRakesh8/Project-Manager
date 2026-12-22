# DevVault Portfolio Adapter Guide

Portfolio integration in DevVault is **completely optional** and **adapter-driven**.

## 1. Architecture

DevVault stores a canonical public project projection (`CanonicalPublicProject`) containing **only explicitly published, non-sensitive fields**:
- `name`, `slug`, `shortDescription`, `detailedDescription`, `category`, `logoUrl`
- `devStatus`, `liveUrl`, `repositoryUrl` (only links marked `isPublic = true`)
- `tags`, `technologies` (`name`, `category`, `version`), `displayOrder`, `updatedAt`

Private project notes, private repository links, integration API secrets, encrypted credentials, and internal audit logs are **never included** in public portfolio endpoints.

## 2. `rakesh-static-portfolio` Adapter

Designed specifically for static HTML/CSS/JS portfolios (such as `https://rakesh-portfolio08.vercel.app/`) without altering existing visual styling (`#00121d`, `#C1121F`, `#FEF0D5`, Syne & DM Sans, glassmorphism cards, or animations).

Public endpoint:
```http
GET /public/v1/portfolio/:publicId/projects
```

Response shape includes pre-mapped card fields and selector hints (`.projects-grid`, `.project-card`, `.project-thumb`, `.project-body`, `.tech-row`, `.tech-pill`) so a small client-side loader script can render published cards into the existing DOM container when desired—without migrating the portfolio to React/Next.js or modifying its repository during DevVault development.

## 3. Domain Ownership Verification

Before connecting a custom domain, DevVault generates a verification token and verifies ownership via either:
1. **Verification File**: `https://<domain>/.well-known/devvault-verification.txt` containing the token.
2. **HTML Meta Tag**: `<meta name="devvault-verification" content="<token>">` on `https://<domain>/`.

All verification fetches run through server-side SSRF protections (blocking private/loopback/link-local IPs, non-HTTP(S) schemes, and unsafe redirects).
