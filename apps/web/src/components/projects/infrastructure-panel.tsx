'use client';

import { INFRASTRUCTURE_LAYERS, type InfrastructureLayer } from '@devvault/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Plus, Server, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

export interface InfrastructureItem {
  id: string;
  layer: string;
  provider: string;
  serviceName: string;
  deploymentUrl: string | null;
  serviceReference: string;
  environmentLabel: string;
  notes: string;
  sortOrder: number;
}

export function InfrastructurePanel({
  projectId,
  items,
}: {
  projectId: string;
  items: InfrastructureItem[];
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [envFilter, setEnvFilter] = useState('');
  const [layerFilter, setLayerFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<InfrastructureItem | null>(null);

  const [layer, setLayer] = useState<InfrastructureLayer>('frontend');
  const [provider, setProvider] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [deploymentUrl, setDeploymentUrl] = useState('');
  const [serviceReference, setServiceReference] = useState('');
  const [environmentLabel, setEnvironmentLabel] = useState('production');
  const [notes, setNotes] = useState('');

  const envsPresent = useMemo(
    () => Array.from(new Set(items.map((i) => i.environmentLabel))),
    [items],
  );

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (envFilter && item.environmentLabel !== envFilter) return false;
      if (layerFilter && item.layer !== layerFilter) return false;
      return true;
    });
  }, [items, envFilter, layerFilter]);

  const addInfra = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/projects/${projectId}/infrastructure`, {
        method: 'POST',
        body: JSON.stringify({
          layer,
          provider,
          serviceName,
          deploymentUrl: deploymentUrl || null,
          serviceReference,
          environmentLabel,
          notes,
          sortOrder: items.length,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      setProvider('');
      setServiceName('');
      setDeploymentUrl('');
      setServiceReference('');
      setNotes('');
      setShowForm(false);
      pushToast('Infrastructure record added', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const deleteInfra = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/projects/${projectId}/infrastructure/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      setDeleteTarget(null);
      pushToast('Infrastructure record removed', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={layerFilter}
            onChange={(e) => setLayerFilter(e.target.value)}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
          >
            <option value="">All layers</option>
            {INFRASTRUCTURE_LAYERS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
          >
            <option value="">All environments</option>
            {envsPresent.map((env) => (
              <option key={env} value={env}>
                {env}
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
          Add infrastructure
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addInfra.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-border bg-muted/40 p-4 sm:grid-cols-2"
        >
          <select
            value={layer}
            onChange={(e) => setLayer(e.target.value as InfrastructureLayer)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          >
            {INFRASTRUCTURE_LAYERS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <input
            required
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            placeholder="Provider (e.g., Vercel, Render, Neon, Cloudflare)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder="Service / Database name (optional)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            required
            value={environmentLabel}
            onChange={(e) => setEnvironmentLabel(e.target.value)}
            placeholder="Environment (production, staging, dev)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            value={deploymentUrl}
            onChange={(e) => setDeploymentUrl(e.target.value)}
            placeholder="Deployment URL (https://...)"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <input
            value={serviceReference}
            onChange={(e) => setServiceReference(e.target.value)}
            placeholder="Service / Project Reference ID"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Deployment notes (avoid raw passwords or connection strings)"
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
              disabled={addInfra.isPending}
              className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground"
            >
              {addInfra.isPending ? 'Saving...' : 'Save infrastructure'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          No infrastructure records added yet. Projects do not require frontend, backend, or
          database entries unless applicable.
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
                  <div className="flex items-center gap-2">
                    <Server className="h-3.5 w-3.5 text-primary" />
                    <span className="text-sm font-medium">{item.provider}</span>
                    {item.serviceName && (
                      <span className="text-xs text-muted-foreground">· {item.serviceName}</span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[10px] font-medium uppercase text-primary-soft-foreground">
                      {item.layer}
                    </span>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-[10px] text-muted-foreground">
                      {item.environmentLabel}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Delete ${item.provider}`}
                  className="rounded-full p-1 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {item.serviceReference && (
                <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                  Ref: {item.serviceReference}
                </p>
              )}
              {item.notes && <p className="mt-1 text-xs text-muted-foreground">{item.notes}</p>}
              {item.deploymentUrl && (
                <a
                  href={item.deploymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Open deployment <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove "${deleteTarget?.provider}" (${deleteTarget?.environmentLabel})?`}
        description="This infrastructure record will be removed from the project."
        confirmLabel="Remove"
        destructive
        loading={deleteInfra.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteInfra.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
