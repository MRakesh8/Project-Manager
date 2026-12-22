import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  projectCustomFields,
  projectInfrastructure,
  projectIntegrations,
  projectLinks,
  projectMedia,
  projectNotes,
  projectTags,
  projectTechnologies,
  projects,
  type DatabaseClient,
  type TransactionClient,
  withWorkspaceContext,
} from '@devvault/database';
import type { DevelopmentStatus, PublicationStatus } from '@devvault/shared';
import { generateOpaqueToken } from '../../utils/crypto.js';
import { listRecentWorkspaceActivity, recordAuditLog } from '../audit/audit.service.js';

export interface ProjectListParams {
  page: number;
  pageSize: number;
  search?: string;
  devStatus?: DevelopmentStatus;
  pubStatus?: PublicationStatus;
  category?: string;
  archived: 'exclude' | 'only' | 'all';
  sortBy: 'updatedAt' | 'createdAt' | 'name';
  sortOrder: 'asc' | 'desc';
}

export interface CreateProjectInput {
  name: string;
  shortDescription: string;
  detailedDescription: string;
  category: string;
  logoUrl: string | null;
  devStatus: DevelopmentStatus;
  pubStatus: PublicationStatus;
  tags: string[];
}

export interface UpdateProjectInput {
  name?: string;
  shortDescription?: string;
  detailedDescription?: string;
  category?: string;
  logoUrl?: string | null;
  devStatus?: DevelopmentStatus;
  pubStatus?: PublicationStatus;
  tags?: string[];
  manualOverrideFields?: string[];
}

function slugify(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'project';
}

async function resolveUniqueSlug(
  tx: TransactionClient,
  workspaceId: string,
  baseName: string,
  excludeProjectId?: string,
): Promise<string> {
  const base = slugify(baseName);
  const existing = await tx
    .select({ id: projects.id, slug: projects.slug })
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.slug, base)))
    .limit(1);

  if (!existing[0] || existing[0].id === excludeProjectId) {
    return base;
  }

  const suffix = generateOpaqueToken(3).toLowerCase().replace(/[^a-z0-9]/g, '0').slice(0, 5);
  return `${base}-${suffix}`;
}

export class ProjectRepository {
  constructor(private readonly db: DatabaseClient) {}

  async getDashboardSummary(workspaceId: string) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const allProjects = await tx
        .select({
          id: projects.id,
          name: projects.name,
          slug: projects.slug,
          shortDescription: projects.shortDescription,
          category: projects.category,
          devStatus: projects.devStatus,
          pubStatus: projects.pubStatus,
          archivedAt: projects.archivedAt,
          updatedAt: projects.updatedAt,
        })
        .from(projects)
        .where(eq(projects.workspaceId, workspaceId))
        .orderBy(desc(projects.updatedAt));

      const active = allProjects.filter((p) => !p.archivedAt);
      const byDevStatus: Record<string, number> = {
        planning: 0,
        in_development: 0,
        completed: 0,
        maintenance: 0,
        on_hold: 0,
      };
      for (const item of active) {
        byDevStatus[item.devStatus] = (byDevStatus[item.devStatus] ?? 0) + 1;
      }

      const publishedCount = active.filter((p) => p.pubStatus === 'published').length;
      const draftCount = active.filter((p) => p.pubStatus === 'draft').length;
      const hiddenCount = active.filter((p) => p.pubStatus === 'hidden').length;
      const archivedCount = allProjects.length - active.length;
      const recentActivity = await listRecentWorkspaceActivity(tx, workspaceId, 10);

      return {
        totals: {
          totalProjects: active.length,
          publishedProjects: publishedCount,
          draftProjects: draftCount,
          hiddenProjects: hiddenCount,
          archivedProjects: archivedCount,
          byDevStatus,
        },
        recentProjects: active.slice(0, 5),
        recentActivity,
      };
    });
  }

  async listProjects(workspaceId: string, params: ProjectListParams) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const conditions = [eq(projects.workspaceId, workspaceId)];

      if (params.archived === 'exclude') {
        conditions.push(isNull(projects.archivedAt));
      } else if (params.archived === 'only') {
        conditions.push(isNotNull(projects.archivedAt));
      }

      if (params.devStatus) {
        conditions.push(eq(projects.devStatus, params.devStatus));
      }
      if (params.pubStatus) {
        conditions.push(eq(projects.pubStatus, params.pubStatus));
      }
      if (params.category) {
        conditions.push(eq(projects.category, params.category));
      }
      if (params.search && params.search.trim().length > 0) {
        const pattern = `%${params.search.trim()}%`;
        conditions.push(
          or(
            ilike(projects.name, pattern),
            ilike(projects.shortDescription, pattern),
            ilike(projects.category, pattern),
          )!,
        );
      }

      const whereExpr = and(...conditions);

      const sortColumn =
        params.sortBy === 'name'
          ? projects.name
          : params.sortBy === 'createdAt'
            ? projects.createdAt
            : projects.updatedAt;
      const orderExpr = params.sortOrder === 'asc' ? asc(sortColumn) : desc(sortColumn);

      const [totalRow] = await tx
        .select({ total: count() })
        .from(projects)
        .where(whereExpr);

      const total = Number(totalRow?.total ?? 0);
      const offset = (params.page - 1) * params.pageSize;

      const rows = await tx
        .select()
        .from(projects)
        .where(whereExpr)
        .orderBy(orderExpr)
        .limit(params.pageSize)
        .offset(offset);

      const projectIds = rows.map((r) => r.id);
      const tagsByProject = new Map<string, string[]>();

      if (projectIds.length > 0) {
        const tagRows = await tx
          .select({ projectId: projectTags.projectId, tag: projectTags.tag })
          .from(projectTags)
          .where(inArray(projectTags.projectId, projectIds));

        for (const t of tagRows) {
          const arr = tagsByProject.get(t.projectId) ?? [];
          arr.push(t.tag);
          tagsByProject.set(t.projectId, arr);
        }
      }

      return {
        items: rows.map((row) => ({
          ...row,
          tags: tagsByProject.get(row.id) ?? [],
        })),
        pagination: {
          page: params.page,
          pageSize: params.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
        },
      };
    });
  }

  async getProjectById(workspaceId: string, projectId: string) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [project] = await tx
        .select()
        .from(projects)
        .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
        .limit(1);

      if (!project) return null;

      const [tags, technologies, integrations, infrastructure, links, media, notes, customFields] =
        await Promise.all([
          tx
            .select({ id: projectTags.id, tag: projectTags.tag })
            .from(projectTags)
            .where(eq(projectTags.projectId, projectId)),
          tx
            .select()
            .from(projectTechnologies)
            .where(eq(projectTechnologies.projectId, projectId))
            .orderBy(asc(projectTechnologies.sortOrder), asc(projectTechnologies.createdAt)),
          // Explicitly omit encryptedSecretPayload so secrets never leave the DB in project detail APIs
          tx
            .select({
              id: projectIntegrations.id,
              workspaceId: projectIntegrations.workspaceId,
              projectId: projectIntegrations.projectId,
              name: projectIntegrations.name,
              category: projectIntegrations.category,
              provider: projectIntegrations.provider,
              environmentLabel: projectIntegrations.environmentLabel,
              version: projectIntegrations.version,
              websiteUrl: projectIntegrations.websiteUrl,
              docsUrl: projectIntegrations.docsUrl,
              description: projectIntegrations.description,
              notes: projectIntegrations.notes,
              hasSecretRef: projectIntegrations.hasSecretRef,
              sortOrder: projectIntegrations.sortOrder,
              createdAt: projectIntegrations.createdAt,
              updatedAt: projectIntegrations.updatedAt,
            })
            .from(projectIntegrations)
            .where(eq(projectIntegrations.projectId, projectId))
            .orderBy(asc(projectIntegrations.sortOrder), asc(projectIntegrations.createdAt)),
          tx
            .select()
            .from(projectInfrastructure)
            .where(eq(projectInfrastructure.projectId, projectId))
            .orderBy(asc(projectInfrastructure.sortOrder), asc(projectInfrastructure.createdAt)),
          tx
            .select()
            .from(projectLinks)
            .where(eq(projectLinks.projectId, projectId))
            .orderBy(asc(projectLinks.sortOrder)),
          tx
            .select()
            .from(projectMedia)
            .where(eq(projectMedia.projectId, projectId))
            .orderBy(asc(projectMedia.sortOrder)),
          tx
            .select()
            .from(projectNotes)
            .where(eq(projectNotes.projectId, projectId))
            .orderBy(desc(projectNotes.isPinned), desc(projectNotes.updatedAt)),
          tx
            .select()
            .from(projectCustomFields)
            .where(eq(projectCustomFields.projectId, projectId))
            .orderBy(asc(projectCustomFields.sortOrder)),
        ]);

      return {
        ...project,
        tags: tags.map((t) => t.tag),
        technologies,
        integrations,
        infrastructure,
        links,
        media,
        notes,
        customFields,
      };
    });
  }

  async createProject(
    workspaceId: string,
    userId: string,
    input: CreateProjectInput,
    ipAddress?: string,
  ) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const slug = await resolveUniqueSlug(tx, workspaceId, input.name);

      const [created] = await tx
        .insert(projects)
        .values({
          workspaceId,
          name: input.name,
          slug,
          shortDescription: input.shortDescription,
          detailedDescription: input.detailedDescription,
          category: input.category,
          logoUrl: input.logoUrl,
          devStatus: input.devStatus,
          pubStatus: input.pubStatus,
          importSource: 'manual',
          createdBy: userId,
        })
        .returning();

      const uniqueTags = Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean)));
      if (uniqueTags.length > 0) {
        await tx.insert(projectTags).values(
          uniqueTags.map((tag) => ({
            workspaceId,
            projectId: created!.id,
            tag,
          })),
        );
      }

      await recordAuditLog(tx, {
        workspaceId,
        actorUserId: userId,
        action: 'project.created',
        resourceType: 'project',
        resourceId: created!.id,
        metadata: { name: created!.name, slug: created!.slug },
        ipAddress,
      });

      return {
        ...created!,
        tags: uniqueTags,
      };
    });
  }

  async updateProject(
    workspaceId: string,
    userId: string,
    projectId: string,
    input: UpdateProjectInput,
    ipAddress?: string,
  ) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(projects)
        .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
        .limit(1);

      if (!existing) return null;

      const editedFields = new Set<string>(existing.manualOverrides ?? []);
      const trackableFields = [
        'name',
        'shortDescription',
        'detailedDescription',
        'category',
        'logoUrl',
      ] as const;

      for (const field of trackableFields) {
        if (input[field] !== undefined) {
          editedFields.add(field);
        }
      }
      for (const explicit of input.manualOverrideFields ?? []) {
        editedFields.add(explicit);
      }

      const [updated] = await tx
        .update(projects)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.shortDescription !== undefined
            ? { shortDescription: input.shortDescription }
            : {}),
          ...(input.detailedDescription !== undefined
            ? { detailedDescription: input.detailedDescription }
            : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
          ...(input.devStatus !== undefined ? { devStatus: input.devStatus } : {}),
          ...(input.pubStatus !== undefined ? { pubStatus: input.pubStatus } : {}),
          manualOverrides: Array.from(editedFields),
          updatedAt: new Date(),
        })
        .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
        .returning();

      let currentTags: string[] = [];
      if (input.tags !== undefined) {
        await tx.delete(projectTags).where(eq(projectTags.projectId, projectId));
        currentTags = Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean)));
        if (currentTags.length > 0) {
          await tx.insert(projectTags).values(
            currentTags.map((tag) => ({
              workspaceId,
              projectId,
              tag,
            })),
          );
        }
      } else {
        const tagRows = await tx
          .select({ tag: projectTags.tag })
          .from(projectTags)
          .where(eq(projectTags.projectId, projectId));
        currentTags = tagRows.map((t) => t.tag);
      }

      await recordAuditLog(tx, {
        workspaceId,
        actorUserId: userId,
        action: 'project.updated',
        resourceType: 'project',
        resourceId: projectId,
        metadata: { updatedFields: Object.keys(input) },
        ipAddress,
      });

      return {
        ...updated!,
        tags: currentTags,
      };
    });
  }

  async setArchiveState(
    workspaceId: string,
    userId: string,
    projectId: string,
    archived: boolean,
    ipAddress?: string,
  ) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [updated] = await tx
        .update(projects)
        .set({
          archivedAt: archived ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
        .returning();

      if (!updated) return null;

      await recordAuditLog(tx, {
        workspaceId,
        actorUserId: userId,
        action: archived ? 'project.archived' : 'project.restored',
        resourceType: 'project',
        resourceId: projectId,
        ipAddress,
      });

      return updated;
    });
  }

  async duplicateProject(
    workspaceId: string,
    userId: string,
    projectId: string,
    ipAddress?: string,
  ) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [source] = await tx
        .select()
        .from(projects)
        .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
        .limit(1);

      if (!source) return null;

      const copyName = `${source.name} (Copy)`.slice(0, 120);
      const slug = await resolveUniqueSlug(tx, workspaceId, copyName);

      const [cloned] = await tx
        .insert(projects)
        .values({
          workspaceId,
          name: copyName,
          slug,
          shortDescription: source.shortDescription,
          detailedDescription: source.detailedDescription,
          category: source.category,
          logoUrl: source.logoUrl,
          devStatus: source.devStatus,
          pubStatus: 'draft', // Cloned projects always start as draft
          importSource: 'manual',
          createdBy: userId,
        })
        .returning();

      const [srcTags, srcTechs, srcInfra, srcLinks] = await Promise.all([
        tx.select().from(projectTags).where(eq(projectTags.projectId, projectId)),
        tx.select().from(projectTechnologies).where(eq(projectTechnologies.projectId, projectId)),
        tx.select().from(projectInfrastructure).where(eq(projectInfrastructure.projectId, projectId)),
        tx.select().from(projectLinks).where(eq(projectLinks.projectId, projectId)),
      ]);

      if (srcTags.length > 0) {
        await tx
          .insert(projectTags)
          .values(srcTags.map((t) => ({ workspaceId, projectId: cloned!.id, tag: t.tag })));
      }
      if (srcTechs.length > 0) {
        await tx.insert(projectTechnologies).values(
          srcTechs.map((t) => ({
            workspaceId,
            projectId: cloned!.id,
            name: t.name,
            category: t.category,
            version: t.version,
            websiteUrl: t.websiteUrl,
            docsUrl: t.docsUrl,
            description: t.description,
            notes: t.notes,
            source: 'manual',
            sortOrder: t.sortOrder,
          })),
        );
      }
      if (srcInfra.length > 0) {
        await tx.insert(projectInfrastructure).values(
          srcInfra.map((i) => ({
            workspaceId,
            projectId: cloned!.id,
            layer: i.layer,
            provider: i.provider,
            serviceName: i.serviceName,
            deploymentUrl: i.deploymentUrl,
            serviceReference: i.serviceReference,
            environmentLabel: i.environmentLabel,
            notes: i.notes,
            sortOrder: i.sortOrder,
          })),
        );
      }
      if (srcLinks.length > 0) {
        await tx.insert(projectLinks).values(
          srcLinks.map((l) => ({
            workspaceId,
            projectId: cloned!.id,
            label: l.label,
            url: l.url,
            linkType: l.linkType,
            isPublic: l.isPublic,
            sortOrder: l.sortOrder,
          })),
        );
      }

      await recordAuditLog(tx, {
        workspaceId,
        actorUserId: userId,
        action: 'project.duplicated',
        resourceType: 'project',
        resourceId: cloned!.id,
        metadata: { sourceProjectId: projectId },
        ipAddress,
      });

      return cloned!;
    });
  }

  async deleteProject(
    workspaceId: string,
    userId: string,
    projectId: string,
    ipAddress?: string,
  ) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [deleted] = await tx
        .delete(projects)
        .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
        .returning({ id: projects.id, name: projects.name });

      if (!deleted) return null;

      await recordAuditLog(tx, {
        workspaceId,
        actorUserId: userId,
        action: 'project.deleted',
        resourceType: 'project',
        resourceId: projectId,
        metadata: { name: deleted.name },
        ipAddress,
      });

      return deleted;
    });
  }

  async createNote(
    workspaceId: string,
    userId: string,
    projectId: string,
    input: { title: string; contentMarkdown: string; isPinned: boolean },
  ) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [proj] = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
        .limit(1);
      if (!proj) return null;

      const [note] = await tx
        .insert(projectNotes)
        .values({
          workspaceId,
          projectId,
          title: input.title,
          contentMarkdown: input.contentMarkdown,
          isPinned: input.isPinned,
          createdBy: userId,
        })
        .returning();

      return note!;
    });
  }

  async deleteNote(workspaceId: string, projectId: string, noteId: string) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [deleted] = await tx
        .delete(projectNotes)
        .where(
          and(
            eq(projectNotes.workspaceId, workspaceId),
            eq(projectNotes.projectId, projectId),
            eq(projectNotes.id, noteId),
          ),
        )
        .returning({ id: projectNotes.id });
      return deleted ?? null;
    });
  }

  async createLink(
    workspaceId: string,
    projectId: string,
    input: { label: string; url: string; linkType: string; isPublic: boolean },
  ) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [proj] = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
        .limit(1);
      if (!proj) return null;

      const [link] = await tx
        .insert(projectLinks)
        .values({
          workspaceId,
          projectId,
          label: input.label,
          url: input.url,
          linkType: input.linkType,
          isPublic: input.isPublic,
        })
        .returning();
      return link!;
    });
  }

  async deleteLink(workspaceId: string, projectId: string, linkId: string) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [deleted] = await tx
        .delete(projectLinks)
        .where(
          and(
            eq(projectLinks.workspaceId, workspaceId),
            eq(projectLinks.projectId, projectId),
            eq(projectLinks.id, linkId),
          ),
        )
        .returning({ id: projectLinks.id });
      return deleted ?? null;
    });
  }
}
