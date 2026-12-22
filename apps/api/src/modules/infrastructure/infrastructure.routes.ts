import {
  and,
  asc,
  eq,
  projectInfrastructure,
  projects,
  type DatabaseClient,
  withWorkspaceContext,
} from '@devvault/database';
import {
  ERROR_CODES,
  createInfrastructureSchema,
  updateInfrastructureSchema,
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

export function createInfrastructureRouter(db: DatabaseClient): Router {
  const router = Router({ mergeParams: true });
  const requireAuth = createRequireAuth(db);
  const resolveWorkspace = createResolveWorkspace(db);

  router.use(requireAuth, requireCsrf, resolveWorkspace);

  router.get('/', async (req, res, next) => {
    try {
      const projectId = getParam(req.params, 'projectId');
      const layer = req.query.layer?.toString().trim();
      const environmentLabel = req.query.environmentLabel?.toString().trim();

      const items = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
        const conditions = [
          eq(projectInfrastructure.workspaceId, req.workspace!.workspaceId),
          eq(projectInfrastructure.projectId, projectId),
        ];
        if (layer) {
          conditions.push(eq(projectInfrastructure.layer, layer));
        }
        if (environmentLabel) {
          conditions.push(eq(projectInfrastructure.environmentLabel, environmentLabel));
        }

        return tx
          .select()
          .from(projectInfrastructure)
          .where(and(...conditions))
          .orderBy(asc(projectInfrastructure.sortOrder), asc(projectInfrastructure.createdAt));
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
        const body = createInfrastructureSchema.parse(req.body);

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
            .insert(projectInfrastructure)
            .values({
              workspaceId: req.workspace!.workspaceId,
              projectId,
              layer: body.layer,
              provider: body.provider,
              serviceName: body.serviceName,
              deploymentUrl: body.deploymentUrl ?? null,
              serviceReference: body.serviceReference,
              environmentLabel: body.environmentLabel,
              notes: body.notes,
              sortOrder: body.sortOrder,
            })
            .returning();

          await recordAuditLog(tx, {
            workspaceId: req.workspace!.workspaceId,
            actorUserId: req.auth!.userId,
            action: 'infrastructure.created',
            resourceType: 'project_infrastructure',
            resourceId: item!.id,
            metadata: {
              projectId,
              layer: body.layer,
              provider: body.provider,
              environmentLabel: body.environmentLabel,
            },
            ipAddress: req.ip,
          });

          return item!;
        });

        res.status(201).json({ infrastructure: created });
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
              .update(projectInfrastructure)
              .set({ sortOrder: idx, updatedAt: new Date() })
              .where(
                and(
                  eq(projectInfrastructure.workspaceId, req.workspace!.workspaceId),
                  eq(projectInfrastructure.projectId, projectId),
                  eq(projectInfrastructure.id, id),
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
    '/:infraId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = getParam(req.params, 'projectId');
        const infraId = getParam(req.params, 'infraId');
        const body = updateInfrastructureSchema.parse(req.body);

        const updated = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
          const [row] = await tx
            .update(projectInfrastructure)
            .set({
              ...(body.layer !== undefined ? { layer: body.layer } : {}),
              ...(body.provider !== undefined ? { provider: body.provider } : {}),
              ...(body.serviceName !== undefined ? { serviceName: body.serviceName } : {}),
              ...(body.deploymentUrl !== undefined ? { deploymentUrl: body.deploymentUrl } : {}),
              ...(body.serviceReference !== undefined
                ? { serviceReference: body.serviceReference }
                : {}),
              ...(body.environmentLabel !== undefined
                ? { environmentLabel: body.environmentLabel }
                : {}),
              ...(body.notes !== undefined ? { notes: body.notes } : {}),
              ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(projectInfrastructure.workspaceId, req.workspace!.workspaceId),
                eq(projectInfrastructure.projectId, projectId),
                eq(projectInfrastructure.id, infraId),
              ),
            )
            .returning();

          if (!row) {
            throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Infrastructure record not found');
          }
          return row;
        });

        res.status(200).json({ infrastructure: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:infraId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = getParam(req.params, 'projectId');
        const infraId = getParam(req.params, 'infraId');

        const deleted = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
          const [row] = await tx
            .delete(projectInfrastructure)
            .where(
              and(
                eq(projectInfrastructure.workspaceId, req.workspace!.workspaceId),
                eq(projectInfrastructure.projectId, projectId),
                eq(projectInfrastructure.id, infraId),
              ),
            )
            .returning({ id: projectInfrastructure.id });
          if (!row) {
            throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Infrastructure record not found');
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
