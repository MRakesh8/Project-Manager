# Redis & BullMQ Worker Guide

## Production Mode
- Provision a managed TLS Redis instance (e.g., Upstash Redis or Render Key Value).
- Set `REDIS_URL=rediss://...` on both `devvault-api` and `devvault-worker`.
- Set `DEV_INLINE_QUEUE=false` in production (startup fails fast if `REDIS_URL` is missing).

## Local Development Fallback
- When `REDIS_URL` is unset in `NODE_ENV=development` with `DEV_INLINE_QUEUE=true`, `apps/worker` logs a clear warning and enters standby while `apps/api` executes jobs through the inline local dispatcher and persists `background_job_records`.
