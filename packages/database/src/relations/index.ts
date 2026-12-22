import { relations } from 'drizzle-orm';
import {
  users,
  oauthAccounts,
  sessions,
  workspaces,
  workspaceMembers,
  projects,
  projectTechnologies,
  projectIntegrations,
  projectInfrastructure,
  projectLinks,
  projectMedia,
  projectNotes,
  projectTags,
  projectCustomFields,
  githubIntegrations,
  githubInstallations,
  githubRepositories,
  portfolioIntegrations,
  portfolioVerifications,
  portfolioPublicationRecords,
} from '../schema/index.js';

export const usersRelations = relations(users, ({ many }) => ({
  oauthAccounts: many(oauthAccounts),
  sessions: many(sessions),
  workspaceMembers: many(workspaceMembers),
}));

export const workspacesRelations = relations(workspaces, ({ one, many }) => ({
  owner: one(users, { fields: [workspaces.ownerUserId], references: [users.id] }),
  members: many(workspaceMembers),
  projects: many(projects),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  workspace: one(workspaces, { fields: [projects.workspaceId], references: [workspaces.id] }),
  technologies: many(projectTechnologies),
  integrations: many(projectIntegrations),
  infrastructure: many(projectInfrastructure),
  links: many(projectLinks),
  media: many(projectMedia),
  notes: many(projectNotes),
  tags: many(projectTags),
  customFields: many(projectCustomFields),
  portfolioPublications: many(portfolioPublicationRecords),
}));

export const githubIntegrationsRelations = relations(githubIntegrations, ({ many }) => ({
  installations: many(githubInstallations),
}));

export const githubInstallationsRelations = relations(githubInstallations, ({ one, many }) => ({
  integration: one(githubIntegrations, {
    fields: [githubInstallations.integrationId],
    references: [githubIntegrations.id],
  }),
  repositories: many(githubRepositories),
}));

export const portfolioIntegrationsRelations = relations(portfolioIntegrations, ({ many }) => ({
  verifications: many(portfolioVerifications),
  publications: many(portfolioPublicationRecords),
}));
