# Vercel Deployment Guide (Frontend — `apps/web`)

## Project Settings
- **Root Directory**: `apps/web`
- **Framework Preset**: Next.js
- **Install Command**: `cd ../.. && pnpm install --frozen-lockfile`
- **Build Command**: `cd ../.. && pnpm --filter @devvault/shared build && pnpm --filter @devvault/web build`
- **Production Branch**: `main`

## Environment Variables (Vercel)
Configure ONLY public client variables on Vercel:
- `NEXT_PUBLIC_API_URL`: Production URL of the Render Express API (e.g., `https://devvault-api.onrender.com`)

**Never** place `DATABASE_URL`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY`, or `GITHUB_PRIVATE_KEY` in Vercel.
