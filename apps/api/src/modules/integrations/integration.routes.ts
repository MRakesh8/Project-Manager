import {
  and,
  asc,
  eq,
  ilike,
  or,
  projectIntegrations,
  projects,
  type DatabaseClient,
  withWorkspaceContext,
} from '@devvault/database';
import {
  ERROR_CODES,
  createIntegrationSchema,
  updateIntegrationSchema,
} from '@devvault/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { ApiEnv } from '../../config/env.js';
import {
  createRequireAuth,
  createResolveWorkspace,
  requireCsrf,
  requireWorkspaceRole,
} from '../../middleware/auth.js';
import { AppError } from '../../middleware/error-handler.js';
import { encryptSecret } from '../../utils/crypto.js';
import { recordAuditLog } from '../audit/audit.service.js';

const uuidParam = z.string().uuid();
const reorderSchema = z.object({ orderedIds: z.array(z.string().uuid()).min(1).max(200) });

function getParam(params: Record<string, unknown>, key: string): string {
  return uuidParam.parse(params[key]);
}

const PUBLIC_INTEGRATION_COLUMNS = {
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
};

export function createIntegrationRouter(db: DatabaseClient, env: ApiEnv): Router {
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
          eq(projectIntegrations.workspaceId, req.workspace!.workspaceId),
          eq(projectIntegrations.projectId, projectId),
        ];
        if (category) {
          conditions.push(eq(projectIntegrations.category, category));
        }
        if (search) {
          const pattern = `%${search}%`;
          conditions.push(
            or(
              ilike(projectIntegrations.name, pattern),
              ilike(projectIntegrations.category, pattern),
              ilike(projectIntegrations.provider, pattern),
              ilike(projectIntegrations.description, pattern),
            )!,
          );
        }

        // Explicitly project safe metadata columns only (never encryptedSecretPayload)
        return tx
          .select(PUBLIC_INTEGRATION_COLUMNS)
          .from(projectIntegrations)
          .where(and(...conditions))
          .orderBy(asc(projectIntegrations.sortOrder), asc(projectIntegrations.createdAt));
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
        const body = createIntegrationSchema.parse(req.body);

        const hasSecret = Boolean(body.secretValue && body.secretValue.length > 0);
        const encryptedPayload = hasSecret
          ? encryptSecret(body.secretValue!, env.ENCRYPTION_KEY)
          : null;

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
            .insert(projectIntegrations)
            .values({
              workspaceId: req.workspace!.workspaceId,
              projectId,
              name: body.name,
              category: body.category,
              provider: body.provider ?? null,
              environmentLabel: body.environmentLabel ?? null,
              version: body.version ?? null,
              websiteUrl: body.websiteUrl ?? null,
              docsUrl: body.docsUrl ?? null,
              description: body.description,
              notes: body.notes,
              hasSecretRef: hasSecret,
              encryptedSecretPayload: encryptedPayload,
              sortOrder: body.sortOrder,
            })
            .returning(PUBLIC_INTEGRATION_COLUMNS);

          await recordAuditLog(tx, {
            workspaceId: req.workspace!.workspaceId,
            actorUserId: req.auth!.userId,
            action: 'integration.created',
            resourceType: 'project_integration',
            resourceId: item!.id,
            metadata: { projectId, name: body.name, category: body.category, hasSecret },
            ipAddress: req.ip,
          });

          return item!;
        });

        res.status(201).json({ integration: created });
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
              .update(projectIntegrations)
              .set({ sortOrder: idx, updatedAt: new Date() })
              .where(
                and(
                  eq(projectIntegrations.workspaceId, req.workspace!.workspaceId),
                  eq(projectIntegrations.projectId, projectId),
                  eq(projectIntegrations.id, id),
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
    '/:integrationId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = getParam(req.params, 'projectId');
        const integrationId = getParam(req.params, 'integrationId');
        const body = updateIntegrationSchema.parse(req.body);

        const secretUpdate =
          body.secretValue === undefined
            ? {}
            : body.secretValue === null || body.secretValue === ''
              ? { hasSecretRef: false, encryptedSecretPayload: null }
              : {
                  hasSecretRef: true,
                  encryptedSecretPayload: encryptSecret(body.secretValue, env.ENCRYPTION_KEY),
                };

        const updated = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
          const [row] = await tx
            .update(projectIntegrations)
            .set({
              ...(body.name !== undefined ? { name: body.name } : {}),
              ...(body.category !== undefined ? { category: body.category } : {}),
              ...(body.provider !== undefined ? { provider: body.provider } : {}),
              ...(body.environmentLabel !== undefined
                ? { environmentLabel: body.environmentLabel }
                : {}),
              ...(body.version !== undefined ? { version: body.version } : {}),
              ...(body.websiteUrl !== undefined ? { websiteUrl: body.websiteUrl } : {}),
              ...(body.docsUrl !== undefined ? { docsUrl: body.docsUrl } : {}),
              ...(body.description !== undefined ? { description: body.description } : {}),
              ...(body.notes !== undefined ? { notes: body.notes } : {}),
              ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
              ...secretUpdate,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(projectIntegrations.workspaceId, req.workspace!.workspaceId),
                eq(projectIntegrations.projectId, projectId),
                eq(projectIntegrations.id, integrationId),
              ),
            )
            .returning(PUBLIC_INTEGRATION_COLUMNS);

          if (!row) {
            throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Integration entry not found');
          }
          return row;
        });

        res.status(200).json({ integration: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:integrationId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = getParam(req.params, 'projectId');
        const integrationId = getParam(req.params, 'integrationId');

        const deleted = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
          const [row] = await tx
            .delete(projectIntegrations)
            .where(
              and(
                eq(projectIntegrations.workspaceId, req.workspace!.workspaceId),
                eq(projectIntegrations.projectId, projectId),
                eq(projectIntegrations.id, integrationId),
              ),
            )
            .returning({ id: projectIntegrations.id });
          if (!row) {
            throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Integration entry not found');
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
