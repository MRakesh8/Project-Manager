'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, GitBranch, Globe, KeyRound, ShieldCheck, User } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { useToast } from '@/components/ui/toast';
import { useSession } from '@/hooks/use-session';
import { apiFetch } from '@/lib/api-client';

interface SessionRecord {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

interface NotificationRecord {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const activeWs = session?.workspaces[0];
  const [wsName, setWsName] = useState('');
  const [wsDesc, setWsDesc] = useState('');

  useEffect(() => {
    if (activeWs) {
      setWsName(activeWs.name);
    }
  }, [activeWs]);

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: () => apiFetch<{ sessions: SessionRecord[] }>('/api/v1/auth/sessions'),
    enabled: Boolean(session?.user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<{ notifications: NotificationRecord[] }>('/api/v1/notifications'),
    enabled: Boolean(session?.user),
  });

  const updateWorkspace = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/workspaces/${activeWs!.workspaceId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: wsName, ...(wsDesc ? { description: wsDesc } : {}) }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      pushToast('Workspace updated', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const revokeSession = useMutation({
    mutationFn: (sessionId: string) =>
      apiFetch(`/api/v1/auth/sessions/${sessionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      pushToast('Session revoked', 'success');
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => apiFetch('/api/v1/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      pushToast('All notifications marked as read', 'success');
    },
  });

  return (
    <WorkspaceShell>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your profile, workspace, notifications, integrations, and active sessions.
          </p>
        </div>

        {/* Profile & Workspace */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-google">
            <div className="flex items-center gap-2 text-sm font-medium">
              <User className="h-4 w-4 text-primary" /> Google OIDC Profile
            </div>
            {session?.user ? (
              <div className="mt-4 space-y-2 text-xs">
                <p>
                  <span className="text-muted-foreground">Name:</span>{' '}
                  <span className="font-medium">{session.user.displayName}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">Email:</span>{' '}
                  <span className="font-medium">{session.user.email}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">Role:</span>{' '}
                  <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary-soft-foreground">
                    {activeWs?.role ?? 'owner'}
                  </span>
                </p>
              </div>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">Sign in to view profile details.</p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (activeWs) updateWorkspace.mutate();
            }}
            className="rounded-2xl border border-border bg-card p-6 shadow-google"
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <ShieldCheck className="h-4 w-4 text-primary" /> Workspace Settings
            </div>
            <div className="mt-4 space-y-3">
              <input
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="Workspace name"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none"
              />
              <input
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                placeholder="Workspace description (optional)"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={!activeWs || updateWorkspace.isPending}
                className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
              >
                Save workspace
              </button>
            </div>
          </form>
        </div>

        {/* Integration Shortcuts */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/github"
            className="flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-google hover:border-primary/40"
          >
            <div className="flex items-center gap-3">
              <GitBranch className="h-5 w-5 text-primary" />
              <div>
                <p className="text-sm font-medium">GitHub App Connections</p>
                <p className="text-xs text-muted-foreground">Manage repository discovery &amp; sync</p>
              </div>
            </div>
          </Link>
          <Link
            href="/portfolio"
            className="flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-google hover:border-primary/40"
          >
            <div className="flex items-center gap-3">
              <Globe className="h-5 w-5 text-primary" />
              <div>
                <p className="text-sm font-medium">Portfolio Adapters</p>
                <p className="text-xs text-muted-foreground">Domain verification &amp; public feeds</p>
              </div>
            </div>
          </Link>
        </div>

        {/* Notifications */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-google">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Bell className="h-4 w-4 text-primary" /> Notifications
            </div>
            <button
              type="button"
              onClick={() => markAllRead.mutate()}
              className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs hover:bg-muted"
            >
              <Check className="h-3 w-3" /> Mark all read
            </button>
          </div>
          <div className="mt-4 space-y-2">
            {(notificationsQuery.data?.notifications ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">You are all caught up.</p>
            ) : (
              notificationsQuery.data?.notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border border-border p-3 text-xs ${
                    n.isRead ? 'bg-background' : 'bg-primary-soft/30'
                  }`}
                >
                  <p className="font-medium">{n.title}</p>
                  <p className="mt-0.5 text-muted-foreground">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Active Sessions */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-google">
          <div className="flex items-center gap-2 text-sm font-medium">
            <KeyRound className="h-4 w-4 text-primary" /> Active Sessions
          </div>
          <div className="mt-4 divide-y divide-border">
            {(sessionsQuery.data?.sessions ?? []).map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-medium">{s.userAgent || 'Web Browser Session'}</p>
                  <p className="text-muted-foreground">
                    Expires {new Date(s.expiresAt).toLocaleDateString()}
                    {s.revokedAt ? ' · Revoked' : ''}
                  </p>
                </div>
                {!s.revokedAt && (
                  <button
                    type="button"
                    onClick={() => revokeSession.mutate(s.id)}
                    className="rounded-full border border-border px-3 py-1 text-red-600 hover:bg-red-50"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}
