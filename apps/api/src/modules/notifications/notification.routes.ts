import {
  and,
  desc,
  eq,
  notifications,
  type DatabaseClient,
  withWorkspaceContext,
} from '@devvault/database';
import { ERROR_CODES } from '@devvault/shared';
import { Router } from 'express';
import { z } from 'zod';
import {
  createRequireAuth,
  createResolveWorkspace,
  requireCsrf,
} from '../../middleware/auth.js';
import { AppError } from '../../middleware/error-handler.js';

export function createNotificationRouter(db: DatabaseClient): Router {
  const router = Router();
  const requireAuth = createRequireAuth(db);
  const resolveWorkspace = createResolveWorkspace(db);

  router.use(requireAuth, requireCsrf, resolveWorkspace);

  router.get('/', async (req, res, next) => {
    try {
      const items = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
        return tx
          .select()
          .from(notifications)
          .where(
            and(
              eq(notifications.workspaceId, req.workspace!.workspaceId),
              eq(notifications.userId, req.auth!.userId),
            ),
          )
          .orderBy(desc(notifications.createdAt))
          .limit(30);
      });
      res.status(200).json({ notifications: items });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:notificationId/read', async (req, res, next) => {
    try {
      const notificationId = z.string().uuid().parse(req.params.notificationId);
      const updated = await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
        const [row] = await tx
          .update(notifications)
          .set({ isRead: true, updatedAt: new Date() })
          .where(
            and(
              eq(notifications.workspaceId, req.workspace!.workspaceId),
              eq(notifications.userId, req.auth!.userId),
              eq(notifications.id, notificationId),
            ),
          )
          .returning();
        return row ?? null;
      });
      if (!updated) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Notification not found');
      }
      res.status(200).json({ notification: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/read-all', async (req, res, next) => {
    try {
      await withWorkspaceContext(db, req.workspace!.workspaceId, async (tx) => {
        await tx
          .update(notifications)
          .set({ isRead: true, updatedAt: new Date() })
          .where(
            and(
              eq(notifications.workspaceId, req.workspace!.workspaceId),
              eq(notifications.userId, req.auth!.userId),
            ),
          );
      });
      res.status(200).json({ updated: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
