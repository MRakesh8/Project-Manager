import type { DatabaseClient } from '@devvault/database';
import {
  createProjectSchema,
  projectListQuerySchema,
  safeExternalUrlSchema,
  updateProjectSchema,
} from '@devvault/shared';
import { Router } from 'express';
import { z } from 'zod';
import {
  createRequireAuth,
  createResolveWorkspace,
  requireCsrf,
  requireWorkspaceRole,
} from '../../middleware/auth.js';
import { ProjectService } from './project.service.js';

const uuidParam = z.string().uuid();

const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(160),
  contentMarkdown: z.string().max(50000).default(''),
  isPinned: z.boolean().default(false),
});

const createLinkSchema = z.object({
  label: z.string().trim().min(1).max(80),
  url: safeExternalUrlSchema,
  linkType: z.enum(['live', 'repo', 'docs', 'video', 'other']).default('other'),
  isPublic: z.boolean().default(false),
});

export function createProjectRouter(db: DatabaseClient): Router {
  const router = Router();
  const service = new ProjectService(db);
  const requireAuth = createRequireAuth(db);
  const resolveWorkspace = createResolveWorkspace(db);

  router.use(requireAuth, requireCsrf, resolveWorkspace);

  router.get('/summary', async (req, res, next) => {
    try {
      const summary = await service.getSummary(req.workspace!.workspaceId);
      res.status(200).json(summary);
    } catch (err) {
      next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const query = projectListQuerySchema.parse(req.query);
      const result = await service.list(req.workspace!.workspaceId, query);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const body = createProjectSchema.parse(req.body);
        const created = await service.create(
          req.workspace!.workspaceId,
          req.auth!.userId,
          body,
          req.ip,
        );
        res.status(201).json({ project: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/:projectId', async (req, res, next) => {
    try {
      const projectId = uuidParam.parse(req.params.projectId);
      const project = await service.getById(req.workspace!.workspaceId, projectId);
      res.status(200).json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/:projectId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const body = updateProjectSchema.parse(req.body);
        const updated = await service.update(
          req.workspace!.workspaceId,
          req.auth!.userId,
          projectId,
          body,
          req.ip,
        );
        res.status(200).json({ project: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:projectId',
    requireWorkspaceRole('owner', 'admin'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const deleted = await service.delete(
          req.workspace!.workspaceId,
          req.auth!.userId,
          projectId,
          req.ip,
        );
        res.status(200).json({ deleted });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:projectId/archive',
    requireWorkspaceRole('owner', 'admin', 'manager'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const project = await service.archive(
          req.workspace!.workspaceId,
          req.auth!.userId,
          projectId,
          req.ip,
        );
        res.status(200).json({ project });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:projectId/restore',
    requireWorkspaceRole('owner', 'admin', 'manager'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const project = await service.restore(
          req.workspace!.workspaceId,
          req.auth!.userId,
          projectId,
          req.ip,
        );
        res.status(200).json({ project });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:projectId/duplicate',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const project = await service.duplicate(
          req.workspace!.workspaceId,
          req.auth!.userId,
          projectId,
          req.ip,
        );
        res.status(201).json({ project });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:projectId/notes',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const body = createNoteSchema.parse(req.body);
        const note = await service.addNote(
          req.workspace!.workspaceId,
          req.auth!.userId,
          projectId,
          body,
        );
        res.status(201).json({ note });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:projectId/notes/:noteId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const noteId = uuidParam.parse(req.params.noteId);
        const deleted = await service.removeNote(req.workspace!.workspaceId, projectId, noteId);
        res.status(200).json({ deleted });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:projectId/links',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const body = createLinkSchema.parse(req.body);
        const link = await service.addLink(req.workspace!.workspaceId, projectId, body);
        res.status(201).json({ link });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:projectId/links/:linkId',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const projectId = uuidParam.parse(req.params.projectId);
        const linkId = uuidParam.parse(req.params.linkId);
        const deleted = await service.removeLink(req.workspace!.workspaceId, projectId, linkId);
        res.status(200).json({ deleted });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
