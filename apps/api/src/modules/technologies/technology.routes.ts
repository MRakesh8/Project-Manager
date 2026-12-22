import {
  and,
  asc,
  eq,
  ilike,
  or,
  projectTechnologies,
  projects,
  type DatabaseClient,
  withWorkspaceContext,
} from '@devvault/database';
import {
  ERROR_CODES,
  createTechnologySchema,
  updateTechnologySchema,
} from '@devvault/shared';
import { Router } from 'express';
import { z } from 'zod';
import {
  createRequireAuth,
  createResolveWorkspace,
  requireCsrf,
  requireWorkspaceRole,
} from '../../middleware/auth.js';
import { AppError } from '../../middleware/error-handler.js';
import { recordAuditLog } from '../audit/audit.service.js';

const uuidParam = z.string().uuid();
const reorderSchema = z.object({ orderedIds: z.array(z.string().uuid()).min(1).max(200) });

function getParam(params: Record<string, unknown>, key: string): string {
  return uuidParam.parse(params[key]);
}

export function createTechnologyRouter(db: DatabaseClient): Router {
  const router = Router({ mergeParams: true });
  const requireAuth = createRequireAuth(db);
  const resolveWorkspace = createResolveWorkspace(db);

  router.use(requireAuth, requireCsrf, resolveWorkspace);

  router.get('/', async (req, res, next) => {
    try {
      const projectId = getParam(req.params, 'projectId');
      const search = req.query.search?.toString().trim();
      const category = req.query.category?.toString().trim();

      const items = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
        const conditions = [
          eq(projectTechnologies.workspaceId, req.workspace!.workspaceId),
          eq(projectTechnologies.projectId, projectId),
        ];
        if (category) {
          conditions.push(eq(projectTechnologies.category, category));
        }
        if (search) {
          const pattern = `%${search}%`;
          conditions.push(
            or(
              ilike(projectTechnologies.name, pattern),
              ilike(projectTechnologies.category, pattern),
              ilike(projectTechnologies.description, pattern),
            )!,
          );
        }

        return tx
          .select()
          .from(projectTechnologies)
          .where(and(...conditions))
          .orderBy(asc(projectTechnologies.sortOrder), asc(projectTechnologies.createdAt));
      });

      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = getParam(req.params, 'projectId');
        const body = createTechnologySchema.parse(req.body);

        const created = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
          const [project] = await tx
            .select({ id: projects.id })
            .from(projects)
            .where(
              and(
                eq(projects.workspaceId, req.workspace!.workspaceId),
                eq(projects.id, projectId),
              ),
            )
            .limit(1);
          if (!project) {
            throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
          }

          const [item] = await tx
            .insert(projectTechnologies)
            .values({
              workspaceId: req.workspace!.workspaceId,
              projectId,
              name: body.name,
              category: body.category,
              version: body.version ?? null,
              websiteUrl: body.websiteUrl ?? null,
              docsUrl: body.docsUrl ?? null,
              description: body.description,
              notes: body.notes,
              source: 'manual',
              sortOrder: body.sortOrder,
            })
            .returning();

          await recordAuditLog(tx, {
            workspaceId: req.workspace!.workspaceId,
            actorUserId: req.auth!.userId,
            action: 'technology.created',
            resourceType: 'project_technology',
            resourceId: item!.id,
            metadata: { projectId, name: body.name, category: body.category },
            ipAddress: req.ip,
          });

          return item!;
        });

        res.status(201).json({ technology: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/reorder',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = getParam(req.params, 'projectId');
        const { orderedIds } = reorderSchema.parse(req.body);

        await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
          for (let idx = 0; idx < orderedIds.length; idx++) {
            const id = orderedIds[idx]!;
            await tx
              .update(projectTechnologies)
              .set({ sortOrder: idx, updatedAt: new Date() })
              .where(
                and(
                  eq(projectTechnologies.workspaceId, req.workspace!.workspaceId),
                  eq(projectTechnologies.projectId, projectId),
                  eq(projectTechnologies.id, id),
                ),
              );
          }
        });

        res.status(200).json({ reordered: true });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:techId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = getParam(req.params, 'projectId');
        const techId = getParam(req.params, 'techId');
        const body = updateTechnologySchema.parse(req.body);

        const updated = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
          const [row] = await tx
            .update(projectTechnologies)
            .set({
              ...(body.name !== undefined ? { name: body.name } : {}),
              ...(body.category !== undefined ? { category: body.category } : {}),
              ...(body.version !== undefined ? { version: body.version } : {}),
              ...(body.websiteUrl !== undefined ? { websiteUrl: body.websiteUrl } : {}),
              ...(body.docsUrl !== undefined ? { docsUrl: body.docsUrl } : {}),
              ...(body.description !== undefined ? { description: body.description } : {}),
              ...(body.notes !== undefined ? { notes: body.notes } : {}),
              ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
              source: 'manual',
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(projectTechnologies.workspaceId, req.workspace!.workspaceId),
                eq(projectTechnologies.projectId, projectId),
                eq(projectTechnologies.id, techId),
              ),
            )
            .returning();

          if (!row) {
            throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Technology entry not found');
          }
          return row;
        });

        res.status(200).json({ technology: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:techId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = getParam(req.params, 'projectId');
        const techId = getParam(req.params, 'techId');

        const deleted = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
          const [row] = await tx
            .delete(projectTechnologies)
            .where(
              and(
                eq(projectTechnologies.workspaceId, req.workspace!.workspaceId),
                eq(projectTechnologies.projectId, projectId),
                eq(projectTechnologies.id, techId),
              ),
            )
            .returning({ id: projectTechnologies.id });
          if (!row) {
            throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Technology entry not found');
          }
          return row;
        });

        res.status(200).json({ deleted });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
