'use client';

import {
  DEVELOPMENT_STATUSES,
  PUBLICATION_STATUSES,
  type PaginatedResponse,
} from '@devvault/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, List, Plus } from 'lucide-react';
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

interface ProjectListItem {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  category: string;
  devStatus: string;
  pubStatus: string;
  archivedAt: string | null;
  tags: string[];
  updatedAt: string;
}

export default function ProjectsPage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [devStatus, setDevStatus] = useState('');
  const [pubStatus, setPubStatus] = useState('');
  const [archived, setArchived] = useState<'exclude' | 'only' | 'all'>('exclude');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'createdAt' | 'name'>('updatedAt');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const queryParams = new URLSearchParams({
    page: String(page),
    pageSize: '12',
    archived,
    sortBy,
    sortOrder: sortBy === 'name' ? 'asc' : 'desc',
    ...(search ? { search } : {}),
    ...(devStatus ? { devStatus } : {}),
    ...(pubStatus ? { pubStatus } : {}),
  });

  const projectsQuery = useQuery({
    queryKey: ['projects', 'list', queryParams.toString()],
    queryFn: () => apiFetch<PaginatedResponse<ProjectListItem>>(`/api/v1/projects?${queryParams}`),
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
      pushToast('Project created', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const items = projectsQuery.data?.items ?? [];
  const pagination = projectsQuery.data?.pagination;

  return (
    <WorkspaceShell
      searchValue={search}
      onSearchChange={(val) => {
        setSearch(val);
        setPage(1);
      }}
      onCreateProject={session?.user ? () => setCreateOpen(true) : undefined}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-medium tracking-tight">Projects</h1>
            <p className="text-sm text-muted-foreground">
              {pagination ? `${pagination.total} projects in your workspace` : 'All projects'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-full border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`rounded-full p-2 ${
                  viewMode === 'grid' ? 'bg-primary-soft text-primary-soft-foreground' : 'text-muted-foreground'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`rounded-full p-2 ${
                  viewMode === 'list' ? 'bg-primary-soft text-primary-soft-foreground' : 'text-muted-foreground'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm"
            >
              <Plus className="h-4 w-4" />
              New project
            </button>
          </div>
        </div>

        {/* Google-style Filter Chips Bar */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border bg-card p-3">
          <select
            value={devStatus}
            onChange={(e) => {
              setDevStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by development status"
            className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium focus:border-primary focus:outline-none"
          >
            <option value="">All dev statuses</option>
            {DEVELOPMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>

          <select
            value={pubStatus}
            onChange={(e) => {
              setPubStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by publication status"
            className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium focus:border-primary focus:outline-none"
          >
            <option value="">All publication states</option>
            {PUBLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={archived}
            onChange={(e) => {
              setArchived(e.target.value as 'exclude' | 'only' | 'all');
              setPage(1);
            }}
            aria-label="Archive filter"
            className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium focus:border-primary focus:outline-none"
          >
            <option value="exclude">Active only</option>
            <option value="only">Archived only</option>
            <option value="all">Include archived</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'createdAt' | 'name')}
            aria-label="Sort projects"
            className="ml-auto rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium focus:border-primary focus:outline-none"
          >
            <option value="updatedAt">Recently updated</option>
            <option value="createdAt">Recently created</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>

        {projectsQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-44 animate-pulse rounded-2xl border border-border bg-card" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <p className="text-sm font-medium">No matching projects found</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Adjust your search filters or create a new project.
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((project) => (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-google transition hover:border-primary/40 hover:shadow-google-lg"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-medium group-hover:text-primary">{project.name}</h2>
                    {project.archivedAt && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                        Archived
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {project.shortDescription || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    <DevStatusBadge status={project.devStatus} />
                    <PubStatusBadge status={project.pubStatus} />
                  </div>
                  {project.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {project.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-google">
            <div className="divide-y divide-border">
              {items.map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{project.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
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
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-full border border-border px-4 py-1.5 text-xs font-medium disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs text-muted-foreground">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-full border border-border px-4 py-1.5 text-xs font-medium disabled:opacity-40"
            >
              Next
            </button>
          </div>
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
