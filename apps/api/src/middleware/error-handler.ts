import { ERROR_CODES, type ApiErrorResponse, type ErrorCode } from '@devvault/shared';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: unknown;

  constructor(statusCode: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function createErrorHandler(isProduction: boolean) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const requestId = req.headers['x-request-id']?.toString();

    if (err instanceof AppError) {
      const payload: ApiErrorResponse = {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
          ...(requestId ? { requestId } : {}),
        },
      };
      res.status(err.statusCode).json(payload);
      return;
    }

    if (err instanceof ZodError) {
      const payload: ApiErrorResponse = {
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Request validation failed',
          details: err.flatten(),
          ...(requestId ? { requestId } : {}),
        },
      };
      res.status(400).json(payload);
      return;
    }

    req.log?.error({ err }, 'Unhandled API error');

    const payload: ApiErrorResponse = {
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: isProduction ? 'Internal server error' : err instanceof Error ? err.message : 'Unknown error',
        ...(requestId ? { requestId } : {}),
      },
    };
    res.status(500).json(payload);
  };
}
