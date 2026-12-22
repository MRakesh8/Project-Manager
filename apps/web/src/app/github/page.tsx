'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, GitBranch, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { useToast } from '@/components/ui/toast';
import { useSession } from '@/hooks/use-session';
import { apiFetch } from '@/lib/api-client';

interface GitHubInstallResponse {
  installUrl: string | null;
  installations: Array<{
    id: string;
    installationId: number;
    accountLogin: string;
    accountType: string;
  }>;
}

interface GitHubRepoItem {
  id: string;
  fullName: string;
  ownerLogin: string;
  name: string;
  htmlUrl: string;
  visibility: string;
  defaultBranch: string;
  description: string;
  isArchived: boolean;
  syncStatus: string;
  lastSyncedAt: string | null;
}

export default function GitHubPage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [installationIdInput, setInstallationIdInput] = useState('');
  const [accountLoginInput, setAccountLoginInput] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const installQuery = useQuery({
    queryKey: ['github', 'install'],
    queryFn: () => apiFetch<GitHubInstallResponse>('/api/v1/github/install'),
    enabled: Boolean(session?.user),
  });

  const reposQuery = useQuery({
    queryKey: ['github', 'repositories'],
    queryFn: () => apiFetch<{ repositories: GitHubRepoItem[] }>('/api/v1/github/repositories'),
    enabled: Boolean(session?.user),
  });

  const linkInstallation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/github/installations/link', {
        method: 'POST',
        body: JSON.stringify({
          installationId: Number(installationIdInput),
          accountLogin: accountLoginInput,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
      setInstallationIdInput('');
      setAccountLoginInput('');
      pushToast('GitHub App installation linked', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const refreshRepos = useMutation({
    mutationFn: () =>
      apiFetch<{ repositories: GitHubRepoItem[] }>('/api/v1/github/repositories?refresh=true'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['github', 'repositories'] });
      pushToast('Repositories refreshed from GitHub', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const importSelected = useMutation({
    mutationFn: (importAll: boolean) =>
      apiFetch<{ imported: Array<{ projectId: string; skipped: boolean }> }>(
        '/api/v1/github/import',
        {
          method: 'POST',
          body: JSON.stringify(
            importAll ? { importAll: true } : { repositoryIds: selectedIds, importAll: false },
          ),
        },
      ),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['github'] });
      setSelectedIds([]);
      const createdCount = res.imported.filter((i) => !i.skipped).length;
      pushToast(`Imported ${createdCount} draft project(s)`, 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const syncRepo = useMutation({
    mutationFn: (repositoryRecordId: string) =>
      apiFetch('/api/v1/github/sync', {
        method: 'POST',
        body: JSON.stringify({ repositoryRecordId }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast('Repository synchronized safely', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const repos = reposQuery.data?.repositories ?? [];
  const installations = installQuery.data?.installations ?? [];

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-medium tracking-tight">GitHub Intelligence</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Optional least-privilege GitHub App connection for safe repository discovery and
              draft generation.
            </p>
          </div>
          {installQuery.data?.installUrl && (
            <a
              href={installQuery.data.installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-sm"
            >
              <GitBranch className="h-4 w-4" />
              Install GitHub App
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Link Installation Card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-google">
          <h2 className="text-base font-medium">Connected installations ({installations.length})</h2>
          {installations.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {installations.map((inst) => (
                <span
                  key={inst.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3.5 py-1 text-xs font-medium text-primary-soft-foreground"
                >
                  <Check className="h-3.5 w-3.5" />
                  {inst.accountLogin} (#{inst.installationId})
                </span>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              linkInstallation.mutate();
            }}
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <div>
              <label className="block text-xs text-muted-foreground">Installation ID</label>
              <input
                required
                type="number"
                value={installationIdInput}
                onChange={(e) => setInstallationIdInput(e.target.value)}
                placeholder="12345678"
                className="mt-1 rounded-xl border border-border bg-background px-3.5 py-2 text-xs focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground">GitHub Account / Org</label>
              <input
                required
                value={accountLoginInput}
                onChange={(e) => setAccountLoginInput(e.target.value)}
                placeholder="your-github-username"
                className="mt-1 rounded-xl border border-border bg-background px-3.5 py-2 text-xs focus:border-primary focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={linkInstallation.isPending}
              className="rounded-full border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-muted"
            >
              Link installation
            </button>
          </form>
        </div>

        {/* Discovered Repositories */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-google">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-medium">Authorized repositories ({repos.length})</h2>
              <p className="text-xs text-muted-foreground">
                Imported repositories always start in Draft status and preserve manual edits.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => refreshRepos.mutate()}
                disabled={refreshRepos.isPending || installations.length === 0}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh list
              </button>
              <button
                type="button"
                onClick={() => importSelected.mutate(false)}
                disabled={selectedIds.length === 0 || importSelected.isPending}
                className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
              >
                Import selected ({selectedIds.length})
              </button>
            </div>
          </div>

          {repos.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No repositories discovered yet. Link a GitHub App installation and click Refresh
              list.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-border">
              {repos.map((repo) => (
                <div key={repo.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(repo.id)}
                      onChange={() => toggleSelect(repo.id)}
                      className="mt-1 rounded border-border"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{repo.fullName}</span>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {repo.visibility}
                        </span>
                        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {repo.defaultBranch}
                        </span>
                        {repo.isArchived && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                            Archived on GitHub
                          </span>
                        )}
                      </div>
                      {repo.description && (
                        <p className="mt-0.5 text-xs text-muted-foreground">{repo.description}</p>
                      )}
                    </div>
                  </label>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">{repo.syncStatus}</span>
                    <button
                      type="button"
                      onClick={() => syncRepo.mutate(repo.id)}
                      className="rounded-full border border-border px-3 py-1 text-xs hover:bg-muted"
                    >
                      Sync
                    </button>
                    <Link
                      href={repo.htmlUrl}
                      target="_blank"
                      className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
