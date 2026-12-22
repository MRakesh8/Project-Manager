'use client';

import { STANDARD_TECH_CATEGORIES } from '@devvault/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Lock, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

export interface IntegrationItem {
  id: string;
  name: string;
  category: string;
  provider: string | null;
  environmentLabel: string | null;
  version: string | null;
  websiteUrl: string | null;
  docsUrl: string | null;
  description: string;
  notes: string;
  hasSecretRef: boolean;
  sortOrder: number;
}

export function IntegrationsPanel({
  projectId,
  items,
}: {
  projectId: string;
  items: IntegrationItem[];
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IntegrationItem | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('External API');
  const [provider, setProvider] = useState('');
  const [environmentLabel, setEnvironmentLabel] = useState('production');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [docsUrl, setDocsUrl] = useState('');
  const [description, setDescription] = useState('');
  const [secretValue, setSecretValue] = useState('');

  const categoriesPresent = useMemo(
    () => Array.from(new Set(items.map((i) => i.category))),
    [items],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.provider ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter]);

  const addIntegration = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/projects/${projectId}/integrations`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          category,
          provider: provider || null,
          environmentLabel: environmentLabel || null,
          websiteUrl: websiteUrl || null,
          docsUrl: docsUrl || null,
          description,
          secretValue: secretValue || null,
          sortOrder: items.length,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      setName('');
      setProvider('');
      setWebsiteUrl('');
      setDocsUrl('');
      setDescription('');
      setSecretValue('');
      setShowForm(false);
      pushToast('Integration added securely', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const deleteIntegration = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/projects/${projectId}/integrations/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      setDeleteTarget(null);
      pushToast('Integration removed', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter APIs & integrations..."
              className="rounded-full border border-border bg-background py-1.5 pl-8 pr-3 text-xs focus:border-primary focus:outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
          >
            <option value="">All categories</option>
            {categoriesPresent.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground"
        >
          <Plus className="h-3.5 w-3.5" />
          Add integration
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addIntegration.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-border bg-muted/40 p-4 sm:grid-cols-2"
        >
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Integration name (e.g., Gemini API, Stripe)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <div>
            <input
              required
              list="integration-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category (standard or custom)"
              className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
            />
            <datalist id="integration-categories">
              {STANDARD_TECH_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>
          <input
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            placeholder="Provider (e.g., Google, Stripe, Cloudinary)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            value={environmentLabel}
            onChange={(e) => setEnvironmentLabel(e.target.value)}
            placeholder="Environment (production, staging, dev)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="Website URL (https://...)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            value={docsUrl}
            onChange={(e) => setDocsUrl(e.target.value)}
            placeholder="API Docs URL (https://...)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Purpose / usage notes"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            type="password"
            value={secretValue}
            onChange={(e) => setSecretValue(e.target.value)}
            placeholder="Optional API key (encrypted AES-256-GCM, write-only)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-full px-3.5 py-1.5 text-xs text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addIntegration.isPending}
              className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground"
            >
              {addIntegration.isPending ? 'Saving...' : 'Save integration'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          No APIs or external integrations recorded yet.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-background p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{item.name}</span>
                    {item.hasSecretRef && (
                      <span
                        title="Encrypted secret stored; never returned to browser"
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700"
                      >
                        <Lock className="h-2.5 w-2.5" /> Secret encrypted
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[10px] font-medium text-primary-soft-foreground">
                      {item.category}
                    </span>
                    {item.environmentLabel && (
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-[10px] text-muted-foreground">
                        {item.environmentLabel}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Delete ${item.name}`}
                  className="rounded-full p-1 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {item.description && (
                <p className="mt-2 text-xs text-muted-foreground">{item.description}</p>
              )}
              {(item.websiteUrl || item.docsUrl) && (
                <div className="mt-3 flex gap-3 text-xs font-medium text-primary">
                  {item.websiteUrl && (
                    <a
                      href={item.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      Provider <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {item.docsUrl && (
                    <a
                      href={item.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      API Docs <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove "${deleteTarget?.name}"?`}
        description="This integration metadata and any encrypted secret reference will be permanently deleted."
        confirmLabel="Remove"
        destructive
        loading={deleteIntegration.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteIntegration.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
