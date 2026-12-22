import type { DevelopmentStatus, PublicationStatus } from '@devvault/shared';

const DEV_STATUS_STYLES: Record<DevelopmentStatus, { label: string; className: string }> = {
  planning: {
    label: 'Planning',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  in_development: {
    label: 'In Development',
    className: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  },
  completed: {
    label: 'Completed',
    className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  maintenance: {
    label: 'Maintenance',
    className: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
  },
  on_hold: {
    label: 'On Hold',
    className: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  },
};

const PUB_STATUS_STYLES: Record<PublicationStatus, { label: string; className: string }> = {
  draft: {
    label: 'Draft',
    className: 'border border-border bg-muted text-muted-foreground',
  },
  published: {
    label: 'Published',
    className: 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  hidden: {
    label: 'Hidden',
    className: 'border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300',
  },
};

export function DevStatusBadge({ status }: { status: string }) {
  const cfg = DEV_STATUS_STYLES[status as DevelopmentStatus] ?? {
    label: status,
    className: 'bg-muted text-muted-foreground',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}

export function PubStatusBadge({ status }: { status: string }) {
  const cfg = PUB_STATUS_STYLES[status as PublicationStatus] ?? {
    label: status,
    className: 'border border-border bg-muted text-muted-foreground',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}
