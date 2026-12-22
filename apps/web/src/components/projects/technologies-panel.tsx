'use client';

import { STANDARD_TECH_CATEGORIES } from '@devvault/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

export interface TechnologyItem {
  id: string;
  name: string;
  category: string;
  version: string | null;
  websiteUrl: string | null;
  docsUrl: string | null;
  description: string;
  notes: string;
  sortOrder: number;
}

export function TechnologiesPanel({
  projectId,
  items,
}: {
  projectId: string;
  items: TechnologyItem[];
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TechnologyItem | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Frontend');
  const [version, setVersion] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [docsUrl, setDocsUrl] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');

  const categoriesPresent = useMemo(
    () => Array.from(new Set(items.map((item) => item.category))),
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
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter]);

  const addTech = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/projects/${projectId}/technologies`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          category,
          version: version || null,
          websiteUrl: websiteUrl || null,
          docsUrl: docsUrl || null,
          description,
          notes,
          sortOrder: items.length,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      setName('');
      setVersion('');
      setWebsiteUrl('');
      setDocsUrl('');
      setDescription('');
      setNotes('');
      setShowForm(false);
      pushToast('Technology added', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const deleteTech = useMutation({
    mutationFn: (techId: string) =>
      apiFetch(`/api/v1/projects/${projectId}/technologies/${techId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      setDeleteTarget(null);
      pushToast('Technology removed', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const reorderTech = useMutation({
    mutationFn: (orderedIds: string[]) =>
      apiFetch(`/api/v1/projects/${projectId}/technologies/reorder`, {
        method: 'POST',
        body: JSON.stringify({ orderedIds }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const moveItem = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(targetIndex, 0, moved);
    reorderTech.mutate(next.map((item) => item.id));
  };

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
              placeholder="Filter technologies..."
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
          Add technology
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addTech.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-border bg-muted/40 p-4 sm:grid-cols-2"
        >
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (e.g., Next.js, Drizzle ORM, Redis)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <div>
            <input
              required
              list="standard-tech-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category (standard or custom)"
              className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
            />
            <datalist id="standard-tech-categories">
              {STANDARD_TECH_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>
          <input
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="Version (optional, e.g., 15.1)"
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
            placeholder="Documentation URL (https://...)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Role in project"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Notes (optional)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none sm:col-span-2"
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
              disabled={addTech.isPending}
              className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground"
            >
              {addTech.isPending ? 'Saving...' : 'Save technology'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          No technologies added yet. Add frameworks, databases, ORMs, AI libraries, or custom
          categories.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((item, idx) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-background p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{item.name}</span>
                    {item.version && (
                      <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        v{item.version}
                      </span>
                    )}
                  </div>
                  <span className="mt-1 inline-block rounded-full bg-primary-soft px-2.5 py-0.5 text-[10px] font-medium text-primary-soft-foreground">
                    {item.category}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {!search && !categoryFilter && (
                    <>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move up"
                        className="rounded-full p-1 text-muted-foreground hover:bg-muted disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === items.length - 1}
                        aria-label="Move down"
                        className="rounded-full p-1 text-muted-foreground hover:bg-muted disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`Delete ${item.name}`}
                    className="rounded-full p-1 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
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
                      Website <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {item.docsUrl && (
                    <a
                      href={item.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      Docs <ExternalLink className="h-3 w-3" />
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
        description="This technology entry will be removed from the project."
        confirmLabel="Remove"
        destructive
        loading={deleteTech.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteTech.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
