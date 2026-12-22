import crypto from 'node:crypto';
import { createTestDatabase } from '@devvault/database/testing';
import type { GitHubAppClient, GitHubRepoSummary } from '@devvault/github';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadEnv } from '../../apps/api/src/config/env.js';
import type { GoogleOidcService } from '../../apps/api/src/modules/auth/google-oidc.js';
import { withTestServer } from '../helpers/http.js';

describe('Phase 6: GitHub App Integration, Draft Import, Override Lock & Webhooks', () => {
  let dbHandle: Awaited<ReturnType<typeof createTestDatabase>>;
  let app: ReturnType<typeof createApp>;
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;
  const TEST_CLIENT_ID = 'test-client.apps.googleusercontent.com';
  const WEBHOOK_SECRET = 'gh_webhook_test_secret_xyz';

  let mockRepos: GitHubRepoSummary[] = [
    {
      githubRepoId: 9001,
      ownerLogin: 'dev-user',
      name: 'cloud-monitor',
      fullName: 'dev-user/cloud-monitor',
      htmlUrl: 'https://github.com/dev-user/cloud-monitor',
      visibility: 'private',
      defaultBranch: 'main',
      description: 'Original GitHub description',
      isArchived: false,
    },
  ];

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

    const mockGitHubClient: GitHubAppClient = {
      listInstallationRepositories: async () => mockRepos,
      fetchRepositorySnapshot: async () => ({
        readmeText: '# Cloud Monitor\n\nTelemetry service.',
        files: {
          'package.json': JSON.stringify({
            dependencies: { express: '^4.21.0', zod: '^3.24.0' },
          }),
        },
      }),
    };

    app = createApp(
      loadEnv({
        NODE_ENV: 'test',
        GOOGLE_CLIENT_ID: TEST_CLIENT_ID,
        GITHUB_WEBHOOK_SECRET: WEBHOOK_SECRET,
      }),
      {
        db: dbHandle.db,
        googleOidc: testOidc,
        githubClient: mockGitHubClient,
      },
    );
  });

  afterAll(async () => {
    await dbHandle.close();
  });

  it('imports draft projects, prevents duplicate imports, respects manual overrides, and verifies webhooks', async () => {
    await withTestServer(app, async (baseUrl) => {
      const idToken = await new SignJWT({
        email: 'p6@example.com',
        name: 'Phase 6 User',
        email_verified: true,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setIssuer('https://accounts.google.com')
        .setAudience(TEST_CLIENT_ID)
        .setSubject('sub-p6')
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

      // 1. Link installation & refresh repos
      const linkRes = await fetch(`${baseUrl}/api/v1/github/installations/link`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ installationId: 777, accountLogin: 'dev-user' }),
      });
      expect(linkRes.status).toBe(201);

      const reposRes = await fetch(`${baseUrl}/api/v1/github/repositories?refresh=true`, {
        headers: { Cookie: cookie },
      });
      expect(reposRes.status).toBe(200);
      const { repositories } = (await reposRes.json()) as {
        repositories: Array<{ id: string; fullName: string }>;
      };
      expect(repositories).toHaveLength(1);
      const repoRecordId = repositories[0]!.id;

      // 2. Import selected repo -> creates Draft project with detected stack
      const imp1 = await fetch(`${baseUrl}/api/v1/github/import`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ repositoryIds: [repoRecordId] }),
      });
      expect(imp1.status).toBe(201);
      const imp1Body = (await imp1.json()) as {
        imported: Array<{ projectId: string; skipped: boolean }>;
      };
      expect(imp1Body.imported[0]?.skipped).toBe(false);
      const projectId = imp1Body.imported[0]!.projectId;

      const projDetail = await fetch(`${baseUrl}/api/v1/projects/${projectId}`, {
        headers: { Cookie: cookie },
      });
      const { project } = (await projDetail.json()) as {
        project: {
          pubStatus: string;
          importSource: string;
          technologies: Array<{ name: string }>;
        };
      };
      expect(project.pubStatus).toBe('draft');
      expect(project.importSource).toBe('github');
      expect(project.technologies.map((t) => t.name)).toContain('Express');

      // 3. Duplicate import skipped
      const imp2 = await fetch(`${baseUrl}/api/v1/github/import`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ repositoryIds: [repoRecordId] }),
      });
      const imp2Body = (await imp2.json()) as {
        imported: Array<{ skipped: boolean }>;
      };
      expect(imp2Body.imported[0]?.skipped).toBe(true);

      // 4. User manually edits shortDescription; sync must NOT overwrite it
      await fetch(`${baseUrl}/api/v1/projects/${projectId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ shortDescription: 'Custom user-written summary' }),
      });

      mockRepos = [
        {
          ...mockRepos[0]!,
          description: 'Changed upstream on GitHub',
        },
      ];

      // 5. Invalid webhook signature rejected
      const badWebhook = await fetch(`${baseUrl}/api/v1/github/webhooks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-GitHub-Delivery': 'deliv-1',
          'X-GitHub-Event': 'push',
          'X-Hub-Signature-256': 'sha256=invalid',
        },
        body: JSON.stringify({ installation: { id: 777 }, repository: { id: 9001 } }),
      });
      expect(badWebhook.status).toBe(401);

      // 6. Valid webhook triggers sync + idempotent replay
      const webhookPayload = JSON.stringify({
        action: 'synchronize',
        installation: { id: 777 },
        repository: { id: 9001 },
      });
      const sig = crypto.createHmac('sha256', WEBHOOK_SECRET).update(webhookPayload).digest('hex');

      const goodWebhook = await fetch(`${baseUrl}/api/v1/github/webhooks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-GitHub-Delivery': 'deliv-1',
          'X-GitHub-Event': 'push',
          'X-Hub-Signature-256': `sha256=${sig}`,
        },
        body: webhookPayload,
      });
      expect(goodWebhook.status).toBe(202);
      expect((await goodWebhook.json()).duplicate).toBe(false);

      const replayWebhook = await fetch(`${baseUrl}/api/v1/github/webhooks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-GitHub-Delivery': 'deliv-1',
          'X-GitHub-Event': 'push',
          'X-Hub-Signature-256': `sha256=${sig}`,
        },
        body: webhookPayload,
      });
      expect(replayWebhook.status).toBe(202);
      expect((await replayWebhook.json()).duplicate).toBe(true);

      // Verify manual override preserved!
      const afterSyncDetail = await fetch(`${baseUrl}/api/v1/projects/${projectId}`, {
        headers: { Cookie: cookie },
      });
      const afterSync = (await afterSyncDetail.json()) as {
        project: { shortDescription: string };
      };
      expect(afterSync.project.shortDescription).toBe('Custom user-written summary');

      // 7. Upstream repo deletion preserves DevVault project
      mockRepos = [];
      const syncMissing = await fetch(`${baseUrl}/api/v1/github/sync`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ repositoryRecordId: repoRecordId }),
      });
      expect(syncMissing.status).toBe(200);
      expect((await syncMissing.json()).status).toBe('archived_upstream');

      const stillExists = await fetch(`${baseUrl}/api/v1/projects/${projectId}`, {
        headers: { Cookie: cookie },
      });
      expect(stillExists.status).toBe(200);
    });
  });
});
