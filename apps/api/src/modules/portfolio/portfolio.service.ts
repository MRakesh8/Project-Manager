import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  portfolioIntegrations,
  portfolioPublicationRecords,
  portfolioVerifications,
  projectInfrastructure,
  projectLinks,
  projectTags,
  projectTechnologies,
  projects,
  type DatabaseClient,
  type TransactionClient,
  withWorkspaceContext,
} from '@devvault/database';
import {
  getPortfolioAdapter,
  listPortfolioAdapters,
  toSafeCanonicalPublicProject,
} from '@devvault/portfolio-adapters';
import {
  ERROR_CODES,
  isPrivateOrReservedHost,
  type CanonicalPublicProject,
  type DevelopmentStatus,
} from '@devvault/shared';
import { AppError } from '../../middleware/error-handler.js';
import { generateOpaqueToken } from '../../utils/crypto.js';
import { recordAuditLog } from '../audit/audit.service.js';
import type { DomainVerificationFetcher } from './domain-verifier.js';

function normalizeDomain(domain: string): string {
  const cleaned = domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0] ?? '';
  if (!cleaned || cleaned.includes(':') || cleaned.includes('@') || isPrivateOrReservedHost(cleaned)) {
    throw new AppError(400, ERROR_CODES.SSRF_BLOCKED, 'Invalid or disallowed domain name');
  }
  return cleaned;
}

export class PortfolioService {
  constructor(
    private readonly db: DatabaseClient,
    private readonly verifierFetcher: DomainVerificationFetcher,
  ) {}

  listAdapters() {
    return listPortfolioAdapters();
  }

  async listIntegrations(workspaceId: string) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const integrations = await tx
        .select()
        .from(portfolioIntegrations)
        .where(eq(portfolioIntegrations.workspaceId, workspaceId))
        .orderBy(desc(portfolioIntegrations.createdAt));

      const verifications = await tx
        .select()
        .from(portfolioVerifications)
        .where(eq(portfolioVerifications.workspaceId, workspaceId))
        .orderBy(desc(portfolioVerifications.createdAt));

      const publications = await tx
        .select()
        .from(portfolioPublicationRecords)
        .where(eq(portfolioPublicationRecords.workspaceId, workspaceId))
        .orderBy(asc(portfolioPublicationRecords.displayOrder));

      return integrations.map((integration) => ({
        ...integration,
        verifications: verifications.filter((v) => v.portfolioIntegrationId === integration.id),
        publications: publications.filter((p) => p.portfolioIntegrationId === integration.id),
      }));
    });
  }

  async createIntegration(params: {
    workspaceId: string;
    userId: string;
    name: string;
    adapterKey: string;
    siteUrl: string;
    ipAddress?: string;
  }) {
    const adapter = getPortfolioAdapter(params.adapterKey);
    if (!adapter) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Unsupported portfolio adapter key');
    }

    const parsedSite = new URL(params.siteUrl);
    const domain = normalizeDomain(parsedSite.hostname);
    const publicId = generateOpaqueToken(12).toLowerCase().replace(/[^a-z0-9]/g, 'p').slice(0, 16);
    const verificationToken = `devvault-verify-${generateOpaqueToken(18)}`;

    return withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      const [integration] = await tx
        .insert(portfolioIntegrations)
        .values({
          workspaceId: params.workspaceId,
          publicId,
          name: params.name,
          adapterKey: params.adapterKey,
          siteUrl: params.siteUrl,
          isEnabled: true,
        })
        .returning();

      const [verification] = await tx
        .insert(portfolioVerifications)
        .values({
          workspaceId: params.workspaceId,
          portfolioIntegrationId: integration!.id,
          domain,
          method: 'file',
          verificationToken,
          status: 'pending',
        })
        .returning();

      await recordAuditLog(tx, {
        workspaceId: params.workspaceId,
        actorUserId: params.userId,
        action: 'portfolio.integration.created',
        resourceType: 'portfolio_integration',
        resourceId: integration!.id,
        metadata: { adapterKey: params.adapterKey, domain },
        ipAddress: params.ipAddress,
      });

      return { integration: integration!, verification: verification! };
    });
  }

  async verifyDomain(params: {
    workspaceId: string;
    userId: string;
    portfolioIntegrationId: string;
    domain: string;
    method: 'file' | 'meta_tag';
  }) {
    const domain = normalizeDomain(params.domain);

    const record = await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      const [integration] = await tx
        .select()
        .from(portfolioIntegrations)
        .where(
          and(
            eq(portfolioIntegrations.workspaceId, params.workspaceId),
            eq(portfolioIntegrations.id, params.portfolioIntegrationId),
          ),
        )
        .limit(1);

      if (!integration) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Portfolio integration not found');
      }

      const [existingVer] = await tx
        .select()
        .from(portfolioVerifications)
        .where(
          and(
            eq(portfolioVerifications.workspaceId, params.workspaceId),
            eq(portfolioVerifications.portfolioIntegrationId, params.portfolioIntegrationId),
            eq(portfolioVerifications.domain, domain),
          ),
        )
        .limit(1);

      if (existingVer) return existingVer;

      const [created] = await tx
        .insert(portfolioVerifications)
        .values({
          workspaceId: params.workspaceId,
          portfolioIntegrationId: params.portfolioIntegrationId,
          domain,
          method: params.method,
          verificationToken: `devvault-verify-${generateOpaqueToken(18)}`,
          status: 'pending',
        })
        .returning();

      return created!;
    });

    const targetUrl =
      params.method === 'file'
        ? `https://${domain}/.well-known/devvault-verification.txt`
        : `https://${domain}/`;

    let verified = false;
    let failureReason: string | null = null;

    try {
      const fetched = await this.verifierFetcher.fetchText(targetUrl);
      if (!fetched.ok) {
        failureReason = `Verification endpoint returned HTTP ${fetched.status}`;
      } else if (params.method === 'file') {
        verified = fetched.body.includes(record.verificationToken);
        if (!verified) failureReason = 'Verification token not found in .well-known file';
      } else {
        const expectedMeta = `content="${record.verificationToken}"`;
        const expectedMetaAlt = `content='${record.verificationToken}'`;
        verified =
          fetched.body.includes('devvault-verification') &&
          (fetched.body.includes(expectedMeta) || fetched.body.includes(expectedMetaAlt));
        if (!verified) failureReason = 'Verification meta tag not found in HTML';
      }
    } catch (err) {
      failureReason = err instanceof Error ? err.message : 'Domain verification request failed';
    }

    return withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      const [updated] = await tx
        .update(portfolioVerifications)
        .set({
          method: params.method,
          status: verified ? 'verified' : 'failed',
          verifiedAt: verified ? new Date() : null,
          lastCheckedAt: new Date(),
          failureReason,
          updatedAt: new Date(),
        })
        .where(eq(portfolioVerifications.id, record.id))
        .returning();

      return updated!;
    });
  }

  async setProjectPublication(params: {
    workspaceId: string;
    userId: string;
    portfolioIntegrationId: string;
    projectId: string;
    action: 'publish' | 'hide' | 'unpublish';
    displayOrder?: number;
  }) {
    return withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      const [integration] = await tx
        .select()
        .from(portfolioIntegrations)
        .where(
          and(
            eq(portfolioIntegrations.workspaceId, params.workspaceId),
            eq(portfolioIntegrations.id, params.portfolioIntegrationId),
          ),
        )
        .limit(1);
      if (!integration) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Portfolio integration not found');
      }

      const [project] = await tx
        .select()
        .from(projects)
        .where(
          and(
            eq(projects.workspaceId, params.workspaceId),
            eq(projects.id, params.projectId),
          ),
        )
        .limit(1);
      if (!project) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
      }

      const nextPubStatus =
        params.action === 'publish'
          ? 'published'
          : params.action === 'hide'
            ? 'hidden'
            : 'draft';

      await tx
        .update(projects)
        .set({ pubStatus: nextPubStatus, updatedAt: new Date() })
        .where(eq(projects.id, project.id));

      const isPublished = params.action === 'publish';
      const [existingPub] = await tx
        .select()
        .from(portfolioPublicationRecords)
        .where(
          and(
            eq(portfolioPublicationRecords.portfolioIntegrationId, integration.id),
            eq(portfolioPublicationRecords.projectId, project.id),
          ),
        )
        .limit(1);

      let pubRecord;
      if (existingPub) {
        const [updated] = await tx
          .update(portfolioPublicationRecords)
          .set({
            isPublished,
            ...(params.displayOrder !== undefined ? { displayOrder: params.displayOrder } : {}),
            publishedAt: isPublished ? new Date() : existingPub.publishedAt,
            unpublishedAt: isPublished ? null : new Date(),
            updatedAt: new Date(),
          })
          .where(eq(portfolioPublicationRecords.id, existingPub.id))
          .returning();
        pubRecord = updated!;
      } else {
        const [created] = await tx
          .insert(portfolioPublicationRecords)
          .values({
            workspaceId: params.workspaceId,
            portfolioIntegrationId: integration.id,
            projectId: project.id,
            isPublished,
            displayOrder: params.displayOrder ?? 0,
            publishedAt: isPublished ? new Date() : null,
            unpublishedAt: isPublished ? null : new Date(),
          })
          .returning();
        pubRecord = created!;
      }

      await recordAuditLog(tx, {
        workspaceId: params.workspaceId,
        actorUserId: params.userId,
        action: `portfolio.project.${params.action}`,
        resourceType: 'project',
        resourceId: project.id,
        metadata: { portfolioIntegrationId: integration.id },
      });

      return pubRecord;
    });
  }

  async reorderPublications(params: {
    workspaceId: string;
    portfolioIntegrationId: string;
    orderedProjectIds: string[];
  }) {
    await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      for (let idx = 0; idx < params.orderedProjectIds.length; idx++) {
        const projectId = params.orderedProjectIds[idx]!;
        await tx
          .update(portfolioPublicationRecords)
          .set({ displayOrder: idx, updatedAt: new Date() })
          .where(
            and(
              eq(portfolioPublicationRecords.workspaceId, params.workspaceId),
              eq(
                portfolioPublicationRecords.portfolioIntegrationId,
                params.portfolioIntegrationId,
              ),
              eq(portfolioPublicationRecords.projectId, projectId),
            ),
          );
      }
    });
  }

  private async loadPublicProjectsInTx(
    tx: TransactionClient,
    workspaceId: string,
    integrationId: string,
    page: number,
    pageSize: number,
  ) {
    // Only projects that are BOTH pubStatus === 'published', not archived, and isPublished === true
    const pubRows = await tx
      .select({
        publicationId: portfolioPublicationRecords.id,
        displayOrder: portfolioPublicationRecords.displayOrder,
        project: projects,
      })
      .from(portfolioPublicationRecords)
      .innerJoin(projects, eq(portfolioPublicationRecords.projectId, projects.id))
      .where(
        and(
          eq(portfolioPublicationRecords.workspaceId, workspaceId),
          eq(portfolioPublicationRecords.portfolioIntegrationId, integrationId),
          eq(portfolioPublicationRecords.isPublished, true),
          eq(projects.pubStatus, 'published'),
          isNull(projects.archivedAt),
        ),
      )
      .orderBy(asc(portfolioPublicationRecords.displayOrder), desc(projects.updatedAt));

    const total = pubRows.length;
    const offset = (page - 1) * pageSize;
    const pageRows = pubRows.slice(offset, offset + pageSize);

    const projectIds = pageRows.map((r) => r.project.id);
    if (projectIds.length === 0) {
      return {
        projects: [] as CanonicalPublicProject[],
        pagination: { page, pageSize, total, totalPages: 1 },
      };
    }

    const [techRows, tagRows, linkRows, infraRows] = await Promise.all([
      tx
        .select({
          projectId: projectTechnologies.projectId,
          name: projectTechnologies.name,
          category: projectTechnologies.category,
          version: projectTechnologies.version,
        })
        .from(projectTechnologies)
        .where(inArray(projectTechnologies.projectId, projectIds))
        .orderBy(asc(projectTechnologies.sortOrder)),
      tx
        .select({ projectId: projectTags.projectId, tag: projectTags.tag })
        .from(projectTags)
        .where(inArray(projectTags.projectId, projectIds)),
      tx
        .select({
          projectId: projectLinks.projectId,
          url: projectLinks.url,
          linkType: projectLinks.linkType,
          isPublic: projectLinks.isPublic,
        })
        .from(projectLinks)
        .where(and(inArray(projectLinks.projectId, projectIds), eq(projectLinks.isPublic, true))),
      tx
        .select({
          projectId: projectInfrastructure.projectId,
          layer: projectInfrastructure.layer,
          deploymentUrl: projectInfrastructure.deploymentUrl,
          environmentLabel: projectInfrastructure.environmentLabel,
        })
        .from(projectInfrastructure)
        .where(
          and(
            inArray(projectInfrastructure.projectId, projectIds),
            eq(projectInfrastructure.layer, 'frontend'),
            eq(projectInfrastructure.environmentLabel, 'production'),
          ),
        ),
    ]);

    const canonical: CanonicalPublicProject[] = pageRows.map(({ project, displayOrder }) => {
      const pubLinks = linkRows.filter((l) => l.projectId === project.id);
      const liveLink =
        pubLinks.find((l) => l.linkType === 'live')?.url ??
        infraRows.find((i) => i.projectId === project.id)?.deploymentUrl ??
        null;
      const repoLink = pubLinks.find((l) => l.linkType === 'repo')?.url ?? null;

      return toSafeCanonicalPublicProject({
        id: project.id,
        slug: project.slug,
        name: project.name,
        shortDescription: project.shortDescription,
        detailedDescription: project.detailedDescription,
        category: project.category,
        logoUrl: project.logoUrl,
        devStatus: project.devStatus as DevelopmentStatus,
        liveUrl: liveLink,
        repositoryUrl: repoLink,
        tags: tagRows.filter((t) => t.projectId === project.id).map((t) => t.tag),
        technologies: techRows
          .filter((t) => t.projectId === project.id)
          .map((t) => ({ name: t.name, category: t.category, version: t.version })),
        displayOrder,
        updatedAt: project.updatedAt.toISOString(),
      });
    });

    return {
      projects: canonical,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  async getPublicPortfolioFeed(publicId: string, page = 1, pageSize = 20) {
    const [integration] = await this.db
      .select()
      .from(portfolioIntegrations)
      .where(
        and(
          eq(portfolioIntegrations.publicId, publicId),
          eq(portfolioIntegrations.isEnabled, true),
        ),
      )
      .limit(1);

    if (!integration) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Portfolio feed not found');
    }

    const adapter = getPortfolioAdapter(integration.adapterKey);
    if (!adapter) {
      throw new AppError(500, ERROR_CODES.INTERNAL_ERROR, 'Configured portfolio adapter missing');
    }

    const data = await withWorkspaceContext(this.db, integration.workspaceId, async (tx) =>
      this.loadPublicProjectsInTx(tx, integration.workspaceId, integration.id, page, pageSize),
    );

    return adapter.formatResponse(
      data.projects,
      {
        publicId: integration.publicId,
        siteUrl: integration.siteUrl,
        adapterKey: integration.adapterKey,
      },
      data.pagination,
    );
  }
}
