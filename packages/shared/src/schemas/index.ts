import { z } from 'zod';
import {
  DEVELOPMENT_STATUSES,
  INFRASTRUCTURE_LAYERS,
  PUBLICATION_STATUSES,
} from '../constants/index.js';
import { optionalSafeExternalUrlSchema, safeExternalUrlSchema } from '../utils/url-validator.js';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(120),
  shortDescription: z.string().trim().max(300).optional().default(''),
  detailedDescription: z.string().max(50000).optional().default(''),
  category: z.string().trim().min(1).max(80).default('Web Application'),
  logoUrl: optionalSafeExternalUrlSchema,
  devStatus: z.enum(DEVELOPMENT_STATUSES).default('planning'),
  pubStatus: z.enum(PUBLICATION_STATUSES).default('draft'),
  tags: z.array(z.string().trim().min(1).max(40)).max(25).optional().default([]),
});

export const updateProjectSchema = createProjectSchema.partial().extend({
  manualOverrideFields: z.array(z.string().trim().min(1).max(64)).optional(),
});

export const projectListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  devStatus: z.enum(DEVELOPMENT_STATUSES).optional(),
  pubStatus: z.enum(PUBLICATION_STATUSES).optional(),
  category: z.string().trim().max(80).optional(),
  archived: z.enum(['exclude', 'only', 'all']).default('exclude'),
  sortBy: z.enum(['updatedAt', 'createdAt', 'name']).default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const createTechnologySchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(60),
  version: z.string().trim().max(40).optional().nullable(),
  websiteUrl: optionalSafeExternalUrlSchema,
  docsUrl: optionalSafeExternalUrlSchema,
  description: z.string().trim().max(500).optional().default(''),
  notes: z.string().trim().max(5000).optional().default(''),
  sortOrder: z.number().int().min(0).max(10000).optional().default(0),
});

export const updateTechnologySchema = createTechnologySchema.partial();

export const createIntegrationSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(60),
  provider: z.string().trim().max(80).optional().nullable(),
  environmentLabel: z.string().trim().max(40).optional().nullable(),
  version: z.string().trim().max(40).optional().nullable(),
  websiteUrl: optionalSafeExternalUrlSchema,
  docsUrl: optionalSafeExternalUrlSchema,
  description: z.string().trim().max(500).optional().default(''),
  notes: z.string().trim().max(5000).optional().default(''),
  secretValue: z.string().max(4096).optional().nullable(),
  sortOrder: z.number().int().min(0).max(10000).optional().default(0),
});

export const updateIntegrationSchema = createIntegrationSchema.partial();

export const createInfrastructureSchema = z.object({
  layer: z.enum(INFRASTRUCTURE_LAYERS),
  provider: z.string().trim().min(1).max(80),
  serviceName: z.string().trim().max(120).optional().default(''),
  deploymentUrl: optionalSafeExternalUrlSchema,
  serviceReference: z.string().trim().max(200).optional().default(''),
  environmentLabel: z.string().trim().min(1).max(40).default('production'),
  notes: z.string().trim().max(5000).optional().default(''),
  sortOrder: z.number().int().min(0).max(10000).optional().default(0),
});

export const updateInfrastructureSchema = createInfrastructureSchema.partial();

export const createPortfolioIntegrationSchema = z.object({
  name: z.string().trim().min(1).max(100),
  adapterKey: z.string().trim().min(1).max(80),
  siteUrl: safeExternalUrlSchema,
});

export const verifyPortfolioDomainSchema = z.object({
  portfolioIntegrationId: z.string().uuid(),
  domain: z.string().trim().min(3).max(253),
  method: z.enum(['file', 'meta_tag']),
});
