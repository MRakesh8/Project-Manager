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
import { users, workspaces } from './identity.js';

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    shortDescription: text('short_description').notNull().default(''),
    detailedDescription: text('detailed_description').notNull().default(''),
    category: text('category').notNull().default('Web Application'),
    logoUrl: text('logo_url'),
    devStatus: text('dev_status').notNull().default('planning'),
    pubStatus: text('pub_status').notNull().default('draft'),
    importSource: text('import_source').notNull().default('manual'),
    githubRepoRecordId: uuid('github_repo_record_id'),
    manualOverrides: jsonb('manual_overrides').$type<string[]>().notNull().default([]),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('projects_workspace_slug_unique').on(table.workspaceId, table.slug),
    index('projects_workspace_id_idx').on(table.workspaceId),
    index('projects_workspace_status_idx').on(table.workspaceId, table.devStatus, table.pubStatus),
    index('projects_workspace_archived_idx').on(table.workspaceId, table.archivedAt),
  ],
);

export const projectTechnologies = pgTable(
  'project_technologies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category').notNull(),
    version: text('version'),
    websiteUrl: text('website_url'),
    docsUrl: text('docs_url'),
    description: text('description').notNull().default(''),
    notes: text('notes').notNull().default(''),
    source: text('source').notNull().default('manual'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('project_technologies_ws_proj_idx').on(table.workspaceId, table.projectId),
  ],
);

export const projectIntegrations = pgTable(
  'project_integrations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category').notNull(),
    provider: text('provider'),
    environmentLabel: text('environment_label'),
    version: text('version'),
    websiteUrl: text('website_url'),
    docsUrl: text('docs_url'),
    description: text('description').notNull().default(''),
    notes: text('notes').notNull().default(''),
    hasSecretRef: boolean('has_secret_ref').notNull().default(false),
    encryptedSecretPayload: text('encrypted_secret_payload'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('project_integrations_ws_proj_idx').on(table.workspaceId, table.projectId),
  ],
);

export const projectInfrastructure = pgTable(
  'project_infrastructure',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    layer: text('layer').notNull(),
    provider: text('provider').notNull(),
    serviceName: text('service_name').notNull().default(''),
    deploymentUrl: text('deployment_url'),
    serviceReference: text('service_reference').notNull().default(''),
    environmentLabel: text('environment_label').notNull().default('production'),
    notes: text('notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('project_infrastructure_ws_proj_idx').on(table.workspaceId, table.projectId),
  ],
);

export const projectLinks = pgTable(
  'project_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    url: text('url').notNull(),
    linkType: text('link_type').notNull().default('other'), // live | repo | docs | video | other
    isPublic: boolean('is_public').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('project_links_ws_proj_idx').on(table.workspaceId, table.projectId)],
);

export const projectMedia = pgTable(
  'project_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    mediaType: text('media_type').notNull().default('screenshot'), // logo | thumbnail | screenshot
    url: text('url').notNull(),
    altText: text('alt_text').notNull().default(''),
    isPublic: boolean('is_public').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('project_media_ws_proj_idx').on(table.workspaceId, table.projectId)],
);

export const projectNotes = pgTable(
  'project_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    contentMarkdown: text('content_markdown').notNull().default(''),
    isPinned: boolean('is_pinned').notNull().default(false),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('project_notes_ws_proj_idx').on(table.workspaceId, table.projectId)],
);

export const projectTags = pgTable(
  'project_tags',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    tag: text('tag').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('project_tags_proj_tag_unique').on(table.projectId, table.tag),
    index('project_tags_ws_idx').on(table.workspaceId),
  ],
);

export const projectCustomFields = pgTable(
  'project_custom_fields',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    fieldKey: text('field_key').notNull(),
    fieldValue: text('field_value').notNull(),
    fieldType: text('field_type').notNull().default('text'),
    isPublic: boolean('is_public').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('project_custom_fields_ws_proj_idx').on(table.workspaceId, table.projectId),
  ],
);
