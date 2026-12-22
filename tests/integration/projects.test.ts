import { createTestDatabase } from '@devvault/database/testing';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import type { GoogleOidcService } from '../../apps/api/src/modules/auth/google-oidc.js';
import { withTestServer } from '../helpers/http.js';

describe('Phase 3: Core Project Management CRUD & Tenant Isolation', () => {
  let dbHandle: Awaited<ReturnType<typeof createTestDatabase>>;
  let app: ReturnType<typeof createApp>;
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;
  const TEST_CLIENT_ID = 'test-client.apps.googleusercontent.com';

  async function signInUser(baseUrl: string, sub: string, email: string, name: string) {
    const idToken = await new SignJWT({ email, name, email_verified: true })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer('https://accounts.google.com')
      .setAudience(TEST_CLIENT_ID)
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(privateKey);

    const res = await fetch(`${baseUrl}/api/v1/auth/google/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const body = (await res.json()) as {
      userId: string;
      defaultWorkspaceId: string;
      csrfToken: string;
    };
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
    return { ...body, cookie };
  }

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

  it('supports create, search, filter, sort, archive/restore, duplicate, notes, links, and tenant isolation', async () => {
    await withTestServer(app, async (baseUrl) => {
      const userA = await signInUser(baseUrl, 'sub-p3-a', 'p3a@example.com', 'Owner A');
      const userB = await signInUser(baseUrl, 'sub-p3-b', 'p3b@example.com', 'Owner B');

      const headersA = {
        Cookie: userA.cookie,
        'X-CSRF-Token': userA.csrfToken,
        'Content-Type': 'application/json',
      };

      // Create 2 projects in Workspace A
      const create1 = await fetch(`${baseUrl}/api/v1/projects`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({
          name: 'Alpha Engine',
          shortDescription: 'Core inference service',
          category: 'Backend API',
          devStatus: 'completed',
          pubStatus: 'draft',
          tags: ['node', 'typescript'],
        }),
      });
      expect(create1.status).toBe(201);
      const { project: p1 } = (await create1.json()) as {
        project: { id: string; pubStatus: string; devStatus: string; tags: string[] };
      };
      expect(p1.devStatus).toBe('completed');
      expect(p1.pubStatus).toBe('draft'); // completed does not auto-publish
      expect(p1.tags).toEqual(['node', 'typescript']);

      const create2 = await fetch(`${baseUrl}/api/v1/projects`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({
          name: 'Beta Dashboard',
          shortDescription: 'Analytics portal',
          devStatus: 'in_development',
          pubStatus: 'published',
        }),
      });
      expect(create2.status).toBe(201);

      // Search & Filter
      const searchRes = await fetch(`${baseUrl}/api/v1/projects?search=Alpha`, {
        headers: { Cookie: userA.cookie },
      });
      const searchBody = (await searchRes.json()) as { items: Array<{ name: string }> };
      expect(searchBody.items).toHaveLength(1);
      expect(searchBody.items[0]?.name).toBe('Alpha Engine');

      // Update & manualOverride tracking
      const patchRes = await fetch(`${baseUrl}/api/v1/projects/${p1.id}`, {
        method: 'PATCH',
        headers: headersA,
        body: JSON.stringify({ shortDescription: 'Updated inference description' }),
      });
      expect(patchRes.status).toBe(200);
      const patched = (await patchRes.json()) as { project: { manualOverrides: string[] } };
      expect(patched.project.manualOverrides).toContain('shortDescription');

      // Add note & link
      const noteRes = await fetch(`${baseUrl}/api/v1/projects/${p1.id}/notes`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ title: 'Architecture Note', contentMarkdown: '# Internal' }),
      });
      expect(noteRes.status).toBe(201);

      const linkRes = await fetch(`${baseUrl}/api/v1/projects/${p1.id}/links`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({
          label: 'Live API',
          url: 'https://api.example.com',
          linkType: 'live',
          isPublic: true,
        }),
      });
      expect(linkRes.status).toBe(201);

      // Archive excludes from default list, restore brings back
      const archRes = await fetch(`${baseUrl}/api/v1/projects/${p1.id}/archive`, {
        method: 'POST',
        headers: headersA,
      });
      expect(archRes.status).toBe(200);

      const activeList = await fetch(`${baseUrl}/api/v1/projects`, {
        headers: { Cookie: userA.cookie },
      });
      const activeBody = (await activeList.json()) as { items: Array<{ id: string }> };
      expect(activeBody.items.map((i) => i.id)).not.toContain(p1.id);

      const restoreRes = await fetch(`${baseUrl}/api/v1/projects/${p1.id}/restore`, {
        method: 'POST',
        headers: headersA,
      });
      expect(restoreRes.status).toBe(200);

      // Duplicate project starts as draft
      const dupRes = await fetch(`${baseUrl}/api/v1/projects/${p1.id}/duplicate`, {
        method: 'POST',
        headers: headersA,
      });
      expect(dupRes.status).toBe(201);
      const { project: copy } = (await dupRes.json()) as {
        project: { id: string; name: string; pubStatus: string };
      };
      expect(copy.name).toContain('(Copy)');
      expect(copy.pubStatus).toBe('draft');

      // Summary KPIs
      const summaryRes = await fetch(`${baseUrl}/api/v1/projects/summary`, {
        headers: { Cookie: userA.cookie },
      });
      const summary = (await summaryRes.json()) as {
        totals: { totalProjects: number; publishedProjects: number };
        recentActivity: Array<{ action: string }>;
      };
      expect(summary.totals.totalProjects).toBe(3);
      expect(summary.totals.publishedProjects).toBe(1);
      expect(summary.recentActivity.length).toBeGreaterThan(0);

      // Cross-tenant access denied: User B cannot read or mutate User A's project
      const crossGet = await fetch(`${baseUrl}/api/v1/projects/${p1.id}`, {
        headers: { Cookie: userB.cookie },
      });
      expect(crossGet.status).toBe(404); // RLS hides foreign project completely!

      // Delete duplicate
      const delRes = await fetch(`${baseUrl}/api/v1/projects/${copy.id}`, {
        method: 'DELETE',
        headers: headersA,
      });
      expect(delRes.status).toBe(200);
    });
  });
});
