import { and, eq, workspaceMembers, type DatabaseClient } from '@devvault/database';
import { ERROR_CODES, type WorkspaceRole } from '@devvault/shared';
import type { NextFunction, Request, Response } from 'express';
import { AuthService } from '../modules/auth/auth.service.js';
import { safeEqualStrings } from '../utils/crypto.js';
import { AppError } from './error-handler.js';

export const SESSION_COOKIE_NAME = 'devvault_session';
export const CSRF_COOKIE_NAME = 'devvault_csrf';

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  csrfSecret: string;
}

export interface WorkspaceContext {
  workspaceId: string;
  role: WorkspaceRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      workspace?: WorkspaceContext;
      rawBody?: Buffer;
    }
  }
}

export function createRequireAuth(db: DatabaseClient) {
  const authService = new AuthService(db);

  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = req.cookies?.[SESSION_COOKIE_NAME];
      if (!token || typeof token !== 'string') {
        throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Authentication required');
      }

      const session = await authService.validateSessionToken(token);
      if (!session) {
        throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid or expired session');
      }

      req.auth = {
        userId: session.userId,
        sessionId: session.sessionId,
        email: session.email,
        displayName: session.displayName,
        avatarUrl: session.avatarUrl,
        csrfSecret: session.csrfSecret,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  if (!req.auth) {
    next(new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Authentication required'));
    return;
  }

  const headerToken = req.headers['x-csrf-token']?.toString();
  if (!headerToken || !safeEqualStrings(headerToken, req.auth.csrfSecret)) {
    next(new AppError(403, ERROR_CODES.FORBIDDEN, 'Invalid or missing CSRF token'));
    return;
  }

  next();
}

export function createResolveWorkspace(db: DatabaseClient) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.auth) {
        throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Authentication required');
      }

      const requestedWorkspaceId =
        req.params.workspaceId?.toString() ?? req.headers['x-workspace-id']?.toString();

      if (requestedWorkspaceId) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(requestedWorkspaceId)) {
          throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid workspace ID');
        }

        const membership = await db
          .select({
            workspaceId: workspaceMembers.workspaceId,
            role: workspaceMembers.role,
          })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, requestedWorkspaceId),
              eq(workspaceMembers.userId, req.auth.userId),
            ),
          )
          .limit(1);

        if (!membership[0]) {
          throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Access denied to this workspace');
        }

        req.workspace = {
          workspaceId: membership[0].workspaceId,
          role: membership[0].role as WorkspaceRole,
        };
        next();
        return;
      }

      // Default to user's primary workspace
      const defaultMembership = await db
        .select({
          workspaceId: workspaceMembers.workspaceId,
          role: workspaceMembers.role,
        })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.userId, req.auth.userId))
        .limit(1);

      if (!defaultMembership[0]) {
        throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No workspace membership found');
      }

      req.workspace = {
        workspaceId: defaultMembership[0].workspaceId,
        role: defaultMembership[0].role as WorkspaceRole,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireWorkspaceRole(...allowedRoles: WorkspaceRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.workspace) {
      next(new AppError(403, ERROR_CODES.FORBIDDEN, 'Workspace context missing'));
      return;
    }
    if (!allowedRoles.includes(req.workspace.role)) {
      next(new AppError(403, ERROR_CODES.FORBIDDEN, 'Insufficient workspace permissions'));
      return;
    }
    next();
  };
}
