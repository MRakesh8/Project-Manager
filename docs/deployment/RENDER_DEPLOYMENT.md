# Render Deployment Guide (`apps/api` & `apps/worker`)

DevVault uses `render.yaml` at the repository root to define two isolated Render services:

## 1. Web Service (`devvault-api`)
- **Runtime**: Node.js 22+
- **Health Check Path**: `/api/v1/health`
- **Build Command**: `pnpm install --frozen-lockfile && pnpm --filter @devvault/shared build && pnpm --filter @devvault/database build && pnpm --filter @devvault/github build && pnpm --filter @devvault/portfolio-adapters build && pnpm --filter @devvault/api build`
- **Start Command**: `pnpm --filter @devvault/api start`

## 2. Background Worker (`devvault-worker`)
- **Runtime**: Node.js 22+
- **Build Command**: `pnpm install --frozen-lockfile && pnpm --filter @devvault/shared build && pnpm --filter @devvault/database build && pnpm --filter @devvault/github build && pnpm --filter @devvault/worker build`
- **Start Command**: `pnpm --filter @devvault/worker start`

## 3. CORS & Cookies
- Set `CORS_ORIGINS` and `FRONTEND_URL` to your exact Vercel production domain (`https://...`).
- Ensure `NODE_ENV=production` so HTTP-only cookies enforce the `Secure` flag over HTTPS.
