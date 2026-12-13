import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ROLE_RANK, type Role } from '@tandem/shared';
import { MembershipModel } from '../modules/workspaces/workspace.model';
import { ColumnModel, ProjectModel } from '../modules/projects/project.model';
import { TaskModel } from '../modules/tasks/task.model';
import { AppError } from '../utils/AppError';
import { asyncHandler, param } from '../utils/asyncHandler';

export type ResourceSource = 'workspace' | 'project' | 'projectQuery' | 'column' | 'task';

async function resolveWorkspaceId(req: Request, source: ResourceSource): Promise<string> {
  if (source === 'workspace') {
    const id = param(req, 'id') || param(req, 'workspaceId');
    if (!id || !mongoose.isValidObjectId(id)) {
      throw AppError.badRequest('Invalid workspace ID');
    }
    return id;
  }

  if (source === 'project' || source === 'projectQuery') {
    const projectId =
      source === 'projectQuery'
        ? String(req.query.projectId || '')
        : param(req, 'id') || param(req, 'projectId');
    if (!projectId || !mongoose.isValidObjectId(projectId)) {
      throw AppError.badRequest('Invalid project ID');
    }
    const project = await ProjectModel.findById(projectId).select('workspaceId').lean();
    if (!project) {
      throw AppError.notFound('Project not found');
    }
    req.resolvedProjectId = projectId;
    return project.workspaceId.toString();
  }

  if (source === 'column') {
    const columnId = param(req, 'id');
    if (!columnId || !mongoose.isValidObjectId(columnId)) {
      throw AppError.badRequest('Invalid column ID');
    }
    const column = await ColumnModel.findById(columnId).select('projectId').lean();
    if (!column) {
      throw AppError.notFound('Column not found');
    }
    const project = await ProjectModel.findById(column.projectId).select('workspaceId').lean();
    if (!project) {
      throw AppError.notFound('Project not found');
    }
    req.resolvedProjectId = column.projectId.toString();
    return project.workspaceId.toString();
  }

  if (source === 'task') {
    const taskId = param(req, 'id');
    if (!taskId || !mongoose.isValidObjectId(taskId)) {
      throw AppError.badRequest('Invalid task ID');
    }
    const task = await TaskModel.findById(taskId).select('workspaceId projectId').lean();
    if (!task) {
      throw AppError.notFound('Task not found');
    }
    req.resolvedProjectId = task.projectId.toString();
    return task.workspaceId.toString();
  }

  throw AppError.badRequest('Unsupported resource source');
}

export function requireRole(minRole: Role, source: ResourceSource = 'workspace') {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      throw AppError.unauthorized();
    }

    const workspaceId = await resolveWorkspaceId(req, source);
    const membership = await MembershipModel.findOne({
      workspaceId,
      userId: req.user.id,
    }).lean();

    if (!membership) {
      throw AppError.forbidden('You do not have access to this workspace');
    }

    if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
      throw AppError.forbidden(`Requires ${minRole} role or higher`);
    }

    req.workspaceId = workspaceId;
    req.membership = {
      id: membership._id.toString(),
      workspaceId,
      userId: req.user.id,
      role: membership.role,
    };

    next();
  });
}
