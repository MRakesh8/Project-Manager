import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import { withTestServer } from '../helpers/http.js';

describe('API Health Check', () => {
  it('returns 200 OK with service metadata on GET /api/v1/health', async () => {
    const env = loadEnv({ NODE_ENV: 'test' });
    const app = createApp(env);

    await withTestServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/v1/health`);
      const body = (await res.json()) as { status: string; service: string };
      expect(res.status).toBe(200);
      expect(body.status).toBe('ok');
      expect(body.service).toBe('devvault-api');
    });
  });
});
