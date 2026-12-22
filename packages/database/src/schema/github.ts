import {
  bigint,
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

export const githubIntegrations = pgTable(
  'github_integrations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    githubUserId: text('github_user_id'),
    githubLogin: text('github_login'),
    status: text('status').notNull().default('connected'), // connected | disconnected | error
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('github_integrations_ws_idx').on(table.workspaceId)],
);

export const githubInstallations = pgTable(
  'github_installations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    integrationId: uuid('integration_id')
      .notNull()
      .references(() => githubIntegrations.id, { onDelete: 'cascade' }),
    installationId: bigint('installation_id', { mode: 'number' }).notNull(),
    accountLogin: text('account_login').notNull(),
    accountType: text('account_type').notNull().default('User'),
    permissionsSnapshot: jsonb('permissions_snapshot').$type<Record<string, string>>().default({}),
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('github_installations_installation_id_unique').on(table.installationId),
    index('github_installations_ws_idx').on(table.workspaceId),
  ],
);

export const githubRepositories = pgTable(
  'github_repositories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    installationRecordId: uuid('installation_record_id')
      .notNull()
      .references(() => githubInstallations.id, { onDelete: 'cascade' }),
    githubRepoId: bigint('github_repo_id', { mode: 'number' }).notNull(),
    ownerLogin: text('owner_login').notNull(),
    name: text('name').notNull(),
    fullName: text('full_name').notNull(),
    htmlUrl: text('html_url').notNull(),
    visibility: text('visibility').notNull().default('private'), // public | private | internal
    defaultBranch: text('default_branch').notNull().default('main'),
    description: text('description').notNull().default(''),
    isArchived: boolean('is_archived').notNull().default(false),
    isDeletedUpstream: boolean('is_deleted_upstream').notNull().default(false),
    readmeUrl: text('readme_url'),
    detectedStack: jsonb('detected_stack').$type<Record<string, unknown>>().default({}),
    syncStatus: text('sync_status').notNull().default('pending'), // pending | synced | failed | archived_upstream
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    lastSyncError: text('last_sync_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('github_repositories_ws_repo_unique').on(table.workspaceId, table.githubRepoId),
    index('github_repositories_ws_idx').on(table.workspaceId),
  ],
);

export const githubSyncJobs = pgTable(
  'github_sync_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    installationRecordId: uuid('installation_record_id')
      .notNull()
      .references(() => githubInstallations.id, { onDelete: 'cascade' }),
    repositoryRecordId: uuid('repository_record_id').references(() => githubRepositories.id, {
      onDelete: 'set null',
    }),
    triggerType: text('trigger_type').notNull(), // initial | manual | webhook | reconciliation
    status: text('status').notNull().default('queued'), // queued | running | succeeded | failed
    attempts: integer('attempts').notNull().default(0),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('github_sync_jobs_ws_idx').on(table.workspaceId, table.status)],
);

export const githubWebhookEvents = pgTable(
  'github_webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }),
    installationId: bigint('installation_id', { mode: 'number' }),
    deliveryId: text('delivery_id').notNull(),
    eventType: text('event_type').notNull(),
    action: text('action'),
    payloadSummary: jsonb('payload_summary').$type<Record<string, unknown>>().default({}),
    status: text('status').notNull().default('received'), // received | processed | ignored | failed
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('github_webhook_events_delivery_unique').on(table.deliveryId),
    index('github_webhook_events_ws_idx').on(table.workspaceId),
  ],
);
