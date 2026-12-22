import type { DatabaseClient } from '@devvault/database';
import { ERROR_CODES } from '@devvault/shared';
import { AppError } from '../../middleware/error-handler.js';
import {
  ProjectRepository,
  type CreateProjectInput,
  type ProjectListParams,
  type UpdateProjectInput,
} from './project.repository.js';

export class ProjectService {
  private readonly repo: ProjectRepository;

  constructor(db: DatabaseClient) {
    this.repo = new ProjectRepository(db);
  }

  async getSummary(workspaceId: string) {
    return this.repo.getDashboardSummary(workspaceId);
  }

  async list(workspaceId: string, params: ProjectListParams) {
    return this.repo.listProjects(workspaceId, params);
  }

  async getById(workspaceId: string, projectId: string) {
    const project = await this.repo.getProjectById(workspaceId, projectId);
    if (!project) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
    }
    return project;
  }

  async create(
    workspaceId: string,
    userId: string,
    input: CreateProjectInput,
    ipAddress?: string,
  ) {
    return this.repo.createProject(workspaceId, userId, input, ipAddress);
  }

  async update(
    workspaceId: string,
    userId: string,
    projectId: string,
    input: UpdateProjectInput,
    ipAddress?: string,
  ) {
    const updated = await this.repo.updateProject(workspaceId, userId, projectId, input, ipAddress);
    if (!updated) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
    }
    return updated;
  }

  async archive(workspaceId: string, userId: string, projectId: string, ipAddress?: string) {
    const updated = await this.repo.setArchiveState(workspaceId, userId, projectId, true, ipAddress);
    if (!updated) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
    }
    return updated;
  }

  async restore(workspaceId: string, userId: string, projectId: string, ipAddress?: string) {
    const updated = await this.repo.setArchiveState(workspaceId, userId, projectId, false, ipAddress);
    if (!updated) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
    }
    return updated;
  }

  async duplicate(workspaceId: string, userId: string, projectId: string, ipAddress?: string) {
    const duplicated = await this.repo.duplicateProject(workspaceId, userId, projectId, ipAddress);
    if (!duplicated) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
    }
    return duplicated;
  }

  async delete(workspaceId: string, userId: string, projectId: string, ipAddress?: string) {
    const deleted = await this.repo.deleteProject(workspaceId, userId, projectId, ipAddress);
    if (!deleted) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
    }
    return deleted;
  }

  async addNote(
    workspaceId: string,
    userId: string,
    projectId: string,
    input: { title: string; contentMarkdown: string; isPinned: boolean },
  ) {
    const note = await this.repo.createNote(workspaceId, userId, projectId, input);
    if (!note) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
    }
    return note;
  }

  async removeNote(workspaceId: string, projectId: string, noteId: string) {
    const deleted = await this.repo.deleteNote(workspaceId, projectId, noteId);
    if (!deleted) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Note not found');
    }
    return deleted;
  }

  async addLink(
    workspaceId: string,
    projectId: string,
    input: { label: string; url: string; linkType: string; isPublic: boolean },
  ) {
    const link = await this.repo.createLink(workspaceId, projectId, input);
    if (!link) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found');
    }
    return link;
  }

  async removeLink(workspaceId: string, projectId: string, linkId: string) {
    const deleted = await this.repo.deleteLink(workspaceId, projectId, linkId);
    if (!deleted) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Link not found');
    }
    return deleted;
  }
}
