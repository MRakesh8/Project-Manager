import { createTestDatabase } from '@devvault/database/testing';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import type { GoogleOidcService } from '../../apps/api/src/modules/auth/google-oidc.js';
import type { DomainVerificationFetcher } from '../../apps/api/src/modules/portfolio/domain-verifier.js';
import { withTestServer } from '../helpers/http.js';

describe('Phase 7: Portfolio Adapter System, Domain Verification & Public API Privacy', () => {
  let dbHandle: Awaited<ReturnType<typeof createTestDatabase>>;
  let app: ReturnType<typeof createApp>;
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;
  const TEST_CLIENT_ID = 'test-client.apps.googleusercontent.com';
  let hostedVerificationToken = '';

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

    const mockFetcher: DomainVerificationFetcher = {
      async fetchText(url: string) {
        if (url.endsWith('/.well-known/devvault-verification.txt')) {
          return { ok: true, status: 200, body: hostedVerificationToken };
        }
        return { ok: false, status: 404, body: '' };
      },
    };

    app = createApp(loadEnv({ NODE_ENV: 'test', GOOGLE_CLIENT_ID: TEST_CLIENT_ID }), {
      db: dbHandle.db,
      googleOidc: testOidc,
      domainVerifierFetcher: mockFetcher,
    });
  });

  afterAll(async () => {
    await dbHandle.close();
  });

  it('verifies domains safely, publishes/hides projects, and strips all private fields from public API', async () => {
    await withTestServer(app, async (baseUrl) => {
      const idToken = await new SignJWT({
        email: 'p7@example.com',
        name: 'Phase 7 User',
        email_verified: true,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setIssuer('https://accounts.google.com')
        .setAudience(TEST_CLIENT_ID)
        .setSubject('sub-p7')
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

      // 1. Create project with private note, private link, public link, secret integration, and tech
      const projRes = await fetch(`${baseUrl}/api/v1/projects`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'Portfolio Showcase App',
          shortDescription: 'Publicly visible summary',
          devStatus: 'completed',
        }),
      });
      const { project } = (await projRes.json()) as { project: { id: string } };

      await fetch(`${baseUrl}/api/v1/projects/${project.id}/notes`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'CONFIDENTIAL_NOTE',
          contentMarkdown: 'SUPER_PRIVATE_INTERNAL_ROADMAP',
        }),
      });

      await fetch(`${baseUrl}/api/v1/projects/${project.id}/links`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          label: 'Private Repo',
          url: 'https://github.com/user/private-secret-repo',
          linkType: 'repo',
          isPublic: false,
        }),
      });

      await fetch(`${baseUrl}/api/v1/projects/${project.id}/links`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          label: 'Live Demo',
          url: 'https://demo.example.com',
          linkType: 'live',
          isPublic: true,
        }),
      });

      await fetch(`${baseUrl}/api/v1/projects/${project.id}/integrations`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'Stripe',
          category: 'Payment API',
          secretValue: 'sk_live_MUST_NEVER_LEAK',
        }),
      });

      await fetch(`${baseUrl}/api/v1/projects/${project.id}/technologies`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'TypeScript', category: 'Language' }),
      });

      // 2. Create portfolio integration & verify domain
      const portRes = await fetch(`${baseUrl}/api/v1/portfolio/integrations`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'Rakesh Static Portfolio',
          adapterKey: 'rakesh-static-portfolio',
          siteUrl: 'https://rakesh-portfolio08.vercel.app',
        }),
      });
      expect(portRes.status).toBe(201);
      const { integration, verification } = (await portRes.json()) as {
        integration: { id: string; publicId: string };
        verification: { verificationToken: string };
      };

      hostedVerificationToken = verification.verificationToken;

      const verifyRes = await fetch(`${baseUrl}/api/v1/portfolio/verify-domain`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          portfolioIntegrationId: integration.id,
          domain: 'rakesh-portfolio08.vercel.app',
          method: 'file',
        }),
      });
      expect(verifyRes.status).toBe(200);
      expect((await verifyRes.json()).verification.status).toBe('verified');

      // Block SSRF domain verification for localhost
      const ssrfVerify = await fetch(`${baseUrl}/api/v1/portfolio/verify-domain`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          portfolioIntegrationId: integration.id,
          domain: 'localhost',
          method: 'file',
        }),
      });
      expect(ssrfVerify.status).toBe(400);

      // 3. Before publish, public endpoint returns 0 cards
      const emptyPublic = await fetch(
        `${baseUrl}/public/v1/portfolio/${integration.publicId}/projects`,
      );
      expect(emptyPublic.status).toBe(200);
      expect((await emptyPublic.json()).cards).toHaveLength(0);

      // 4. Publish project -> public endpoint returns formatted card WITHOUT private data
      const pubRes = await fetch(
        `${baseUrl}/api/v1/portfolio/integrations/${integration.id}/publish`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ projectId: project.id, displayOrder: 1 }),
        },
      );
      expect(pubRes.status).toBe(200);

      const publicFeed = await fetch(
        `${baseUrl}/public/v1/portfolio/${integration.publicId}/projects`,
      );
      expect(publicFeed.status).toBe(200);
      expect(publicFeed.headers.get('cache-control')).toContain('public');
      const rawText = await publicFeed.text();
      expect(rawText).not.toContain('SUPER_PRIVATE_INTERNAL_ROADMAP');
      expect(rawText).not.toContain('private-secret-repo');
      expect(rawText).not.toContain('sk_live_MUST_NEVER_LEAK');

      const parsed = JSON.parse(rawText) as {
        adapter: string;
        cards: Array<{ title: string; liveUrl: string; sourceUrl: string | null; techPills: string[] }>;
      };
      expect(parsed.adapter).toBe('rakesh-static-portfolio');
      expect(parsed.cards).toHaveLength(1);
      expect(parsed.cards[0]?.title).toBe('Portfolio Showcase App');
      expect(parsed.cards[0]?.liveUrl).toBe('https://demo.example.com');
      expect(parsed.cards[0]?.sourceUrl).toBeNull();
      expect(parsed.cards[0]?.techPills).toEqual(['TypeScript']);

      // 5. Hide removes it immediately from public API
      await fetch(`${baseUrl}/api/v1/portfolio/integrations/${integration.id}/hide`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId: project.id }),
      });

      const afterHide = await fetch(
        `${baseUrl}/public/v1/portfolio/${integration.publicId}/projects`,
      );
      expect((await afterHide.json()).cards).toHaveLength(0);
    });
  });
});
