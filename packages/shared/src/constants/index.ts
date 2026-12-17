export const DEVELOPMENT_STATUSES = [
  'planning',
  'in_development',
  'completed',
  'maintenance',
  'on_hold',
] as const;

export type DevelopmentStatus = (typeof DEVELOPMENT_STATUSES)[number];

export const PUBLICATION_STATUSES = ['draft', 'published', 'hidden'] as const;

export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const WORKSPACE_ROLES = ['owner', 'admin', 'manager', 'developer', 'viewer'] as const;

export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const STANDARD_TECH_CATEGORIES = [
  'Frontend',
  'Backend',
  'Database',
  'ORM',
  'Framework',
  'Library',
  'Authentication',
  'Hosting',
  'Deployment',
  'DevOps',
  'Infrastructure',
  'AI / ML',
  'AI API',
  'Payment API',
  'Storage',
  'Analytics',
  'Monitoring',
  'Communication',
  'External API',
  'Other',
] as const;

export const INFRASTRUCTURE_LAYERS = [
  'frontend',
  'backend',
  'database',
  'hosting',
  'storage',
  'cdn',
  'domain',
  'monitoring',
  'cicd',
  'documentation',
  'other',
] as const;

export type InfrastructureLayer = (typeof INFRASTRUCTURE_LAYERS)[number];

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  SSRF_BLOCKED: 'SSRF_BLOCKED',
  WEBHOOK_INVALID: 'WEBHOOK_INVALID',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
