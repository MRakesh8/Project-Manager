import crypto from 'node:crypto';
import type { DatabaseClient } from '@devvault/database';
import { createGitHubAppClient, type GitHubAppClient } from '@devvault/github';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { ApiEnv } from './config/env.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createGoogleOidcService, type GoogleOidcService } from './modules/auth/google-oidc.js';
import { createGitHubRouter } from './modules/github/github.routes.js';
import { createInfrastructureRouter } from './modules/infrastructure/infrastructure.routes.js';
import { createIntegrationRouter } from './modules/integrations/integration.routes.js';
import { createNotificationRouter } from './modules/notifications/notification.routes.js';
import {
  createSafeDomainVerificationFetcher,
  type DomainVerificationFetcher,
} from './modules/portfolio/domain-verifier.js';
import {
  createPortfolioRouter,
  createPublicPortfolioRouter,
} from './modules/portfolio/portfolio.routes.js';
import { createProjectRouter } from './modules/projects/project.routes.js';
import { createTechnologyRouter } from './modules/technologies/technology.routes.js';
import { createWorkspaceRouter } from './modules/workspaces/workspace.routes.js';
import { createLogger } from './utils/logger.js';

export interface AppDependencies {
  db?: DatabaseClient;
  googleOidc?: GoogleOidcService;
  githubClient?: GitHubAppClient;
  domainVerifierFetcher?: DomainVerificationFetcher;
}

export function createApp(env: ApiEnv, deps: AppDependencies = {}): Express {
  const app = express();
  const logger = createLogger(env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    const reqId = req.headers['x-request-id']?.toString() ?? crypto.randomUUID();
    req.headers['x-request-id'] = reqId;
    res.setHeader('x-request-id', reqId);
    next();
  });

  app.use(pinoHttp({ logger }));
  app.use(helmet());

  const allowedOrigins = env.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
  app.use(cookieParser());

  app.use(
    '/api/v1',
    rateLimit({
      windowMs: 60 * 1000,
      max: env.NODE_ENV === 'test' ? 1000 : 120,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'devvault-api',
      version: '0.1.0',
      environment: env.NODE_ENV,
      databaseConfigured: Boolean(deps.db),
      timestamp: new Date().toISOString(),
    });
  });

  if (deps.db) {
    const googleOidc = deps.googleOidc ?? createGoogleOidcService();
    const githubClient =
      deps.githubClient ??
      createGitHubAppClient({
        appId: env.GITHUB_APP_ID,
        privateKey: env.GITHUB_PRIVATE_KEY,
      });
    const domainVerifierFetcher =
      deps.domainVerifierFetcher ?? createSafeDomainVerificationFetcher();
    app.use('/api/v1/auth', createAuthRouter(deps.db, env, googleOidc));
    app.use('/api/v1/workspaces', createWorkspaceRouter(deps.db));
    app.use('/api/v1/notifications', createNotificationRouter(deps.db));
    app.use('/api/v1/github', createGitHubRouter(deps.db, env, githubClient));
    app.use('/api/v1/portfolio', createPortfolioRouter(deps.db, domainVerifierFetcher));
    app.use(
      '/public/v1/portfolio',
      createPublicPortfolioRouter(deps.db, domainVerifierFetcher, env.NODE_ENV === 'test'),
    );
    app.use('/api/v1/projects/:projectId/technologies', createTechnologyRouter(deps.db));
    app.use('/api/v1/projects/:projectId/integrations', createIntegrationRouter(deps.db, env));
    app.use('/api/v1/projects/:projectId/infrastructure', createInfrastructureRouter(deps.db));
    app.use('/api/v1/projects', createProjectRouter(deps.db));
  }

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  app.use(createErrorHandler(env.NODE_ENV === 'production'));

  return app;
}
