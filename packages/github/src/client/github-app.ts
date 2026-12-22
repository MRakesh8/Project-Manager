import crypto from 'node:crypto';
import type { RepositoryAnalysisInput } from '../analysis/manifest-analyzer.js';

export interface GitHubRepoSummary {
  githubRepoId: number;
  ownerLogin: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  visibility: 'public' | 'private' | 'internal';
  defaultBranch: string;
  description: string;
  isArchived: boolean;
}

export interface GitHubAppClient {
  listInstallationRepositories(installationId: number): Promise<GitHubRepoSummary[]>;
  fetchRepositorySnapshot(
    installationId: number,
    owner: string,
    repo: string,
  ): Promise<RepositoryAnalysisInput>;
}

const MANIFEST_PATHS = [
  'README.md',
  'package.json',
  'requirements.txt',
  'pyproject.toml',
  'go.mod',
  'Cargo.toml',
  'pom.xml',
  'build.gradle',
  'composer.json',
  'Dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
] as const;

function createAppJwt(appId: string, privateKeyPem: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iat: now - 60,
      exp: now + 540,
      iss: appId,
    }),
  ).toString('base64url');
  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .sign('RSA-SHA256', Buffer.from(signingInput), privateKeyPem.replace(/\\n/g, '\n'))
    .toString('base64url');
  return `${signingInput}.${signature}`;
}

export function createGitHubAppClient(config: {
  appId?: string;
  privateKey?: string;
}): GitHubAppClient {
  async function getInstallationToken(installationId: number): Promise<string> {
    if (!config.appId || !config.privateKey) {
      throw new Error('GITHUB_APP_ID and GITHUB_PRIVATE_KEY must be configured');
    }
    const jwt = createAppJwt(config.appId, config.privateKey);
    const res = await fetch(
      `https://api.github.com/app/installations/${installationId}/access_tokens`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${jwt}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'DevVault-GitHub-App',
        },
      },
    );
    if (!res.ok) {
      throw new Error(`GitHub installation token request failed (${res.status})`);
    }
    const data = (await res.json()) as { token: string };
    return data.token;
  }

  return {
    async listInstallationRepositories(installationId: number): Promise<GitHubRepoSummary[]> {
      const token = await getInstallationToken(installationId);
      const res = await fetch('https://api.github.com/installation/repositories?per_page=100', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'DevVault-GitHub-App',
        },
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch GitHub installation repositories (${res.status})`);
      }
      const data = (await res.json()) as {
        repositories: Array<{
          id: number;
          name: string;
          full_name: string;
          html_url: string;
          visibility?: string;
          private: boolean;
          default_branch: string;
          description: string | null;
          archived: boolean;
          owner: { login: string };
        }>;
      };

      return data.repositories.map((repo) => ({
        githubRepoId: repo.id,
        ownerLogin: repo.owner.login,
        name: repo.name,
        fullName: repo.full_name,
        htmlUrl: repo.html_url,
        visibility:
          repo.visibility === 'internal'
            ? 'internal'
            : repo.private
              ? 'private'
              : 'public',
        defaultBranch: repo.default_branch,
        description: repo.description ?? '',
        isArchived: Boolean(repo.archived),
      }));
    },

    async fetchRepositorySnapshot(
      installationId: number,
      owner: string,
      repo: string,
    ): Promise<RepositoryAnalysisInput> {
      const token = await getInstallationToken(installationId);
      const files: Record<string, string | undefined> = {};
      let readmeText: string | null = null;

      await Promise.all(
        MANIFEST_PATHS.map(async (filePath) => {
          const res = await fetch(
            `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/vnd.github+json',
                'User-Agent': 'DevVault-GitHub-App',
              },
            },
          );
          if (!res.ok) return;
          const json = (await res.json()) as { content?: string; encoding?: string; size?: number };
          if (json.size && json.size > 256 * 1024) return;
          if (json.content && json.encoding === 'base64') {
            const decoded = Buffer.from(json.content, 'base64').toString('utf8');
            if (filePath === 'README.md') {
              readmeText = decoded;
            } else {
              files[filePath] = decoded;
            }
          }
        }),
      );

      return { readmeText, files };
    },
  };
}
