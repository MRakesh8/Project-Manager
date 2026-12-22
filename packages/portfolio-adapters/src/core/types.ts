import type { CanonicalPublicProject } from '@devvault/shared';

export interface PortfolioAdapterContext {
  publicId: string;
  siteUrl: string;
  adapterKey: string;
}

export interface PortfolioAdapter<TOutput = unknown> {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  formatResponse(
    projects: CanonicalPublicProject[],
    context: PortfolioAdapterContext,
    pagination: { page: number; pageSize: number; total: number; totalPages: number },
  ): TOutput;
}

/**
 * Strips any unexpected fields and guarantees strictly public fields leave DevVault.
 */
export function toSafeCanonicalPublicProject(
  input: CanonicalPublicProject,
): CanonicalPublicProject {
  return {
    id: input.id,
    slug: input.slug,
    name: input.name,
    shortDescription: input.shortDescription,
    detailedDescription: input.detailedDescription,
    category: input.category,
    logoUrl: input.logoUrl,
    devStatus: input.devStatus,
    liveUrl: input.liveUrl,
    repositoryUrl: input.repositoryUrl,
    tags: [...input.tags],
    technologies: input.technologies.map((t) => ({
      name: t.name,
      category: t.category,
      version: t.version,
    })),
    displayOrder: input.displayOrder,
    updatedAt: input.updatedAt,
  };
}
