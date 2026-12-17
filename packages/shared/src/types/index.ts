import type { DevelopmentStatus, ErrorCode } from '../constants/index.js';

export interface ApiErrorResponse {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface CanonicalPublicProject {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  detailedDescription: string;
  category: string;
  logoUrl: string | null;
  devStatus: DevelopmentStatus;
  liveUrl: string | null;
  repositoryUrl: string | null;
  tags: string[];
  technologies: Array<{
    name: string;
    category: string;
    version: string | null;
  }>;
  displayOrder: number;
  updatedAt: string;
}
