'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, Link2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

export function DocumentationPanel({
  projectId,
  notes,
  links,
}: {
  projectId: string;
  notes: Array<{ id: string; title: string; contentMarkdown: string; updatedAt: string }>;
  links: Array<{ id: string; label: string; url: string; linkType: string }>;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  const addNote = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/projects/${projectId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ title: noteTitle, contentMarkdown: noteContent }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      setNoteTitle('');
      setNoteContent('');
      pushToast('Note saved', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const deleteNote = useMutation({
    mutationFn: (noteId: string) =>
      apiFetch(`/api/v1/projects/${projectId}/notes/${noteId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      pushToast('Note removed', 'success');
    },
  });

  const addLink = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/projects/${projectId}/links`, {
        method: 'POST',
        body: JSON.stringify({ label: linkLabel, url: linkUrl, linkType: 'docs', isPublic: false }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      setLinkLabel('');
      setLinkUrl('');
      pushToast('Link added', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const deleteLink = useMutation({
    mutationFn: (linkId: string) =>
      apiFetch(`/api/v1/projects/${projectId}/links/${linkId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      pushToast('Link removed', 'success');
    },
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Private Notes */}
      <div className="space-y-4">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <FileText className="h-4 w-4 text-primary" /> Private engineering notes
        </h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addNote.mutate();
          }}
          className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5"
        >
          <input
            required
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
            placeholder="Note title"
            className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
          />
          <textarea
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            rows={3}
            placeholder="Markdown notes (never exposed publicly)..."
            className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={addNote.isPending}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> Add note
          </button>
        </form>
        <div className="space-y-2.5">
          {notes.map((n) => (
            <div key={n.id} className="rounded-xl border border-border bg-background p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium">{n.title}</p>
                <button
                  type="button"
                  onClick={() => deleteNote.mutate(n.id)}
                  className="rounded-full p-1 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-xs text-muted-foreground">
                {n.contentMarkdown}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Links */}
      <div className="space-y-4">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <Link2 className="h-4 w-4 text-primary" /> External documentation &amp; links
        </h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addLink.mutate();
          }}
          className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5"
        >
          <input
            required
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="Label (e.g., Architecture Spec, Figma)"
            className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
          />
          <input
            required
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={addLink.isPending}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> Add link
          </button>
        </form>
        <div className="space-y-2">
          {links.map((l) => (
            <div
              key={l.id}
              className="flex items-center justify-between rounded-xl border border-border bg-background px-3.5 py-2.5"
            >
              <a
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                {l.label} <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => deleteLink.mutate(l.id)}
                className="rounded-full p-1 text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
