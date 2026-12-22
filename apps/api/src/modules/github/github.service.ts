import {
  and,
  desc,
  eq,
  githubInstallations,
  githubIntegrations,
  githubRepositories,
  githubSyncJobs,
  githubWebhookEvents,
  inArray,
  notifications,
  projectLinks,
  projectTechnologies,
  projects,
  type DatabaseClient,
  type TransactionClient,
  withWorkspaceContext,
} from '@devvault/database';
import {
  analyzeRepositoryContents,
  verifyGitHubWebhookSignature,
  type GitHubAppClient,
} from '@devvault/github';
import { ERROR_CODES } from '@devvault/shared';
import { AppError } from '../../middleware/error-handler.js';
import { generateOpaqueToken } from '../../utils/crypto.js';
import { recordAuditLog } from '../audit/audit.service.js';

function slugifyRepo(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  return base || 'repo';
}

async function uniqueProjectSlug(
  tx: TransactionClient,
  workspaceId: string,
  name: string,
): Promise<string> {
  const base = slugifyRepo(name);
  const existing = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.slug, base)))
    .limit(1);
  if (!existing[0]) return base;
  const suffix = generateOpaqueToken(3).toLowerCase().replace(/[^a-z0-9]/g, 'x').slice(0, 5);
  return `${base}-${suffix}`;
}

export class GitHubService {
  constructor(
    private readonly db: DatabaseClient,
    private readonly githubClient: GitHubAppClient,
  ) {}

  async listInstallations(workspaceId: string) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      return tx
        .select()
        .from(githubInstallations)
        .where(eq(githubInstallations.workspaceId, workspaceId))
        .orderBy(desc(githubInstallations.createdAt));
    });
  }

  async connectInstallation(params: {
    workspaceId: string;
    userId: string;
    installationId: number;
    accountLogin: string;
    accountType?: string;
    ipAddress?: string;
  }) {
    return withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      const existingInt = await tx
        .select()
        .from(githubIntegrations)
        .where(eq(githubIntegrations.workspaceId, params.workspaceId))
        .limit(1);

      let integrationId = existingInt[0]?.id;
      if (!integrationId) {
        const [createdInt] = await tx
          .insert(githubIntegrations)
          .values({
            workspaceId: params.workspaceId,
            githubLogin: params.accountLogin,
            status: 'connected',
          })
          .returning();
        integrationId = createdInt!.id;
      }

      const existingInst = await tx
        .select()
        .from(githubInstallations)
        .where(eq(githubInstallations.installationId, params.installationId))
        .limit(1);

      if (existingInst[0]) {
        if (existingInst[0].workspaceId !== params.workspaceId) {
          throw new AppError(
            409,
            ERROR_CODES.CONFLICT,
            'This GitHub App installation is already linked to another workspace',
          );
        }
        return existingInst[0];
      }

      const [inst] = await tx
        .insert(githubInstallations)
        .values({
          workspaceId: params.workspaceId,
          integrationId,
          installationId: params.installationId,
          accountLogin: params.accountLogin,
          accountType: params.accountType ?? 'User',
          permissionsSnapshot: { metadata: 'read', contents: 'read' },
        })
        .returning();

      await recordAuditLog(tx, {
        workspaceId: params.workspaceId,
        actorUserId: params.userId,
        action: 'github.installation.connected',
        resourceType: 'github_installation',
        resourceId: inst!.id,
        metadata: { installationId: params.installationId, accountLogin: params.accountLogin },
        ipAddress: params.ipAddress,
      });

      return inst!;
    });
  }

  async discoverRepositories(workspaceId: string, refresh = false) {
    const installations = await this.listInstallations(workspaceId);
    if (installations.length === 0) {
      return [];
    }

    if (refresh) {
      for (const inst of installations) {
        const repos = await this.githubClient.listInstallationRepositories(inst.installationId);
        await withWorkspaceContext(this.db, workspaceId, async (tx) => {
          for (const repo of repos) {
            const existing = await tx
              .select({ id: githubRepositories.id })
              .from(githubRepositories)
              .where(
                and(
                  eq(githubRepositories.workspaceId, workspaceId),
                  eq(githubRepositories.githubRepoId, repo.githubRepoId),
                ),
              )
              .limit(1);

            if (existing[0]) {
              await tx
                .update(githubRepositories)
                .set({
                  ownerLogin: repo.ownerLogin,
                  name: repo.name,
                  fullName: repo.fullName,
                  htmlUrl: repo.htmlUrl,
                  visibility: repo.visibility,
                  defaultBranch: repo.defaultBranch,
                  description: repo.description,
                  isArchived: repo.isArchived,
                  updatedAt: new Date(),
                })
                .where(eq(githubRepositories.id, existing[0].id));
            } else {
              await tx.insert(githubRepositories).values({
                workspaceId,
                installationRecordId: inst.id,
                githubRepoId: repo.githubRepoId,
                ownerLogin: repo.ownerLogin,
                name: repo.name,
                fullName: repo.fullName,
                htmlUrl: repo.htmlUrl,
                visibility: repo.visibility,
                defaultBranch: repo.defaultBranch,
                description: repo.description,
                isArchived: repo.isArchived,
                syncStatus: 'pending',
              });
            }
          }
        });
      }
    }

    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      return tx
        .select()
        .from(githubRepositories)
        .where(eq(githubRepositories.workspaceId, workspaceId))
        .orderBy(desc(githubRepositories.updatedAt));
    });
  }

  async importRepositories(params: {
    workspaceId: string;
    userId: string;
    repositoryIds?: string[];
    importAll?: boolean;
    ipAddress?: string;
  }) {
    const targetRepos = await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      if (params.importAll) {
        return tx
          .select()
          .from(githubRepositories)
          .where(eq(githubRepositories.workspaceId, params.workspaceId));
      }
      if (!params.repositoryIds || params.repositoryIds.length === 0) {
        throw new AppError(
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Select at least one repository or opt in to importAll',
        );
      }
      return tx
        .select()
        .from(githubRepositories)
        .where(
          and(
            eq(githubRepositories.workspaceId, params.workspaceId),
            inArray(githubRepositories.id, params.repositoryIds),
          ),
        );
    });

    const importedProjects: Array<{ projectId: string; repositoryId: string; skipped: boolean }> = [];

    for (const repo of targetRepos) {
      // Duplicate detection via githubRepoRecordId
      const existingProject = await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
        const [found] = await tx
          .select({ id: projects.id })
          .from(projects)
          .where(
            and(
              eq(projects.workspaceId, params.workspaceId),
              eq(projects.githubRepoRecordId, repo.id),
            ),
          )
          .limit(1);
        return found ?? null;
      });

      if (existingProject) {
        importedProjects.push({
          projectId: existingProject.id,
          repositoryId: repo.id,
          skipped: true,
        });
        continue;
      }

      const inst = await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
        const [row] = await tx
          .select()
          .from(githubInstallations)
          .where(eq(githubInstallations.id, repo.installationRecordId))
          .limit(1);
        return row;
      });

      const snapshot = inst
        ? await this.githubClient.fetchRepositorySnapshot(
            inst.installationId,
            repo.ownerLogin,
            repo.name,
          )
        : { readmeText: null, files: {} };

      const analysis = analyzeRepositoryContents(snapshot);
      const shortDesc =
        repo.description || analysis.summaryFromReadme || `Imported from ${repo.fullName}`;

      const created = await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
        const slug = await uniqueProjectSlug(tx, params.workspaceId, repo.name);
        const [project] = await tx
          .insert(projects)
          .values({
            workspaceId: params.workspaceId,
            name: repo.name,
            slug,
            shortDescription: shortDesc.slice(0, 300),
            detailedDescription: analysis.summaryFromReadme ?? '',
            category: 'Software Project',
            devStatus: 'in_development',
            pubStatus: 'draft', // Imported GitHub projects ALWAYS start as draft
            importSource: 'github',
            githubRepoRecordId: repo.id,
            createdBy: params.userId,
          })
          .returning();

        await tx.insert(projectLinks).values({
          workspaceId: params.workspaceId,
          projectId: project!.id,
          label: 'GitHub Repository',
          url: repo.htmlUrl,
          linkType: 'repo',
          isPublic: repo.visibility === 'public',
        });

        if (analysis.technologies.length > 0) {
          await tx.insert(projectTechnologies).values(
            analysis.technologies.map((tech, idx) => ({
              workspaceId: params.workspaceId,
              projectId: project!.id,
              name: tech.name,
              category: tech.category,
              version: tech.version,
              description: `Detected from ${tech.evidenceFile}`,
              source: 'github_sync',
              sortOrder: idx,
            })),
          );
        }

        await tx
          .update(githubRepositories)
          .set({
            detectedStack: {
              technologies: analysis.technologies,
              packageManagers: analysis.packageManagers,
              hasContainerization: analysis.hasContainerization,
            },
            readmeUrl: `${repo.htmlUrl}#readme`,
            syncStatus: repo.isArchived ? 'archived_upstream' : 'synced',
            lastSyncedAt: new Date(),
            lastSyncError: null,
            updatedAt: new Date(),
          })
          .where(eq(githubRepositories.id, repo.id));

        await recordAuditLog(tx, {
          workspaceId: params.workspaceId,
          actorUserId: params.userId,
          action: 'github.repository.imported',
          resourceType: 'project',
          resourceId: project!.id,
          metadata: { fullName: repo.fullName, techCount: analysis.technologies.length },
          ipAddress: params.ipAddress,
        });

        return project!;
      });

      importedProjects.push({
        projectId: created.id,
        repositoryId: repo.id,
        skipped: false,
      });
    }

    return importedProjects;
  }

  async syncRepository(params: {
    workspaceId: string;
    repositoryRecordId: string;
    userId?: string;
    triggerType?: 'manual' | 'webhook' | 'reconciliation';
  }) {
    const repoAndInst = await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      const [repo] = await tx
        .select()
        .from(githubRepositories)
        .where(
          and(
            eq(githubRepositories.workspaceId, params.workspaceId),
            eq(githubRepositories.id, params.repositoryRecordId),
          ),
        )
        .limit(1);
      if (!repo) return null;

      const [inst] = await tx
        .select()
        .from(githubInstallations)
        .where(eq(githubInstallations.id, repo.installationRecordId))
        .limit(1);
      return { repo, inst };
    });

    if (!repoAndInst || !repoAndInst.inst) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'GitHub repository record not found');
    }

    const { repo, inst } = repoAndInst;

    const jobRecord = await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
      const [job] = await tx
        .insert(githubSyncJobs)
        .values({
          workspaceId: params.workspaceId,
          installationRecordId: inst.id,
          repositoryRecordId: repo.id,
          triggerType: params.triggerType ?? 'manual',
          status: 'running',
          attempts: 1,
          startedAt: new Date(),
        })
        .returning();
      return job!;
    });

    try {
      const remoteRepos = await this.githubClient.listInstallationRepositories(inst.installationId);
      const latestRemote = remoteRepos.find((r) => r.githubRepoId === repo.githubRepoId);

      if (!latestRemote) {
        // Repo removed or access revoked upstream — never auto-delete DevVault project!
        await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
          await tx
            .update(githubRepositories)
            .set({
              isDeletedUpstream: true,
              syncStatus: 'archived_upstream',
              lastSyncedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(githubRepositories.id, repo.id));

          if (params.userId) {
            await tx.insert(notifications).values({
              workspaceId: params.workspaceId,
              userId: params.userId,
              type: 'github.repo_unavailable',
              title: `Repository ${repo.fullName} is no longer accessible`,
              message:
                'The upstream GitHub repository was deleted or uninstalled. Your DevVault project was preserved.',
            });
          }

          await tx
            .update(githubSyncJobs)
            .set({ status: 'succeeded', completedAt: new Date(), updatedAt: new Date() })
            .where(eq(githubSyncJobs.id, jobRecord.id));
        });
        return { status: 'archived_upstream' as const };
      }

      const snapshot = await this.githubClient.fetchRepositorySnapshot(
        inst.installationId,
        latestRemote.ownerLogin,
        latestRemote.name,
      );
      const analysis = analyzeRepositoryContents(snapshot);

      await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
        await tx
          .update(githubRepositories)
          .set({
            description: latestRemote.description,
            defaultBranch: latestRemote.defaultBranch,
            visibility: latestRemote.visibility,
            isArchived: latestRemote.isArchived,
            detectedStack: {
              technologies: analysis.technologies,
              packageManagers: analysis.packageManagers,
              hasContainerization: analysis.hasContainerization,
            },
            syncStatus: latestRemote.isArchived ? 'archived_upstream' : 'synced',
            lastSyncedAt: new Date(),
            lastSyncError: null,
            updatedAt: new Date(),
          })
          .where(eq(githubRepositories.id, repo.id));

        const [linkedProject] = await tx
          .select()
          .from(projects)
          .where(
            and(
              eq(projects.workspaceId, params.workspaceId),
              eq(projects.githubRepoRecordId, repo.id),
            ),
          )
          .limit(1);

        if (linkedProject) {
          const overrides = new Set(linkedProject.manualOverrides ?? []);
          const nextName = overrides.has('name') ? linkedProject.name : latestRemote.name;
          const nextShortDesc = overrides.has('shortDescription')
            ? linkedProject.shortDescription
            : (latestRemote.description || analysis.summaryFromReadme || linkedProject.shortDescription).slice(0, 300);

          await tx
            .update(projects)
            .set({
              name: nextName,
              shortDescription: nextShortDesc,
              updatedAt: new Date(),
            })
            .where(eq(projects.id, linkedProject.id));

          // Replace only github_sync technologies, preserving manual ones
          await tx
            .delete(projectTechnologies)
            .where(
              and(
                eq(projectTechnologies.projectId, linkedProject.id),
                eq(projectTechnologies.source, 'github_sync'),
              ),
            );

          if (analysis.technologies.length > 0) {
            await tx.insert(projectTechnologies).values(
              analysis.technologies.map((tech, idx) => ({
                workspaceId: params.workspaceId,
                projectId: linkedProject.id,
                name: tech.name,
                category: tech.category,
                version: tech.version,
                description: `Detected from ${tech.evidenceFile}`,
                source: 'github_sync',
                sortOrder: 100 + idx,
              })),
            );
          }
        }

        await tx
          .update(githubSyncJobs)
          .set({ status: 'succeeded', completedAt: new Date(), updatedAt: new Date() })
          .where(eq(githubSyncJobs.id, jobRecord.id));
      });

      return { status: latestRemote.isArchived ? 'archived_upstream' : 'synced' };
    } catch (err) {
      await withWorkspaceContext(this.db, params.workspaceId, async (tx) => {
        const message = err instanceof Error ? err.message : 'Sync failed';
        await tx
          .update(githubRepositories)
          .set({ syncStatus: 'failed', lastSyncError: message, updatedAt: new Date() })
          .where(eq(githubRepositories.id, repo.id));
        await tx
          .update(githubSyncJobs)
          .set({
            status: 'failed',
            errorMessage: message,
            completedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(githubSyncJobs.id, jobRecord.id));
      });
      throw err;
    }
  }

  async getSyncStatus(workspaceId: string) {
    return withWorkspaceContext(this.db, workspaceId, async (tx) => {
      const [repos, jobs] = await Promise.all([
        tx
          .select()
          .from(githubRepositories)
          .where(eq(githubRepositories.workspaceId, workspaceId))
          .orderBy(desc(githubRepositories.updatedAt)),
        tx
          .select()
          .from(githubSyncJobs)
          .where(eq(githubSyncJobs.workspaceId, workspaceId))
          .orderBy(desc(githubSyncJobs.createdAt))
          .limit(20),
      ]);
      return { repositories: repos, syncJobs: jobs };
    });
  }

  async handleWebhook(params: {
    rawBody: Buffer;
    signatureHeader: string | undefined;
    deliveryId: string | undefined;
    eventType: string | undefined;
    webhookSecret: string;
    payload: {
      action?: string;
      installation?: { id?: number };
      repository?: { id?: number };
    };
  }) {
    if (
      !verifyGitHubWebhookSignature({
        rawBody: params.rawBody,
        signatureHeader: params.signatureHeader,
        secret: params.webhookSecret,
      })
    ) {
      throw new AppError(401, ERROR_CODES.WEBHOOK_INVALID, 'Invalid GitHub webhook signature');
    }

    if (!params.deliveryId || !params.eventType) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Missing webhook delivery headers');
    }

    // Idempotency check
    const existing = await this.db
      .select({ id: githubWebhookEvents.id })
      .from(githubWebhookEvents)
      .where(eq(githubWebhookEvents.deliveryId, params.deliveryId))
      .limit(1);

    if (existing[0]) {
      return { accepted: true, duplicate: true };
    }

    const installationIdNum = params.payload.installation?.id ?? null;
    let workspaceId: string | null = null;

    if (installationIdNum !== null) {
      const [inst] = await this.db
        .select({ workspaceId: githubInstallations.workspaceId })
        .from(githubInstallations)
        .where(eq(githubInstallations.installationId, installationIdNum))
        .limit(1);
      workspaceId = inst?.workspaceId ?? null;
    }

    await this.db.insert(githubWebhookEvents).values({
      workspaceId,
      installationId: installationIdNum,
      deliveryId: params.deliveryId,
      eventType: params.eventType,
      action: params.payload.action ?? null,
      payloadSummary: {
        repositoryId: params.payload.repository?.id ?? null,
      },
      status: workspaceId ? 'processed' : 'ignored',
      processedAt: new Date(),
    });

    // If matching repository exists, sync it
    if (workspaceId && params.payload.repository?.id) {
      const repoIdNum = params.payload.repository.id;
      const matchedRepo = await withWorkspaceContext(this.db, workspaceId, async (tx) => {
        const [found] = await tx
          .select({ id: githubRepositories.id })
          .from(githubRepositories)
          .where(
            and(
              eq(githubRepositories.workspaceId, workspaceId!),
              eq(githubRepositories.githubRepoId, repoIdNum),
            ),
          )
          .limit(1);
        return found ?? null;
      });

      if (matchedRepo) {
        await this.syncRepository({
          workspaceId,
          repositoryRecordId: matchedRepo.id,
          triggerType: 'webhook',
        });
      }
    }

    return { accepted: true, duplicate: false };
  }
}
