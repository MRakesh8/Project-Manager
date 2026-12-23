# DevVault — Deployment Status

| Component | Target Platform | Config Status | Live Deployment Status |
| --- | --- | --- | --- |
| Source Repository | GitHub (`MRakesh8/Project-Manager`) | `COMPLETED` | `LIVE` — `https://github.com/MRakesh8/Project-Manager` (`main` @ `5d46b7f`) |
| Frontend (`apps/web`) | Vercel (`project-manager`) | `COMPLETED` | `LIVE` — `https://project-manager-steel-rho.vercel.app` (`READY`, HTTP 200 verified; `NEXT_PUBLIC_API_URL` pending Render API URL) |
| Backend API (`apps/api`) | Render Web Service | `COMPLETED` (`render.yaml`) | `BLOCKED` (No Render CLI/API access; awaiting Blueprint deploy & env vars) |
| Worker (`apps/worker`) | Render Background Worker | `COMPLETED` (`render.yaml`) | `BLOCKED` (Awaiting Render Blueprint deploy & `REDIS_URL` / `DATABASE_URL`) |
| Database | Neon PostgreSQL | `COMPLETED` (`db:migrate:rls`) | `BLOCKED` (Awaiting `DATABASE_URL` & `DIRECT_DATABASE_URL`) |
| Queue / Cache | Managed Redis | `COMPLETED` | `BLOCKED` (Awaiting `REDIS_URL`) |
| Auth (OIDC) | Google Cloud Console | `COMPLETED` | `BLOCKED` (Awaiting `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`) |
