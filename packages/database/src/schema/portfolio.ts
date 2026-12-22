import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { workspaces } from './identity.js';
import { projects } from './projects.js';

export const portfolioIntegrations = pgTable(
  'portfolio_integrations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    publicId: text('public_id').notNull(),
    name: text('name').notNull(),
    adapterKey: text('adapter_key').notNull(),
    siteUrl: text('site_url').notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    config: jsonb('config').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('portfolio_integrations_public_id_unique').on(table.publicId),
    index('portfolio_integrations_ws_idx').on(table.workspaceId),
  ],
);

export const portfolioVerifications = pgTable(
  'portfolio_verifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    portfolioIntegrationId: uuid('portfolio_integration_id')
      .notNull()
      .references(() => portfolioIntegrations.id, { onDelete: 'cascade' }),
    domain: text('domain').notNull(),
    method: text('method').notNull(), // file | meta_tag | dns_txt
    verificationToken: text('verification_token').notNull(),
    status: text('status').notNull().default('pending'), // pending | verified | failed
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('portfolio_verifications_ws_idx').on(table.workspaceId, table.portfolioIntegrationId),
  ],
);

export const portfolioPublicationRecords = pgTable(
  'portfolio_publication_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    portfolioIntegrationId: uuid('portfolio_integration_id')
      .notNull()
      .references(() => portfolioIntegrations.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    isPublished: boolean('is_published').notNull().default(false),
    displayOrder: integer('display_order').notNull().default(0),
    publishedSnapshot: jsonb('published_snapshot').$type<Record<string, unknown>>(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    unpublishedAt: timestamp('unpublished_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('portfolio_pub_integration_project_unique').on(
      table.portfolioIntegrationId,
      table.projectId,
    ),
    index('portfolio_pub_ws_order_idx').on(table.workspaceId, table.displayOrder),
  ],
);
