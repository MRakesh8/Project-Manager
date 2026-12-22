import { eq, workspaceMembers, workspaces, type DatabaseClient } from '@devvault/database';
import { ERROR_CODES } from '@devvault/shared';
import { Router } from 'express';
import { z } from 'zod';
import {
  createRequireAuth,
  createResolveWorkspace,
  requireCsrf,
  requireWorkspaceRole,
} from '../../middleware/auth.js';
import { AppError } from '../../middleware/error-handler.js';

const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).optional(),
});

export function createWorkspaceRouter(db: DatabaseClient): Router {
  const router = Router();
  const requireAuth = createRequireAuth(db);
  const resolveWorkspace = createResolveWorkspace(db);

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const items = await db
        .select({
          id: workspaces.id,
          name: workspaces.name,
          slug: workspaces.slug,
          description: workspaces.description,
          role: workspaceMembers.role,
          createdAt: workspaces.createdAt,
          updatedAt: workspaces.updatedAt,
        })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
        .where(eq(workspaceMembers.userId, req.auth!.userId));

      res.status(200).json({ workspaces: items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:workspaceId', requireAuth, resolveWorkspace, async (req, res, next) => {
    try {
      const [ws] = await db
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, req.workspace!.workspaceId))
        .limit(1);

      if (!ws) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Workspace not found');
      }

      res.status(200).json({ workspace: { ...ws, role: req.workspace!.role } });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/:workspaceId',
    requireAuth,
    requireCsrf,
    resolveWorkspace,
    requireWorkspaceRole('owner', 'admin'),
    async (req, res, next) => {
      try {
        const input = updateWorkspaceSchema.parse(req.body);
        const [updated] = await db
          .update(workspaces)
          .set({
            ...input,
            updatedAt: new Date(),
          })
          .where(eq(workspaces.id, req.workspace!.workspaceId))
          .returning();

        res.status(200).json({ workspace: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
