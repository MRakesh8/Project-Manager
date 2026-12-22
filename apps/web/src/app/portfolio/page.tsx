'use client';

import type { PaginatedResponse } from '@devvault/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Eye, EyeOff, Globe, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { useToast } from '@/components/ui/toast';
import { useSession } from '@/hooks/use-session';
import { API_BASE_URL, apiFetch } from '@/lib/api-client';

interface PortfolioIntegrationItem {
  id: string;
  publicId: string;
  name: string;
  adapterKey: string;
  siteUrl: string;
  isEnabled: boolean;
  verifications: Array<{
    id: string;
    domain: string;
    method: string;
    verificationToken: string;
    status: string;
    failureReason: string | null;
  }>;
  publications: Array<{
    id: string;
    projectId: string;
    isPublished: boolean;
    displayOrder: number;
  }>;
}

export default function PortfolioPage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [name, setName] = useState('');
  const [adapterKey, setAdapterKey] = useState('rakesh-static-portfolio');
  const [siteUrl, setSiteUrl] = useState('');

  const adaptersQuery = useQuery({
    queryKey: ['portfolio', 'adapters'],
    queryFn: () =>
      apiFetch<{ adapters: Array<{ key: string; name: string; description: string }> }>(
        '/api/v1/portfolio/adapters',
      ),
    enabled: Boolean(session?.user),
  });

  const integrationsQuery = useQuery({
    queryKey: ['portfolio', 'integrations'],
    queryFn: () =>
      apiFetch<{ integrations: PortfolioIntegrationItem[] }>('/api/v1/portfolio/integrations'),
    enabled: Boolean(session?.user),
  });

  const projectsQuery = useQuery({
    queryKey: ['projects', 'for-portfolio'],
    queryFn: () =>
      apiFetch<PaginatedResponse<{ id: string; name: string; pubStatus: string }>>(
        '/api/v1/projects?page=1&pageSize=50',
      ),
    enabled: Boolean(session?.user),
  });

  const createIntegration = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/portfolio/integrations', {
        method: 'POST',
        body: JSON.stringify({ name, adapterKey, siteUrl }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      setName('');
      setSiteUrl('');
      pushToast('Portfolio adapter connection created', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const verifyDomain = useMutation({
    mutationFn: (payload: {
      portfolioIntegrationId: string;
      domain: string;
      method: 'file' | 'meta_tag';
    }) =>
      apiFetch('/api/v1/portfolio/verify-domain', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      pushToast('Domain verification check completed', 'info');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const togglePublish = useMutation({
    mutationFn: (payload: {
      integrationId: string;
      projectId: string;
      action: 'publish' | 'hide';
    }) =>
      apiFetch(`/api/v1/portfolio/integrations/${payload.integrationId}/${payload.action}`, {
        method: 'POST',
        body: JSON.stringify({ projectId: payload.projectId }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast('Portfolio publication updated', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const integrations = integrationsQuery.data?.integrations ?? [];
  const projects = projectsQuery.data?.items ?? [];

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Portfolio Adapters</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Optionally expose approved public project fields to your external portfolio without
            changing its layout or exposing private workspace data.
          </p>
        </div>

        {/* Connect New Portfolio Adapter */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createIntegration.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-border bg-card p-6 shadow-google sm:grid-cols-3"
        >
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Connection name (e.g., Personal Portfolio)"
            className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <select
            value={adapterKey}
            onChange={(e) => setAdapterKey(e.target.value)}
            className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs focus:border-primary focus:outline-none"
          >
            {(adaptersQuery.data?.adapters ?? []).map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              required
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="https://your-portfolio.vercel.app"
              className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2 text-xs focus:border-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={createIntegration.isPending}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>

        {/* Connected Portfolios */}
        {integrations.map((integration) => {
          const ver = integration.verifications[0];
          const feedUrl = `${API_BASE_URL}/public/v1/portfolio/${integration.publicId}/projects`;
          return (
            <div
              key={integration.id}
              className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-google"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-primary" />
                    <h2 className="text-lg font-medium">{integration.name}</h2>
                    <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-medium text-primary-soft-foreground">
                      {integration.adapterKey}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{integration.siteUrl}</p>
                </div>

                <a
                  href={feedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-primary hover:bg-muted"
                >
                  Open public JSON feed <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              {/* Domain Ownership Verification */}
              {ver && (
                <div className="rounded-xl border border-border bg-muted/40 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      Domain verification ({ver.domain}):
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          ver.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ver.status}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          verifyDomain.mutate({
                            portfolioIntegrationId: integration.id,
                            domain: ver.domain,
                            method: 'file',
                          })
                        }
                        className="rounded-full border border-border bg-card px-3 py-1 hover:bg-muted"
                      >
                        Verify file
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          verifyDomain.mutate({
                            portfolioIntegrationId: integration.id,
                            domain: ver.domain,
                            method: 'meta_tag',
                          })
                        }
                        className="rounded-full border border-border bg-card px-3 py-1 hover:bg-muted"
                      >
                        Verify meta tag
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                    Token: {ver.verificationToken}
                  </p>
                  {ver.failureReason && (
                    <p className="mt-1 text-red-600">{ver.failureReason}</p>
                  )}
                </div>
              )}

              {/* Project Publishing Controls */}
              <div>
                <h3 className="text-sm font-medium">Publish workspace projects</h3>
                <div className="mt-3 divide-y divide-border rounded-xl border border-border">
                  {projects.length === 0 ? (
                    <p className="p-4 text-xs text-muted-foreground">No projects available.</p>
                  ) : (
                    projects.map((proj) => {
                      const pub = integration.publications.find((p) => p.projectId === proj.id);
                      const isPublished = Boolean(pub?.isPublished && proj.pubStatus === 'published');
                      return (
                        <div
                          key={proj.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{proj.name}</span>
                            {isPublished ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" /> Published
                              </span>
                            ) : (
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                                {proj.pubStatus}
                              </span>
                            )}
                          </div>
                          {isPublished ? (
                            <button
                              type="button"
                              onClick={() =>
                                togglePublish.mutate({
                                  integrationId: integration.id,
                                  projectId: proj.id,
                                  action: 'hide',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 hover:bg-muted"
                            >
                              <EyeOff className="h-3 w-3" /> Hide
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                togglePublish.mutate({
                                  integrationId: integration.id,
                                  projectId: proj.id,
                                  action: 'publish',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 font-medium text-primary-foreground"
                            >
                              <Eye className="h-3 w-3" /> Publish
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </WorkspaceShell>
  );
}
