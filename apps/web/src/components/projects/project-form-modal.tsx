'use client';

import {
  DEVELOPMENT_STATUSES,
  PUBLICATION_STATUSES,
  createProjectSchema,
  type DevelopmentStatus,
  type PublicationStatus,
} from '@devvault/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

const formSchema = createProjectSchema.omit({ tags: true }).extend({
  tagsInput: z.string().optional().default(''),
});

type FormValues = z.infer<typeof formSchema>;

export interface ProjectFormSubmitData {
  name: string;
  shortDescription: string;
  detailedDescription: string;
  category: string;
  logoUrl: string | null;
  devStatus: DevelopmentStatus;
  pubStatus: PublicationStatus;
  tags: string[];
}

interface ProjectFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: Partial<ProjectFormSubmitData>;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (data: ProjectFormSubmitData) => Promise<void>;
}

export function ProjectFormModal({
  open,
  mode,
  initialValues,
  submitting = false,
  onClose,
  onSubmit,
}: ProjectFormModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      shortDescription: '',
      detailedDescription: '',
      category: 'Web Application',
      logoUrl: null,
      devStatus: 'planning',
      pubStatus: 'draft',
      tagsInput: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        name: initialValues?.name ?? '',
        shortDescription: initialValues?.shortDescription ?? '',
        detailedDescription: initialValues?.detailedDescription ?? '',
        category: initialValues?.category ?? 'Web Application',
        logoUrl: initialValues?.logoUrl ?? '',
        devStatus: initialValues?.devStatus ?? 'planning',
        pubStatus: initialValues?.pubStatus ?? 'draft',
        tagsInput: (initialValues?.tags ?? []).join(', '),
      });
    }
  }, [open, initialValues, reset]);

  if (!open) return null;

  const submitHandler = handleSubmit(async (values) => {
    const tags = (values.tagsInput ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    await onSubmit({
      name: values.name,
      shortDescription: values.shortDescription ?? '',
      detailedDescription: values.detailedDescription ?? '',
      category: values.category,
      logoUrl: values.logoUrl || null,
      devStatus: values.devStatus,
      pubStatus: values.pubStatus,
      tags,
    });
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-google-lg">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">
            {mode === 'create' ? 'Create new project' : 'Edit project details'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submitHandler} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted-foreground">Project name *</label>
            <input
              {...register('name')}
              placeholder="e.g., DevVault SaaS Platform"
              className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
            />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-muted-foreground">Category</label>
              <input
                {...register('category')}
                placeholder="Web Application, AI Tool, CLI..."
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground">
                Logo / Thumbnail URL
              </label>
              <input
                {...register('logoUrl')}
                placeholder="https://example.com/logo.png"
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
              />
              {errors.logoUrl && (
                <p className="mt-1 text-xs text-red-600">{errors.logoUrl.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-muted-foreground">
                Development status
              </label>
              <select
                {...register('devStatus')}
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
              >
                {DEVELOPMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground">
                Publication status
              </label>
              <select
                {...register('pubStatus')}
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
              >
                {PUBLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground">
              Short description
            </label>
            <input
              {...register('shortDescription')}
              placeholder="One-line summary shown in project cards"
              className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground">
              Detailed description (Markdown)
            </label>
            <textarea
              {...register('detailedDescription')}
              rows={4}
              placeholder="Architecture notes, goals, and key capabilities..."
              className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground">
              Tags (comma separated)
            </label>
            <input
              {...register('tagsInput')}
              placeholder="saas, typescript, nextjs"
              className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : mode === 'create' ? 'Create project' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
