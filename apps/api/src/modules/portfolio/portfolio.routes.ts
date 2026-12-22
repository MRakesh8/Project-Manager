import type { DatabaseClient } from '@devvault/database';
import {
  createPortfolioIntegrationSchema,
  paginationQuerySchema,
  verifyPortfolioDomainSchema,
} from '@devvault/shared';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  createRequireAuth,
  createResolveWorkspace,
  requireCsrf,
  requireWorkspaceRole,
} from '../../middleware/auth.js';
import type { DomainVerificationFetcher } from './domain-verifier.js';
import { PortfolioService } from './portfolio.service.js';

const uuidParam = z.string().uuid();

const publishActionSchema = z.object({
  projectId: z.string().uuid(),
  displayOrder: z.number().int().min(0).max(10000).optional(),
});

const reorderSchema = z.object({
  orderedProjectIds: z.array(z.string().uuid()).min(1).max(200),
});

export function createPortfolioRouter(
  db: DatabaseClient,
  fetcher: DomainVerificationFetcher,
): Router {
  const router = Router();
  const service = new PortfolioService(db, fetcher);
  const requireAuth = createRequireAuth(db);
  const resolveWorkspace = createResolveWorkspace(db);

  router.use(requireAuth, requireCsrf, resolveWorkspace);

  router.get('/adapters', (_req, res) => {
    res.status(200).json({ adapters: service.listAdapters() });
  });

  router.get('/integrations', async (req, res, next) => {
    try {
      const integrations = await service.listIntegrations(req.workspace!.workspaceId);
      res.status(200).json({ integrations });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/integrations',
    requireWorkspaceRole('owner', 'admin', 'manager'),
    async (req, res, next) => {
      try {
        const body = createPortfolioIntegrationSchema.parse(req.body);
        const created = await service.createIntegration({
          workspaceId: req.workspace!.workspaceId,
          userId: req.auth!.userId,
          name: body.name,
          adapterKey: body.adapterKey,
          siteUrl: body.siteUrl,
          ipAddress: req.ip,
        });
        res.status(201).json(created);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/verify-domain',
    requireWorkspaceRole('owner', 'admin', 'manager'),
    async (req, res, next) => {
      try {
        const body = verifyPortfolioDomainSchema.parse(req.body);
        const verification = await service.verifyDomain({
          workspaceId: req.workspace!.workspaceId,
          userId: req.auth!.userId,
          portfolioIntegrationId: body.portfolioIntegrationId,
          domain: body.domain,
          method: body.method,
        });
        res.status(200).json({ verification });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/integrations/:integrationId/publish',
    requireWorkspaceRole('owner', 'admin', 'manager'),
    async (req, res, next) => {
      try {
        const integrationId = uuidParam.parse(req.params.integrationId);
        const body = publishActionSchema.parse(req.body);
        const publication = await service.setProjectPublication({
          workspaceId: req.workspace!.workspaceId,
          userId: req.auth!.userId,
          portfolioIntegrationId: integrationId,
          projectId: body.projectId,
          action: 'publish',
          displayOrder: body.displayOrder,
        });
        res.status(200).json({ publication });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/integrations/:integrationId/hide',
    requireWorkspaceRole('owner', 'admin', 'manager'),
    async (req, res, next) => {
      try {
        const integrationId = uuidParam.parse(req.params.integrationId);
        const body = publishActionSchema.parse(req.body);
        const publication = await service.setProjectPublication({
          workspaceId: req.workspace!.workspaceId,
          userId: req.auth!.userId,
          portfolioIntegrationId: integrationId,
          projectId: body.projectId,
          action: 'hide',
        });
        res.status(200).json({ publication });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/integrations/:integrationId/unpublish',
    requireWorkspaceRole('owner', 'admin', 'manager'),
    async (req, res, next) => {
      try {
        const integrationId = uuidParam.parse(req.params.integrationId);
        const body = publishActionSchema.parse(req.body);
        const publication = await service.setProjectPublication({
          workspaceId: req.workspace!.workspaceId,
          userId: req.auth!.userId,
          portfolioIntegrationId: integrationId,
          projectId: body.projectId,
          action: 'unpublish',
        });
        res.status(200).json({ publication });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/integrations/:integrationId/reorder',
    requireWorkspaceRole('owner', 'admin', 'manager'),
    async (req, res, next) => {
      try {
        const integrationId = uuidParam.parse(req.params.integrationId);
        const body = reorderSchema.parse(req.body);
        await service.reorderPublications({
          workspaceId: req.workspace!.workspaceId,
          portfolioIntegrationId: integrationId,
          orderedProjectIds: body.orderedProjectIds,
        });
        res.status(200).json({ reordered: true });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createPublicPortfolioRouter(
  db: DatabaseClient,
  fetcher: DomainVerificationFetcher,
  isTestEnv: boolean,
): Router {
  const router = Router();
  const service = new PortfolioService(db, fetcher);

  const publicRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: isTestEnv ? 500 : 60,
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.get('/:publicId/projects', publicRateLimiter, async (req, res, next) => {
    try {
      const publicId = z.string().trim().min(4).max(64).parse(req.params.publicId);
      const { page, pageSize } = paginationQuerySchema.parse(req.query);
      const payload = await service.getPublicPortfolioFeed(publicId, page, pageSize);

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
      res.status(200).json(payload);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
