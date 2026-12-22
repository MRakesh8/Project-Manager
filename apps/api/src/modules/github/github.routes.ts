import type { DatabaseClient } from '@devvault/database';
import type { GitHubAppClient } from '@devvault/github';
import { ERROR_CODES } from '@devvault/shared';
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
import { GitHubService } from './github.service.js';

const connectInstallationSchema = z.object({
  installationId: z.coerce.number().int().positive(),
  accountLogin: z.string().trim().min(1).max(100),
  accountType: z.enum(['User', 'Organization']).default('User'),
});

const importReposSchema = z.object({
  repositoryIds: z.array(z.string().uuid()).optional(),
  importAll: z.boolean().optional().default(false),
});

const syncRepoSchema = z.object({
  repositoryRecordId: z.string().uuid(),
});

export function createGitHubRouter(
  db: DatabaseClient,
  env: ApiEnv,
  githubClient: GitHubAppClient,
): Router {
  const router = Router();
  const service = new GitHubService(db, githubClient);
  const requireAuth = createRequireAuth(db);
  const resolveWorkspace = createResolveWorkspace(db);

  // Public GitHub App webhook endpoint (HMAC-SHA256 verified, no session/CSRF cookie)
  router.post('/webhooks', async (req, res, next) => {
    try {
      if (!env.GITHUB_WEBHOOK_SECRET) {
        throw new AppError(
          503,
          ERROR_CODES.INTERNAL_ERROR,
          'GITHUB_WEBHOOK_SECRET is not configured',
        );
      }
      const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
      const result = await service.handleWebhook({
        rawBody,
        signatureHeader: req.headers['x-hub-signature-256']?.toString(),
        deliveryId: req.headers['x-github-delivery']?.toString(),
        eventType: req.headers['x-github-event']?.toString(),
        webhookSecret: env.GITHUB_WEBHOOK_SECRET,
        payload: req.body ?? {},
      });
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Authenticated workspace GitHub routes
  router.use(requireAuth, requireCsrf, resolveWorkspace);

  router.get('/install', async (req, res, next) => {
    try {
      const installations = await service.listInstallations(req.workspace!.workspaceId);
      const installUrl = env.GITHUB_APP_SLUG
        ? `https://github.com/apps/${env.GITHUB_APP_SLUG}/installations/new`
        : null;
      res.status(200).json({ installUrl, installations });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/installations/link',
    requireWorkspaceRole('owner', 'admin'),
    async (req, res, next) => {
      try {
        const body = connectInstallationSchema.parse(req.body);
        const installation = await service.connectInstallation({
          workspaceId: req.workspace!.workspaceId,
          userId: req.auth!.userId,
          installationId: body.installationId,
          accountLogin: body.accountLogin,
          accountType: body.accountType,
          ipAddress: req.ip,
        });
        res.status(201).json({ installation });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/repositories', async (req, res, next) => {
    try {
      const refresh = req.query.refresh === 'true';
      const repositories = await service.discoverRepositories(
        req.workspace!.workspaceId,
        refresh,
      );
      res.status(200).json({ repositories });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/import',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const body = importReposSchema.parse(req.body);
        const imported = await service.importRepositories({
          workspaceId: req.workspace!.workspaceId,
          userId: req.auth!.userId,
          repositoryIds: body.repositoryIds,
          importAll: body.importAll,
          ipAddress: req.ip,
        });
        res.status(201).json({ imported });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/sync',
    requireWorkspaceRole('owner', 'admin', 'manager', 'developer'),
    async (req, res, next) => {
      try {
        const body = syncRepoSchema.parse(req.body);
        const result = await service.syncRepository({
          workspaceId: req.workspace!.workspaceId,
          repositoryRecordId: body.repositoryRecordId,
          userId: req.auth!.userId,
          triggerType: 'manual',
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/sync-status', async (req, res, next) => {
    try {
      const status = await service.getSyncStatus(req.workspace!.workspaceId);
      res.status(200).json(status);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
