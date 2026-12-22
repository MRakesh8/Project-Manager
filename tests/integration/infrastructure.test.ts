import { createTestDatabase } from '@devvault/database/testing';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import type { GoogleOidcService } from '../../apps/api/src/modules/auth/google-oidc.js';
import { withTestServer } from '../helpers/http.js';

describe('Phase 5: Infrastructure Management Module', () => {
  let dbHandle: Awaited<ReturnType<typeof createTestDatabase>>;
  let app: ReturnType<typeof createApp>;
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;
  const TEST_CLIENT_ID = 'test-client.apps.googleusercontent.com';

  beforeAll(async () => {
    const keyPair = await generateKeyPair('RS256');
    privateKey = keyPair.privateKey;
    const pubJwk = await exportJWK(keyPair.publicKey);
    jwks = createLocalJWKSet({ keys: [{ ...pubJwk, kid: 'k1', alg: 'RS256', use: 'sig' }] });
    dbHandle = await createTestDatabase();

    const testOidc: GoogleOidcService = {
      buildAuthorizationUrl: () => '',
      exchangeCodeForTokens: async () => ({ idToken: '' }),
      async verifyIdToken({ idToken, clientId }) {
        const { payload } = await jwtVerify(idToken, jwks, {
          issuer: 'https://accounts.google.com',
          audience: clientId,
        });
        return {
          sub: String(payload.sub),
          email: String(payload.email),
          emailVerified: true,
          displayName: String(payload.name),
          avatarUrl: null,
        };
      },
    };

    app = createApp(loadEnv({ NODE_ENV: 'test', GOOGLE_CLIENT_ID: TEST_CLIENT_ID }), {
      db: dbHandle.db,
      googleOidc: testOidc,
    });
  });

  afterAll(async () => {
    await dbHandle.close();
  });

  it('supports optional multi-environment infrastructure records with SSRF URL validation', async () => {
    await withTestServer(app, async (baseUrl) => {
      const idToken = await new SignJWT({
        email: 'p5@example.com',
        name: 'Phase 5 User',
        email_verified: true,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setIssuer('https://accounts.google.com')
        .setAudience(TEST_CLIENT_ID)
        .setSubject('sub-p5')
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(privateKey);

      const authRes = await fetch(`${baseUrl}/api/v1/auth/google/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const { csrfToken } = (await authRes.json()) as { csrfToken: string };
      const cookie = authRes.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; ');
      const headers = {
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
        'Content-Type': 'application/json',
      };

      const projRes = await fetch(`${baseUrl}/api/v1/projects`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Infra App' }),
      });
      const { project } = (await projRes.json()) as { project: { id: string } };

      // Multiple records for different layers & environments
      const r1 = await fetch(`${baseUrl}/api/v1/projects/${project.id}/infrastructure`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          layer: 'frontend',
          provider: 'Vercel',
          environmentLabel: 'production',
          deploymentUrl: 'https://devvault.example.com',
        }),
      });
      expect(r1.status).toBe(201);

      const r2 = await fetch(`${baseUrl}/api/v1/projects/${project.id}/infrastructure`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          layer: 'frontend',
          provider: 'Vercel',
          environmentLabel: 'staging',
          deploymentUrl: 'https://staging.devvault.example.com',
        }),
      });
      expect(r2.status).toBe(201);

      // SSRF blocked on deploymentUrl
      const ssrfAttempt = await fetch(`${baseUrl}/api/v1/projects/${project.id}/infrastructure`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          layer: 'backend',
          provider: 'Render',
          deploymentUrl: 'http://169.254.169.254/latest/meta-data/',
        }),
      });
      expect(ssrfAttempt.status).toBe(400);

      // Filter by environmentLabel
      const stagingList = await fetch(
        `${baseUrl}/api/v1/projects/${project.id}/infrastructure?environmentLabel=staging`,
        { headers: { Cookie: cookie } },
      );
      const stagingBody = (await stagingList.json()) as {
        items: Array<{ environmentLabel: string }>;
      };
      expect(stagingBody.items).toHaveLength(1);
      expect(stagingBody.items[0]?.environmentLabel).toBe('staging');
    });
  });
});
