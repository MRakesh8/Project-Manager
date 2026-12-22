'use client';

import type { DevelopmentStatus, PublicationStatus } from '@devvault/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowLeft,
  Copy,
  Edit3,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { DocumentationPanel } from '@/components/projects/documentation-panel';
import {
  InfrastructurePanel,
  type InfrastructureItem,
} from '@/components/projects/infrastructure-panel';
import {
  IntegrationsPanel,
  type IntegrationItem,
} from '@/components/projects/integrations-panel';
import {
  ProjectFormModal,
  type ProjectFormSubmitData,
} from '@/components/projects/project-form-modal';
import { DevStatusBadge, PubStatusBadge } from '@/components/projects/status-badges';
import {
  TechnologiesPanel,
  type TechnologyItem,
} from '@/components/projects/technologies-panel';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

interface ProjectDetail {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  detailedDescription: string;
  category: string;
  logoUrl: string | null;
  devStatus: DevelopmentStatus;
  pubStatus: PublicationStatus;
  importSource: string;
  githubRepoRecordId: string | null;
  archivedAt: string | null;
  tags: string[];
  technologies: TechnologyItem[];
  integrations: IntegrationItem[];
  infrastructure: InfrastructureItem[];
  links: Array<{ id: string; label: string; url: string; linkType: string }>;
  notes: Array<{ id: string; title: string; contentMarkdown: string; updatedAt: string }>;
  createdAt: string;
  updatedAt: string;
}

type DetailTab =
  | 'overview'
  | 'technologies'
  | 'integrations'
  | 'infrastructure'
  | 'documentation'
  | 'github'
  | 'portfolio';

export default function ProjectDetailPage() {
  const params = useParams<{ projectId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const projectQuery = useQuery({
    queryKey: ['projects', 'detail', params.projectId],
    queryFn: () => apiFetch<{ project: ProjectDetail }>(`/api/v1/projects/${params.projectId}`),
  });

  const portfolioQuery = useQuery({
    queryKey: ['portfolio', 'integrations'],
    queryFn: () =>
      apiFetch<{ integrations: Array<{ id: string; name: string }> }>(
        '/api/v1/portfolio/integrations',
      ),
    retry: false,
  });

  const updateProject = useMutation({
    mutationFn: (payload: ProjectFormSubmitData) =>
      apiFetch(`/api/v1/projects/${params.projectId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      setEditOpen(false);
      pushToast('Project updated', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const toggleArchive = useMutation({
    mutationFn: (archived: boolean) =>
      apiFetch(`/api/v1/projects/${params.projectId}/${archived ? 'restore' : 'archive'}`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast('Archive status updated', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const duplicateProject = useMutation({
    mutationFn: () =>
      apiFetch<{ project: { id: string } }>(`/api/v1/projects/${params.projectId}/duplicate`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast('Project duplicated as draft', 'success');
      router.push(`/projects/${res.project.id}`);
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const deleteProject = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/projects/${params.projectId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast('Project deleted', 'success');
      router.push('/projects');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const project = projectQuery.data?.project;

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to projects
        </Link>

        {projectQuery.isLoading ? (
          <div className="h-64 animate-pulse rounded-2xl border border-border bg-card" />
        ) : !project ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <p className="text-sm font-medium">Project not found</p>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-border bg-card p-6 shadow-google">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl font-medium">{project.name}</h1>
                    <DevStatusBadge status={project.devStatus} />
                    <PubStatusBadge status={project.pubStatus} />
                    {project.archivedAt && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        Archived
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {project.shortDescription || project.category}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateProject.mutate()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleArchive.mutate(Boolean(project.archivedAt))}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    {project.archivedAt ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive className="h-3.5 w-3.5" />
                        Archive
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-red-200 px-3.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              {/* Google Material Underline Tabs (conditional tabs only when connected/enabled) */}
              <div className="mt-6 flex gap-6 overflow-x-auto border-b border-border">
                {(
                  [
                    ['overview', 'Overview'],
                    ['technologies', `Technologies (${project.technologies.length})`],
                    ['integrations', `APIs & Integrations (${project.integrations.length})`],
                    ['infrastructure', `Infrastructure (${project.infrastructure.length})`],
                    ['documentation', `Notes & Links (${project.notes.length + project.links.length})`],
                    ...(project.importSource === 'github' || project.githubRepoRecordId
                      ? ([['github', 'GitHub Sync']] as const)
                      : []),
                    ...((portfolioQuery.data?.integrations.length ?? 0) > 0
                      ? ([['portfolio', 'Portfolio Publishing']] as const)
                      : []),
                  ] as ReadonlyArray<readonly [DetailTab, string]>
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className={`whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition ${
                      activeTab === tabKey
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mt-6">
                {activeTab === 'overview' && (
                  <div className="space-y-4">
                    <div>
                      <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        Detailed overview
                      </h2>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                        {project.detailedDescription || 'No detailed description added yet.'}
                      </p>
                    </div>
                    {project.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2">
                        {project.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'technologies' && (
                  <TechnologiesPanel projectId={project.id} items={project.technologies} />
                )}

                {activeTab === 'integrations' && (
                  <IntegrationsPanel projectId={project.id} items={project.integrations} />
                )}

                {activeTab === 'infrastructure' && (
                  <InfrastructurePanel projectId={project.id} items={project.infrastructure} />
                )}

                {activeTab === 'documentation' && (
                  <DocumentationPanel
                    projectId={project.id}
                    notes={project.notes}
                    links={project.links}
                  />
                )}

                {activeTab === 'github' && (
                  <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs">
                    <p className="font-medium">Connected via GitHub App</p>
                    <p className="mt-1 text-muted-foreground">
                      Manage repository sync jobs and manual override protection in{' '}
                      <Link href="/github" className="text-primary hover:underline">
                        GitHub Intelligence
                      </Link>
                      .
                    </p>
                  </div>
                )}

                {activeTab === 'portfolio' && (
                  <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs">
                    <p className="font-medium">Portfolio Adapter Publishing</p>
                    <p className="mt-1 text-muted-foreground">
                      Publish, hide, or reorder this project across your connected portfolios in{' '}
                      <Link href="/portfolio" className="text-primary hover:underline">
                        Portfolio Adapters
                      </Link>
                      .
                    </p>
                  </div>
                )}
              </div>
            </div>

            <ProjectFormModal
              open={editOpen}
              mode="edit"
              initialValues={project}
              submitting={updateProject.isPending}
              onClose={() => setEditOpen(false)}
              onSubmit={async (values) => {
                await updateProject.mutateAsync(values);
              }}
            />

            <ConfirmDialog
              open={deleteConfirmOpen}
              title={`Delete "${project.name}"?`}
              description="This permanently deletes the project and all associated technologies, integrations, infrastructure records, and notes. This action cannot be undone."
              confirmLabel="Delete permanently"
              destructive
              loading={deleteProject.isPending}
              onCancel={() => setDeleteConfirmOpen(false)}
              onConfirm={() => deleteProject.mutate()}
            />
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
