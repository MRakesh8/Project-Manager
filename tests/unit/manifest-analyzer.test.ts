import { describe, expect, it } from 'vitest';
import {
  analyzeRepositoryContents,
  verifyGitHubWebhookSignature,
} from '@devvault/github';
import crypto from 'node:crypto';

describe('GitHub safe manifest analysis & webhook signature verification', () => {
  it('detects technologies only when manifest evidence exists', () => {
    const result = analyzeRepositoryContents({
      readmeText: '# My App\n\n<script>alert(1)</script>A fast developer dashboard.',
      files: {
        'package.json': JSON.stringify({
          packageManager: 'pnpm@11.5.2',
          dependencies: {
            next: '^15.1.3',
            react: '^19.0.0',
            'drizzle-orm': '^0.38.3',
          },
          devDependencies: {
            typescript: '^5.7.2',
          },
        }),
        Dockerfile: 'FROM node:22-alpine',
      },
    });

    const names = result.technologies.map((t) => t.name);
    expect(names).toContain('Next.js');
    expect(names).toContain('React');
    expect(names).toContain('Drizzle ORM');
    expect(names).toContain('TypeScript');
    expect(names).toContain('Docker');
    expect(result.packageManagers).toContain('pnpm');
    expect(result.hasContainerization).toBe(true);
    expect(result.summaryFromReadme).not.toContain('<script>');
    expect(result.summaryFromReadme).toContain('A fast developer dashboard.');
  });

  it('verifies HMAC-SHA256 webhook signatures using timing-safe comparison', () => {
    const secret = 'webhook_test_secret_123';
    const rawBody = Buffer.from(JSON.stringify({ action: 'push', repository: { id: 42 } }));
    const digest = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    expect(
      verifyGitHubWebhookSignature({
        rawBody,
        signatureHeader: `sha256=${digest}`,
        secret,
      }),
    ).toBe(true);

    expect(
      verifyGitHubWebhookSignature({
        rawBody,
        signatureHeader: 'sha256=0000',
        secret,
      }),
    ).toBe(false);
  });
});
