import { createTestDatabase } from '@devvault/database/testing';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import type { GoogleOidcService } from '../../apps/api/src/modules/auth/google-oidc.js';
import { withTestServer } from '../helpers/http.js';

describe('Phase 4: Technology & Integration Registry', () => {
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

  it('supports unlimited standard/custom tech & integrations, reordering, and strict secret separation', async () => {
    await withTestServer(app, async (baseUrl) => {
      const idToken = await new SignJWT({
        email: 'p4@example.com',
        name: 'Phase 4 User',
        email_verified: true,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setIssuer('https://accounts.google.com')
        .setAudience(TEST_CLIENT_ID)
        .setSubject('sub-p4')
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
        body: JSON.stringify({ name: 'Registry App' }),
      });
      const { project } = (await projRes.json()) as { project: { id: string } };

      // Custom category technology
      const t1 = await fetch(`${baseUrl}/api/v1/projects/${project.id}/technologies`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'Three.js',
          category: '3D Graphics Engine',
          version: '0.170.0',
          websiteUrl: 'https://threejs.org',
          docsUrl: 'https://threejs.org/docs/',
        }),
      });
      expect(t1.status).toBe(201);
      const t1Body = (await t1.json()) as { technology: { id: string; category: string } };
      expect(t1Body.technology.category).toBe('3D Graphics Engine');

      const t2 = await fetch(`${baseUrl}/api/v1/projects/${project.id}/technologies`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Drizzle ORM', category: 'ORM' }),
      });
      const t2Body = (await t2.json()) as { technology: { id: string } };

      // Reorder
      const reorderRes = await fetch(
        `${baseUrl}/api/v1/projects/${project.id}/technologies/reorder`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ orderedIds: [t2Body.technology.id, t1Body.technology.id] }),
        },
      );
      expect(reorderRes.status).toBe(200);

      // Integration with secretValue: must NEVER return secretValue or encryptedSecretPayload
      const rawSecret = 'sk_test_super_sensitive_12345';
      const intRes = await fetch(`${baseUrl}/api/v1/projects/${project.id}/integrations`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'Gemini API',
          category: 'AI API',
          provider: 'Google',
          environmentLabel: 'production',
          docsUrl: 'https://ai.google.dev/docs',
          secretValue: rawSecret,
        }),
      });
      expect(intRes.status).toBe(201);
      const intText = await intRes.text();
      expect(intText).not.toContain(rawSecret);
      expect(intText).not.toContain('encryptedSecretPayload');
      expect(JSON.parse(intText).integration.hasSecretRef).toBe(true);

      // Project detail also never returns encryptedSecretPayload
      const detailRes = await fetch(`${baseUrl}/api/v1/projects/${project.id}`, {
        headers: { Cookie: cookie },
      });
      const detailText = await detailRes.text();
      expect(detailText).not.toContain(rawSecret);
      expect(detailText).not.toContain('encryptedSecretPayload');
    });
  });
});
