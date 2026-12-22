import type { CanonicalPublicProject } from '@devvault/shared';
import type { PortfolioAdapter } from '../core/types.js';

export interface GenericJsonPortfolioPayload {
  schemaVersion: '1.0';
  adapter: 'generic-json-v1';
  publicId: string;
  projects: CanonicalPublicProject[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export const genericJsonPortfolioAdapter: PortfolioAdapter<GenericJsonPortfolioPayload> = {
  key: 'generic-json-v1',
  name: 'Generic JSON v1',
  description: 'Canonical read-only JSON payload for custom portfolios and static sites.',
  formatResponse(projects, context, pagination) {
    return {
      schemaVersion: '1.0',
      adapter: 'generic-json-v1',
      publicId: context.publicId,
      projects,
      pagination,
    };
  },
};
