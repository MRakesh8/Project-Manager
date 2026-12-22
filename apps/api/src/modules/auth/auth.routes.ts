import { eq, workspaceMembers, workspaces, type DatabaseClient } from '@devvault/database';
import { ERROR_CODES } from '@devvault/shared';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { ApiEnv } from '../../config/env.js';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  createRequireAuth,
  requireCsrf,
} from '../../middleware/auth.js';
import { AppError } from '../../middleware/error-handler.js';
import { generateOpaqueToken } from '../../utils/crypto.js';
import { AuthService } from './auth.service.js';
import type { GoogleOidcService } from './google-oidc.js';

const OAUTH_STATE_COOKIE = 'devvault_oauth_state';
const OAUTH_NONCE_COOKIE = 'devvault_oauth_nonce';

export function createAuthRouter(
  db: DatabaseClient,
  env: ApiEnv,
  googleOidc: GoogleOidcService,
): Router {
  const router = Router();
  const authService = new AuthService(db);
  const requireAuth = createRequireAuth(db);
  const isProd = env.NODE_ENV === 'production';

  const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 500 : 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  function setSessionCookies(
    res: Response,
    rawSessionToken: string,
    csrfSecret: string,
    expiresAt: Date,
  ) {
    res.cookie(SESSION_COOKIE_NAME, rawSessionToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      expires: expiresAt,
      path: '/',
    });
    res.cookie(CSRF_COOKIE_NAME, csrfSecret, {
      httpOnly: false, // readable by frontend JS to echo in X-CSRF-Token
      secure: isProd,
      sameSite: 'lax',
      expires: expiresAt,
      path: '/',
    });
  }

  router.get('/google', authRateLimiter, (_req: Request, res: Response) => {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_REDIRECT_URI) {
      throw new AppError(
        503,
        ERROR_CODES.INTERNAL_ERROR,
        'Google OAuth is not configured on this server',
      );
    }

    const state = generateOpaqueToken(24);
    const nonce = generateOpaqueToken(24);

    res.cookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      maxAge: 10 * 60 * 1000,
      path: '/',
    });
    res.cookie(OAUTH_NONCE_COOKIE, nonce, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      maxAge: 10 * 60 * 1000,
      path: '/',
    });

    const redirectUrl = googleOidc.buildAuthorizationUrl({
      clientId: env.GOOGLE_CLIENT_ID,
      redirectUri: env.GOOGLE_REDIRECT_URI,
      state,
      nonce,
    });

    res.redirect(redirectUrl);
  });

  router.get('/google/callback', authRateLimiter, async (req, res, next) => {
    try {
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REDIRECT_URI) {
        throw new AppError(503, ERROR_CODES.INTERNAL_ERROR, 'Google OAuth is not configured');
      }

      const code = req.query.code?.toString();
      const state = req.query.state?.toString();
      const storedState = req.cookies?.[OAUTH_STATE_COOKIE];
      const storedNonce = req.cookies?.[OAUTH_NONCE_COOKIE];

      res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });
      res.clearCookie(OAUTH_NONCE_COOKIE, { path: '/' });

      if (!code || !state || !storedState || state !== storedState) {
        throw new AppError(400, ERROR_CODES.UNAUTHORIZED, 'Invalid OAuth state parameter');
      }

      const { idToken } = await googleOidc.exchangeCodeForTokens({
        code,
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        redirectUri: env.GOOGLE_REDIRECT_URI,
      });

      const identity = await googleOidc.verifyIdToken({
        idToken,
        clientId: env.GOOGLE_CLIENT_ID,
        expectedNonce: typeof storedNonce === 'string' ? storedNonce : undefined,
      });

      const session = await authService.authenticateWithGoogleIdentity(identity, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      setSessionCookies(res, session.rawSessionToken, session.csrfSecret, session.expiresAt);
      res.redirect(`${env.FRONTEND_URL}/dashboard`);
    } catch (err) {
      next(err);
    }
  });

  // Verifies a Google ID token directly (useful for One-Tap / OIDC integration tests)
  router.post('/google/verify', authRateLimiter, async (req, res, next) => {
    try {
      const body = z.object({ idToken: z.string().min(10) }).parse(req.body);
      const clientId = env.GOOGLE_CLIENT_ID;
      if (!clientId) {
        throw new AppError(503, ERROR_CODES.INTERNAL_ERROR, 'GOOGLE_CLIENT_ID is not configured');
      }

      let identity;
      try {
        identity = await googleOidc.verifyIdToken({
          idToken: body.idToken,
          clientId,
        });
      } catch {
        throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid or unverified Google ID token');
      }

      const session = await authService.authenticateWithGoogleIdentity(identity, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      setSessionCookies(res, session.rawSessionToken, session.csrfSecret, session.expiresAt);
      res.status(200).json({
        userId: session.userId,
        defaultWorkspaceId: session.defaultWorkspaceId,
        csrfToken: session.csrfSecret,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const memberships = await db
        .select({
          workspaceId: workspaces.id,
          name: workspaces.name,
          slug: workspaces.slug,
          role: workspaceMembers.role,
        })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
        .where(eq(workspaceMembers.userId, req.auth!.userId));

      res.status(200).json({
        user: {
          id: req.auth!.userId,
          email: req.auth!.email,
          displayName: req.auth!.displayName,
          avatarUrl: req.auth!.avatarUrl,
        },
        workspaces: memberships,
        csrfToken: req.auth!.csrfSecret,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      await authService.revokeSession(req.auth!.sessionId, req.auth!.userId);
      res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
      res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
      res.status(200).json({ loggedOut: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/sessions', requireAuth, async (req, res, next) => {
    try {
      const list = await authService.listUserSessions(req.auth!.userId);
      res.status(200).json({ sessions: list });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/sessions/:sessionId', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const sessionId = z.string().uuid().parse(req.params.sessionId);
      await authService.revokeSession(sessionId, req.auth!.userId);
      res.status(200).json({ revoked: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
