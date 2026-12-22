import { projects, users, withWorkspaceContext } from '@devvault/database';
import { createTestDatabase } from '@devvault/database/testing';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import type { GoogleOidcService } from '../../apps/api/src/modules/auth/google-oidc.js';
import { withTestServer } from '../helpers/http.js';

describe('Authentication, OIDC & Cross-Tenant RLS Isolation', () => {
  let closeDb: () => Promise<void>;
  let app: ReturnType<typeof createApp>;
  let dbHandle: Awaited<ReturnType<typeof createTestDatabase>>;
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;

  const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

  async function signGoogleIdToken(claims: {
    sub: string;
    email: string;
    name: string;
    email_verified?: boolean;
  }) {
    return new SignJWT({
      email: claims.email,
      name: claims.name,
      email_verified: claims.email_verified ?? true,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
      .setIssuer('https://accounts.google.com')
      .setAudience(TEST_CLIENT_ID)
      .setSubject(claims.sub)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(privateKey);
  }

  beforeAll(async () => {
    const keyPair = await generateKeyPair('RS256');
    privateKey = keyPair.privateKey;
    const publicJwk = await exportJWK(keyPair.publicKey);
    jwks = createLocalJWKSet({ keys: [{ ...publicJwk, kid: 'test-key-1', alg: 'RS256', use: 'sig' }] });

    dbHandle = await createTestDatabase();
    closeDb = dbHandle.close;

    const testOidc: GoogleOidcService = {
      buildAuthorizationUrl: () => 'https://accounts.google.com/o/oauth2/v2/auth',
      exchangeCodeForTokens: async () => ({ idToken: '' }),
      async verifyIdToken({ idToken, clientId }) {
        const { payload } = await jwtVerify(idToken, jwks, {
          issuer: ['https://accounts.google.com', 'accounts.google.com'],
          audience: clientId,
        });
        if (payload.email_verified !== true) {
          throw new Error('Email not verified');
        }
        return {
          sub: String(payload.sub),
          email: String(payload.email).toLowerCase(),
          emailVerified: true,
          displayName: String(payload.name),
          avatarUrl: null,
        };
      },
    };

    const env = loadEnv({
      NODE_ENV: 'test',
      GOOGLE_CLIENT_ID: TEST_CLIENT_ID,
    });
    app = createApp(env, { db: dbHandle.db, googleOidc: testOidc });
  });

  afterAll(async () => {
    await closeDb();
  });

  it('enforces auth, CSRF, workspace isolation, and PostgreSQL RLS', async () => {
    await withTestServer(app, async (baseUrl) => {
      // 1. Unauthenticated request blocked
      const unauthRes = await fetch(`${baseUrl}/api/v1/auth/me`);
      expect(unauthRes.status).toBe(401);

      // 2. Sign in User A with signed OIDC ID token
      const tokenA = await signGoogleIdToken({
        sub: 'google-sub-user-a',
        email: 'alice@example.com',
        name: 'Alice Dev',
      });
      const loginARes = await fetch(`${baseUrl}/api/v1/auth/google/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: tokenA }),
      });
      expect(loginARes.status).toBe(200);
      const loginABody = (await loginARes.json()) as {
        userId: string;
        defaultWorkspaceId: string;
        csrfToken: string;
      };
      const cookiesA = loginARes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      expect(cookiesA).toContain('devvault_session=');

      // 3. Authenticated /auth/me works
      const meARes = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: cookiesA },
      });
      expect(meARes.status).toBe(200);
      const meABody = (await meARes.json()) as {
        user: { id: string; email: string };
        workspaces: Array<{ workspaceId: string }>;
      };
      expect(meABody.user.email).toBe('alice@example.com');
      expect(meABody.workspaces[0]?.workspaceId).toBe(loginABody.defaultWorkspaceId);

      // 4. Mutating route without CSRF token fails with 403
      const noCsrfPatch = await fetch(
        `${baseUrl}/api/v1/workspaces/${loginABody.defaultWorkspaceId}`,
        {
          method: 'PATCH',
          headers: { Cookie: cookiesA, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Hacked' }),
        },
      );
      expect(noCsrfPatch.status).toBe(403);

      // 5. Mutating route with CSRF token succeeds
      const csrfPatch = await fetch(
        `${baseUrl}/api/v1/workspaces/${loginABody.defaultWorkspaceId}`,
        {
          method: 'PATCH',
          headers: {
            Cookie: cookiesA,
            'X-CSRF-Token': loginABody.csrfToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: 'Alice Studio' }),
        },
      );
      expect(csrfPatch.status).toBe(200);

      // 6. Sign in User B
      const tokenB = await signGoogleIdToken({
        sub: 'google-sub-user-b',
        email: 'bob@example.com',
        name: 'Bob Dev',
      });
      const loginBRes = await fetch(`${baseUrl}/api/v1/auth/google/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: tokenB }),
      });
      const loginBBody = (await loginBRes.json()) as {
        userId: string;
        defaultWorkspaceId: string;
        csrfToken: string;
      };
      const cookiesB = loginBRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

      // 7. Cross-tenant API access blocked (User B -> Workspace A)
      const crossRead = await fetch(
        `${baseUrl}/api/v1/workspaces/${loginABody.defaultWorkspaceId}`,
        { headers: { Cookie: cookiesB } },
      );
      expect(crossRead.status).toBe(403);

      // 8. PostgreSQL RLS enforces tenant isolation even on unfiltered SELECT
      await withWorkspaceContext(dbHandle.db, loginABody.defaultWorkspaceId, async (tx) => {
        await tx.insert(projects).values({
          workspaceId: loginABody.defaultWorkspaceId,
          name: 'Alice Secret Project',
          slug: 'alice-secret',
          createdBy: loginABody.userId,
        });
      });

      const visibleToAlice = await withWorkspaceContext(
        dbHandle.db,
        loginABody.defaultWorkspaceId,
        async (tx) => tx.select().from(projects), // intentionally NO WHERE clause!
      );
      expect(visibleToAlice).toHaveLength(1);
      expect(visibleToAlice[0]?.name).toBe('Alice Secret Project');

      const visibleToBob = await withWorkspaceContext(
        dbHandle.db,
        loginBBody.defaultWorkspaceId,
        async (tx) => tx.select().from(projects), // intentionally NO WHERE clause!
      );
      expect(visibleToBob).toHaveLength(0);

      // 9. Logout revokes session
      const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookiesA, 'X-CSRF-Token': loginABody.csrfToken },
      });
      expect(logoutRes.status).toBe(200);

      const postLogoutMe = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: cookiesA },
      });
      expect(postLogoutMe.status).toBe(401);

      const allUsers = await dbHandle.db.select().from(users);
      expect(allUsers).toHaveLength(2);
    });
  });
});
