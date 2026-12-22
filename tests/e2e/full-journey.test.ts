import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { createTestDatabase } from '@devvault/database/testing';
import type { GitHubAppClient } from '@devvault/github';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import type { GoogleOidcService } from '../../apps/api/src/modules/auth/google-oidc.js';
import { withTestServer } from '../helpers/http.js';

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as net.AddressInfo;
      srv.close((err) => (err ? reject(err) : resolve(addr.port)));
    });
  });
}

async function waitForHttpReady(url: string, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

describe('Phase 10: Full-Stack E2E Journey (Frontend + API + PostgreSQL RLS)', () => {
  let dbHandle: Awaited<ReturnType<typeof createTestDatabase>>;
  let app: ReturnType<typeof createApp>;
  let nextProcess: ChildProcess | null = null;
  let webUrl = '';
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;
  const TEST_CLIENT_ID = 'e2e-client.apps.googleusercontent.com';

  beforeAll(async () => {
    const keyPair = await generateKeyPair('RS256');
    privateKey = keyPair.privateKey;
    const pubJwk = await exportJWK(keyPair.publicKey);
    jwks = createLocalJWKSet({ keys: [{ ...pubJwk, kid: 'e2e-k1', alg: 'RS256', use: 'sig' }] });
    dbHandle = await createTestDatabase();

    const testOidc: GoogleOidcService = {
      buildAuthorizationUrl: () => 'https://accounts.google.com/o/oauth2/v2/auth',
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

    const mockGitHub: GitHubAppClient = {
      listInstallationRepositories: async () => [
        {
          githubRepoId: 55001,
          ownerLogin: 'rakesh-dev',
          name: 'ai-gateway',
          fullName: 'rakesh-dev/ai-gateway',
          htmlUrl: 'https://github.com/rakesh-dev/ai-gateway',
          visibility: 'public',
          defaultBranch: 'main',
          description: 'Unified LLM routing gateway',
          isArchived: false,
        },
      ],
      fetchRepositorySnapshot: async () => ({
        readmeText: '# AI Gateway\n\nHigh-throughput API router.',
        files: {
          'package.json': JSON.stringify({
            dependencies: { express: '^4.21.0', openai: '^4.0.0' },
          }),
        },
      }),
    };

    app = createApp(loadEnv({ NODE_ENV: 'test', GOOGLE_CLIENT_ID: TEST_CLIENT_ID }), {
      db: dbHandle.db,
      googleOidc: testOidc,
      githubClient: mockGitHub,
    });

    // Boot compiled Next.js production server for live route verification
    const webPort = await getFreePort();
    webUrl = `http://127.0.0.1:${webPort}`;
    const webDir = path.resolve(import.meta.dirname, '../../apps/web');
    const nextBin = path.resolve(webDir, 'node_modules/next/dist/bin/next');
    nextProcess = spawn(process.execPath, [nextBin, 'start', '-p', String(webPort), '-H', '127.0.0.1'], {
      cwd: webDir,
      stdio: 'ignore',
    });
    await waitForHttpReady(webUrl);
  }, 30000);

  afterAll(async () => {
    if (nextProcess) {
      nextProcess.kill();
    }
    await dbHandle.close();
  });

  async function signIn(baseUrl: string, sub: string, email: string, name: string) {
    const idToken = await new SignJWT({ email, name, email_verified: true })
      .setProtectedHeader({ alg: 'RS256', kid: 'e2e-k1' })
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

  it('completes all 14 E2E scenarios across Next.js routes, API, GitHub, Portfolio, and Tenant Isolation', async () => {
    // 1. Public landing page & core Next.js routes render HTTP 200
    for (const route of ['/', '/login', '/dashboard', '/projects', '/github', '/portfolio', '/settings']) {
      const pageRes = await fetch(`${webUrl}${route}`);
      expect(pageRes.status).toBe(200);
      const html = await pageRes.text();
      expect(html).toContain('DevVault');
    }

    await withTestServer(app, async (apiUrl) => {
      // 2 & 3. User 1 signs in via Google OIDC and enters dashboard
      const user1 = await signIn(apiUrl, 'e2e-sub-1', 'e2e1@example.com', 'User One');
      const headers1 = {
        Cookie: user1.cookie,
        'X-CSRF-Token': user1.csrfToken,
        'Content-Type': 'application/json',
      };

      const dashRes = await fetch(`${apiUrl}/api/v1/projects/summary`, {
        headers: { Cookie: user1.cookie },
      });
      expect(dashRes.status).toBe(200);

      // 4. User creates a project
      const createRes = await fetch(`${apiUrl}/api/v1/projects`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({
          name: 'E2E Core Platform',
          shortDescription: 'Initial summary',
          devStatus: 'in_development',
          pubStatus: 'draft',
          tags: ['e2e', 'nextjs'],
        }),
      });
      expect(createRes.status).toBe(201);
      const { project } = (await createRes.json()) as { project: { id: string } };

      // 5. User edits the project
      const editRes = await fetch(`${apiUrl}/api/v1/projects/${project.id}`, {
        method: 'PATCH',
        headers: headers1,
        body: JSON.stringify({
          shortDescription: 'Refined summary for E2E',
          devStatus: 'completed',
        }),
      });
      expect(editRes.status).toBe(200);

      // 6. User adds technologies
      const techRes = await fetch(`${apiUrl}/api/v1/projects/${project.id}/technologies`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({ name: 'Next.js', category: 'Framework', version: '15.5' }),
      });
      expect(techRes.status).toBe(201);

      // 7. User adds multiple custom API integrations
      const int1 = await fetch(`${apiUrl}/api/v1/projects/${project.id}/integrations`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({
          name: 'Gemini API',
          category: 'AI API',
          provider: 'Google',
          secretValue: 'secret_key_e2e_1',
        }),
      });
      const int2 = await fetch(`${apiUrl}/api/v1/projects/${project.id}/integrations`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({
          name: 'Custom Telemetry Webhook',
          category: 'Custom Internal Gateway',
        }),
      });
      expect(int1.status).toBe(201);
      expect(int2.status).toBe(201);

      // 8. User adds infrastructure details
      const infraRes = await fetch(`${apiUrl}/api/v1/projects/${project.id}/infrastructure`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({
          layer: 'frontend',
          provider: 'Vercel',
          environmentLabel: 'production',
          deploymentUrl: 'https://e2e.example.com',
        }),
      });
      expect(infraRes.status).toBe(201);

      // 9. User archives and restores project
      expect(
        (
          await fetch(`${apiUrl}/api/v1/projects/${project.id}/archive`, {
            method: 'POST',
            headers: headers1,
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await fetch(`${apiUrl}/api/v1/projects/${project.id}/restore`, {
            method: 'POST',
            headers: headers1,
          })
        ).status,
      ).toBe(200);

      // 10 & 11. User connects GitHub and imports repository draft
      expect(
        (
          await fetch(`${apiUrl}/api/v1/github/installations/link`, {
            method: 'POST',
            headers: headers1,
            body: JSON.stringify({ installationId: 8801, accountLogin: 'rakesh-dev' }),
          })
        ).status,
      ).toBe(201);

      const reposRes = await fetch(`${apiUrl}/api/v1/github/repositories?refresh=true`, {
        headers: { Cookie: user1.cookie },
      });
      const { repositories } = (await reposRes.json()) as {
        repositories: Array<{ id: string }>;
      };
      const importRes = await fetch(`${apiUrl}/api/v1/github/import`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({ repositoryIds: [repositories[0]!.id] }),
      });
      expect(importRes.status).toBe(201);

      // 12 & 13. User publishes and hides project; public portfolio API returns only published fields
      const portRes = await fetch(`${apiUrl}/api/v1/portfolio/integrations`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({
          name: 'E2E Portfolio',
          adapterKey: 'rakesh-static-portfolio',
          siteUrl: 'https://rakesh-portfolio08.vercel.app',
        }),
      });
      const { integration } = (await portRes.json()) as {
        integration: { id: string; publicId: string };
      };

      await fetch(`${apiUrl}/api/v1/portfolio/integrations/${integration.id}/publish`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({ projectId: project.id }),
      });

      const pubRes = await fetch(
        `${apiUrl}/public/v1/portfolio/${integration.publicId}/projects`,
      );
      const pubText = await pubRes.text();
      expect(pubText).not.toContain('secret_key_e2e_1');
      expect(JSON.parse(pubText).cards).toHaveLength(1);

      await fetch(`${apiUrl}/api/v1/portfolio/integrations/${integration.id}/hide`, {
        method: 'POST',
        headers: headers1,
        body: JSON.stringify({ projectId: project.id }),
      });
      const afterHide = await fetch(
        `${apiUrl}/public/v1/portfolio/${integration.publicId}/projects`,
      );
      expect((await afterHide.json()).cards).toHaveLength(0);

      // 14. Another user cannot access User 1's private records
      const user2 = await signIn(apiUrl, 'e2e-sub-2', 'e2e2@example.com', 'User Two');
      const crossProject = await fetch(`${apiUrl}/api/v1/projects/${project.id}`, {
        headers: { Cookie: user2.cookie },
      });
      expect(crossProject.status).toBe(404);
      const crossWs = await fetch(`${apiUrl}/api/v1/workspaces/${user1.defaultWorkspaceId}`, {
        headers: { Cookie: user2.cookie },
      });
      expect(crossWs.status).toBe(403);
    });
  }, 30000);
});
