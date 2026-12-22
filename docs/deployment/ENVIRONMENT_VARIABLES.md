# Environment Variables Guide

| Variable | Where Configured | Source / How to Obtain | Required in Prod |
| --- | --- | --- | --- |
| `NODE_ENV` | Render API & Worker | `production` | Yes |
| `PORT` | Render API | Assigned automatically by Render (`10000` / `4000`) | Yes |
| `LOG_LEVEL` | Render API & Worker | `info` | Yes |
| `DATABASE_URL` | Render API & Worker | Neon Console (pooled connection string) | Yes |
| `DIRECT_DATABASE_URL` | Migration CLI / CI | Neon Console (direct non-pooled connection string) | For migrations |
| `GOOGLE_CLIENT_ID` | Render API | Google Cloud Console -> OAuth 2.0 Client | Yes |
| `GOOGLE_CLIENT_SECRET` | Render API | Google Cloud Console -> OAuth 2.0 Client | Yes |
| `GOOGLE_REDIRECT_URI` | Render API | `https://<api-domain>/api/v1/auth/google/callback` | Yes |
| `SESSION_SECRET` | Render API | `crypto.randomBytes(32).toString('hex')` | Yes |
| `ENCRYPTION_KEY` | Render API | `crypto.randomBytes(32).toString('hex')` (64 hex chars) | Yes |
| `FRONTEND_URL` | Render API | Vercel production URL | Yes |
| `API_BASE_URL` | Render API | Render API production URL | Yes |
| `CORS_ORIGINS` | Render API | Comma-separated allowed frontend origins | Yes |
| `NEXT_PUBLIC_API_URL` | Vercel Frontend | Render API production URL | Yes |
| `REDIS_URL` | Render API & Worker | Managed Redis (`rediss://...`) | Yes |
| `DEV_INLINE_QUEUE` | Render API & Worker | `false` in production | Yes |
| `GITHUB_APP_ID` | Render API | GitHub Developer Settings -> GitHub App | Optional |
| `GITHUB_APP_SLUG` | Render API | GitHub App URL slug | Optional |
| `GITHUB_PRIVATE_KEY` | Render API | GitHub App PEM private key | Optional |
| `GITHUB_WEBHOOK_SECRET` | Render API | GitHub App webhook secret | Optional |
