import type { CanonicalPublicProject } from '@devvault/shared';
import type { PortfolioAdapter } from '../core/types.js';

export interface RakeshStaticPortfolioCard {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  badge: string;
  thumbnailUrl: string | null;
  liveUrl: string | null;
  sourceUrl: string | null;
  techPills: string[];
  selectors: {
    grid: '.projects-grid';
    card: '.project-card';
    thumb: '.project-thumb';
    body: '.project-body';
    techRow: '.tech-row';
    techPill: '.tech-pill';
  };
  order: number;
  updatedAt: string;
}

export interface RakeshStaticPortfolioPayload {
  schemaVersion: '1.0';
  adapter: 'rakesh-static-portfolio';
  publicId: string;
  cards: RakeshStaticPortfolioCard[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

function formatStatusBadge(devStatus: CanonicalPublicProject['devStatus']): string {
  switch (devStatus) {
    case 'completed':
      return 'Live';
    case 'in_development':
      return 'In Progress';
    case 'maintenance':
      return 'Active';
    case 'planning':
      return 'Planned';
    case 'on_hold':
      return 'Paused';
    default:
      return 'Featured';
  }
}

export const rakeshStaticPortfolioAdapter: PortfolioAdapter<RakeshStaticPortfolioPayload> = {
  key: 'rakesh-static-portfolio',
  name: 'Rakesh Static HTML/CSS/JS Portfolio',
  description:
    'Maps DevVault published projects directly to .projects-grid / .project-card / .project-thumb / .project-body / .tech-row / .tech-pill without altering existing portfolio styling or layout.',
  formatResponse(projects, context, pagination) {
    return {
      schemaVersion: '1.0',
      adapter: 'rakesh-static-portfolio',
      publicId: context.publicId,
      cards: projects.map((project) => ({
        id: project.id,
        slug: project.slug,
        title: project.name,
        summary: project.shortDescription,
        category: project.category,
        badge: formatStatusBadge(project.devStatus),
        thumbnailUrl: project.logoUrl,
        liveUrl: project.liveUrl,
        sourceUrl: project.repositoryUrl,
        techPills: project.technologies.map((t) => t.name).slice(0, 6),
        selectors: {
          grid: '.projects-grid',
          card: '.project-card',
          thumb: '.project-thumb',
          body: '.project-body',
          techRow: '.tech-row',
          techPill: '.tech-pill',
        },
        order: project.displayOrder,
        updatedAt: project.updatedAt,
      })),
      pagination,
    };
  },
};
