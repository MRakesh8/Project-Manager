'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  FolderKanban,
  GitBranch,
  Globe,
  Layers,
  Plus,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import {
  ProjectFormModal,
  type ProjectFormSubmitData,
} from '@/components/projects/project-form-modal';
import { DevStatusBadge, PubStatusBadge } from '@/components/projects/status-badges';
import { useToast } from '@/components/ui/toast';
import { useSession } from '@/hooks/use-session';
import { apiFetch } from '@/lib/api-client';

interface DashboardSummary {
  totals: {
    totalProjects: number;
    publishedProjects: number;
    draftProjects: number;
    hiddenProjects: number;
    archivedProjects: number;
    byDevStatus: Record<string, number>;
  };
  recentProjects: Array<{
    id: string;
    name: string;
    slug: string;
    shortDescription: string;
    category: string;
    devStatus: string;
    pubStatus: string;
    updatedAt: string;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    resourceType: string;
    resourceId: string;
    createdAt: string;
  }>;
}

export default function DashboardPage() {
  const { data: session, isLoading: sessionLoading, isError: sessionError } = useSession();
  const [createOpen, setCreateOpen] = useState(false);
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const summaryQuery = useQuery({
    queryKey: ['projects', 'summary'],
    queryFn: () => apiFetch<DashboardSummary>('/api/v1/projects/summary'),
    enabled: Boolean(session?.user),
  });

  const createProject = useMutation({
    mutationFn: (payload: ProjectFormSubmitData) =>
      apiFetch('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      setCreateOpen(false);
      pushToast('Project created in your workspace', 'success');
    },
    onError: (err: Error) => {
      pushToast(err.message, 'error');
    },
  });

  return (
    <WorkspaceShell onCreateProject={session?.user ? () => setCreateOpen(true) : undefined}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-medium tracking-tight">Workspace overview</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage projects, tech stacks, infrastructure, and optional integrations from one place.
            </p>
          </div>
          {session?.user && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              Create project
            </button>
          )}
        </div>

        {sessionLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 animate-pulse rounded-2xl border border-border bg-card" />
            ))}
          </div>
        ) : sessionError || !session?.user ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-google">
            <h2 className="text-lg font-medium">Sign in to view your workspace</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Your DevVault workspace is tenant-isolated. Authenticate with Google to create and
              manage your software projects.
            </p>
            <Link
              href="/login"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground"
            >
              Sign in with Google
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-google">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Active projects</span>
                  <FolderKanban className="h-4 w-4 text-primary" />
                </div>
                <p className="mt-3 text-3xl font-semibold">
                  {summaryQuery.data?.totals.totalProjects ?? 0}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summaryQuery.data?.totals.archivedProjects ?? 0} archived
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 shadow-google">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>In development</span>
                  <Layers className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-3 text-3xl font-semibold">
                  {summaryQuery.data?.totals.byDevStatus?.in_development ?? 0}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summaryQuery.data?.totals.byDevStatus?.completed ?? 0} completed
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 shadow-google">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Published</span>
                  <Globe className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-3 text-3xl font-semibold">
                  {summaryQuery.data?.totals.publishedProjects ?? 0}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summaryQuery.data?.totals.draftProjects ?? 0} drafts
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 shadow-google">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>GitHub Intelligence</span>
                  <GitBranch className="h-4 w-4 text-muted-foreground" />
                </div>
                <p className="mt-3 text-sm font-medium">Optional connection</p>
                <Link
                  href="/github"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Configure GitHub App
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>

            {/* Recently updated projects & Activity */}
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-border bg-card p-6 shadow-google lg:col-span-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-medium">Recently updated projects</h2>
                  <Link href="/projects" className="text-xs font-medium text-primary hover:underline">
                    View all
                  </Link>
                </div>

                {summaryQuery.data?.recentProjects.length ? (
                  <div className="mt-4 divide-y divide-border">
                    {summaryQuery.data.recentProjects.map((project) => (
                      <Link
                        key={project.id}
                        href={`/projects/${project.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 py-3.5 transition hover:bg-muted/40"
                      >
                        <div>
                          <p className="text-sm font-medium">{project.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {project.shortDescription || project.category}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <DevStatusBadge status={project.devStatus} />
                          <PubStatusBadge status={project.pubStatus} />
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="mt-6 rounded-xl border border-dashed border-border p-6 text-center">
                    <p className="text-sm text-muted-foreground">
                      No projects yet. Create your first project or import one from GitHub.
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-google">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-medium">Recent activity</h2>
                </div>
                {summaryQuery.data?.recentActivity.length ? (
                  <ul className="mt-4 space-y-3">
                    {summaryQuery.data.recentActivity.map((item) => (
                      <li key={item.id} className="border-l-2 border-primary/30 pl-3 text-xs">
                        <p className="font-medium text-foreground">{item.action}</p>
                        <p className="text-muted-foreground">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-xs text-muted-foreground">
                    Workspace audit events will appear here.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <ProjectFormModal
        open={createOpen}
        mode="create"
        submitting={createProject.isPending}
        onClose={() => setCreateOpen(false)}
        onSubmit={async (values) => {
          await createProject.mutateAsync(values);
        }}
      />
    </WorkspaceShell>
  );
}
