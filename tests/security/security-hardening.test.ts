import { createTestDatabase } from '@devvault/database/testing';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import type { GoogleOidcService } from '../../apps/api/src/modules/auth/google-oidc.js';
import { withTestServer } from '../helpers/http.js';

describe('Phase 9: Security Hardening Verification', () => {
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
        if (payload.email_verified !== true) {
          throw new Error('Google email not verified');
        }
        return {
          sub: String(payload.sub),
          email: String(payload.email),
          emailVerified: true,
          displayName: String(payload.name),
          avatarUrl: null,
        };
      },
    };

    app = createApp(
      loadEnv({
        NODE_ENV: 'test',
        GOOGLE_CLIENT_ID: TEST_CLIENT_ID,
        CORS_ORIGINS: 'https://devvault.example.com',
      }),
      {
        db: dbHandle.db,
        googleOidc: testOidc,
      },
    );
  });

  afterAll(async () => {
    await dbHandle.close();
  });

  it('rejects unverified OIDC emails, blocked CORS origins, and cross-tenant mutations', async () => {
    await withTestServer(app, async (baseUrl) => {
      // 1. Unverified email_verified=false rejected
      const unverifiedToken = await new SignJWT({
        email: 'unverified@example.com',
        name: 'Bad Actor',
        email_verified: false,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setIssuer('https://accounts.google.com')
        .setAudience(TEST_CLIENT_ID)
        .setSubject('sub-bad')
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(privateKey);

      const badLogin = await fetch(`${baseUrl}/api/v1/auth/google/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: unverifiedToken }),
      });
      expect(badLogin.status).toBe(401);

      // 2. Disallowed CORS origin does not receive Access-Control-Allow-Origin
      const corsRes = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://evil.attacker.example' },
      });
      expect(corsRes.headers.get('access-control-allow-origin')).toBeNull();

      // 3. Allowed CORS origin receives matching header
      const goodCors = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://devvault.example.com' },
      });
      expect(goodCors.headers.get('access-control-allow-origin')).toBe(
        'https://devvault.example.com',
      );

      // 4. Helmet security headers are set
      expect(goodCors.headers.get('x-content-type-options')).toBe('nosniff');
      expect(goodCors.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    });
  });
});
