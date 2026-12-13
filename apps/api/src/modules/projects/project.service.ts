import mongoose from 'mongoose';
import {
  SOCKET_EVENTS,
  type BoardResponseDTO,
  type ColumnCategory,
  type ColumnDTO,
  type CreateColumnInput,
  type CreateProjectInput,
  type MoveColumnInput,
  type Priority,
  type ProjectDTO,
  type ProjectStatsDTO,
  type Role,
  type TaskCardDTO,
  type UpdateColumnInput,
} from '@tandem/shared';
import { emitToProject } from '../../realtime/emitters';
import { AppError } from '../../utils/AppError';
import { computePositionBetween } from '../../utils/ordering';
import { recordActivity } from '../activity/activity.service';
import { CommentModel } from '../comments/comment.model';
import { ActivityModel } from '../activity/activity.model';
import { TaskModel, type TaskDocument } from '../tasks/task.model';
import { listWorkspaceMembers } from '../workspaces/workspace.service';
import { ColumnModel, ProjectModel, type ColumnDocument, type ProjectDocument } from './project.model';

export function toProjectDTO(p: ProjectDocument): ProjectDTO {
  return {
    id: p._id.toString(),
    workspaceId: p.workspaceId.toString(),
    name: p.name,
    key: p.key,
    description: p.description,
    taskCounter: p.taskCounter,
    archived: p.archived,
    createdAt: p.createdAt.toISOString(),
  };
}

export function toColumnDTO(c: ColumnDocument): ColumnDTO {
  return {
    id: c._id.toString(),
    projectId: c.projectId.toString(),
    name: c.name,
    position: c.position,
    category: c.category,
    wipLimit: c.wipLimit ?? null,
  };
}

export function toTaskCardDTO(t: TaskDocument): TaskCardDTO {
  return {
    id: t._id.toString(),
    projectId: t.projectId.toString(),
    columnId: t.columnId.toString(),
    number: t.number,
    key: t.key,
    title: t.title,
    assigneeIds: t.assigneeIds.map((id) => id.toString()),
    reporterId: t.reporterId.toString(),
    priority: t.priority,
    labels: t.labels.map((l) => ({ name: l.name, color: l.color })),
    dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    position: t.position,
    version: t.version,
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    checklistCount: t.checklist.length,
    checklistCompletedCount: t.checklist.filter((c) => c.completed).length,
    attachmentCount: t.attachments.length,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export async function createProject(
  workspaceId: string,
  actorId: string,
  input: CreateProjectInput,
): Promise<ProjectDTO> {
  const existing = await ProjectModel.findOne({ workspaceId, key: input.key }).lean();
  if (existing) {
    throw AppError.conflict(`Project key "${input.key}" already exists in this workspace`);
  }

  const project = await ProjectModel.create({
    workspaceId,
    name: input.name,
    key: input.key,
    description: input.description ?? '',
  });

  const pos1 = computePositionBetween(null, null);
  const pos2 = computePositionBetween(pos1, null);
  const pos3 = computePositionBetween(pos2, null);

  await ColumnModel.insertMany([
    { projectId: project._id, name: 'To Do', position: pos1, category: 'todo' },
    { projectId: project._id, name: 'In Progress', position: pos2, category: 'in_progress' },
    { projectId: project._id, name: 'Done', position: pos3, category: 'done' },
  ]);

  await recordActivity({
    projectId: project._id.toString(),
    actorId,
    type: 'project.created',
    meta: { name: project.name, key: project.key },
  });

  return toProjectDTO(project);
}

export async function listWorkspaceProjects(workspaceId: string): Promise<ProjectDTO[]> {
  const projects = await ProjectModel.find({ workspaceId, archived: false })
    .sort({ createdAt: 1 })
    .exec();
  return projects.map(toProjectDTO);
}

export async function deleteProject(projectId: string): Promise<void> {
  const tasks = await TaskModel.find({ projectId }).select('_id').lean();
  const taskIds = tasks.map((t) => t._id);

  await Promise.all([
    CommentModel.deleteMany({ taskId: { $in: taskIds } }),
    ActivityModel.deleteMany({ projectId }),
    TaskModel.deleteMany({ projectId }),
    ColumnModel.deleteMany({ projectId }),
    ProjectModel.deleteOne({ _id: projectId }),
  ]);
}

export async function getProjectBoard(projectId: string, role: Role): Promise<BoardResponseDTO> {
  const project = await ProjectModel.findById(projectId);
  if (!project) {
    throw AppError.notFound('Project not found');
  }

  const [columns, tasks, members] = await Promise.all([
    ColumnModel.find({ projectId }).sort({ position: 1, _id: 1 }).exec(),
    TaskModel.find({ projectId })
      .select('-description -checklist.text')
      .sort({ position: 1, _id: 1 })
      .exec(),
    listWorkspaceMembers(project.workspaceId.toString()),
  ]);

  return {
    project: toProjectDTO(project),
    role,
    columns: columns.map(toColumnDTO),
    tasks: tasks.map(toTaskCardDTO),
    members,
  };
}

export async function createColumn(
  projectId: string,
  actorId: string,
  input: CreateColumnInput,
): Promise<ColumnDTO> {
  const lastColumn = await ColumnModel.findOne({ projectId })
    .sort({ position: -1, _id: -1 })
    .select('position')
    .lean();

  const position = computePositionBetween(lastColumn?.position ?? null, null);

  const column = await ColumnModel.create({
    projectId,
    name: input.name,
    category: input.category,
    position,
    wipLimit: input.wipLimit ?? null,
  });

  const dto = toColumnDTO(column);

  await recordActivity({
    projectId,
    actorId,
    type: 'column.created',
    meta: { columnId: dto.id, name: dto.name, category: dto.category },
  });

  emitToProject(projectId, SOCKET_EVENTS.COLUMN_CREATED, {
    actorId,
    data: dto,
  });

  return dto;
}

export async function updateColumn(
  columnId: string,
  actorId: string,
  input: UpdateColumnInput,
): Promise<ColumnDTO> {
  const existing = await ColumnModel.findById(columnId);
  if (!existing) {
    throw AppError.notFound('Column not found');
  }

  const prevCategory = existing.category;
  if (input.name !== undefined) existing.name = input.name;
  if (input.category !== undefined) existing.category = input.category;
  if (input.wipLimit !== undefined) existing.wipLimit = input.wipLimit;

  await existing.save();

  if (input.category && input.category !== prevCategory) {
    if (input.category === 'done') {
      await TaskModel.updateMany(
        { columnId: existing._id, completedAt: null },
        { $set: { completedAt: new Date() } },
      );
    } else if (prevCategory === 'done') {
      await TaskModel.updateMany(
        { columnId: existing._id },
        { $set: { completedAt: null } },
      );
    }
  }

  const dto = toColumnDTO(existing);

  await recordActivity({
    projectId: existing.projectId.toString(),
    actorId,
    type: 'column.updated',
    meta: { columnId: dto.id, name: dto.name, category: dto.category },
  });

  emitToProject(existing.projectId.toString(), SOCKET_EVENTS.COLUMN_UPDATED, {
    actorId,
    data: dto,
  });

  return dto;
}

export async function moveColumn(
  columnId: string,
  actorId: string,
  input: MoveColumnInput,
): Promise<ColumnDTO> {
  const column = await ColumnModel.findById(columnId);
  if (!column) {
    throw AppError.notFound('Column not found');
  }

  const projectId = column.projectId.toString();

  const [beforeCol, afterCol] = await Promise.all([
    input.beforeColumnId
      ? ColumnModel.findOne({ _id: input.beforeColumnId, projectId }).select('position').lean()
      : null,
    input.afterColumnId
      ? ColumnModel.findOne({ _id: input.afterColumnId, projectId }).select('position').lean()
      : null,
  ]);

  column.position = computePositionBetween(beforeCol?.position, afterCol?.position);
  await column.save();

  const dto = toColumnDTO(column);

  await recordActivity({
    projectId,
    actorId,
    type: 'column.moved',
    meta: { columnId: dto.id, name: dto.name },
  });

  emitToProject(projectId, SOCKET_EVENTS.COLUMN_MOVED, {
    actorId,
    clientMutationId: input.clientMutationId,
    data: dto,
  });

  return dto;
}

export async function deleteColumn(columnId: string, actorId: string): Promise<void> {
  const column = await ColumnModel.findById(columnId);
  if (!column) {
    throw AppError.notFound('Column not found');
  }

  const taskCount = await TaskModel.countDocuments({ columnId });
  if (taskCount > 0) {
    throw AppError.badRequest(
      'Cannot delete a column that still contains tasks. Move or delete its tasks first.',
    );
  }

  const projectId = column.projectId.toString();
  await ColumnModel.deleteOne({ _id: columnId });

  await recordActivity({
    projectId,
    actorId,
    type: 'column.deleted',
    meta: { columnId, name: column.name },
  });

  emitToProject(projectId, SOCKET_EVENTS.COLUMN_DELETED, {
    actorId,
    data: { id: columnId, projectId },
  });
}

export async function getProjectStats(projectId: string): Promise<ProjectStatsDTO> {
  const projObjId = new mongoose.Types.ObjectId(projectId);
  const now = new Date();
  const fourteenDaysAgo = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);
  fourteenDaysAgo.setUTCHours(0, 0, 0, 0);

  const project = await ProjectModel.findById(projectId).select('workspaceId').lean();
  if (!project) {
    throw AppError.notFound('Project not found');
  }

  const [
    totalTasks,
    overdueCount,
    categoryAgg,
    priorityAgg,
    completedAgg,
    workloadAgg,
    members,
  ] = await Promise.all([
    TaskModel.countDocuments({ projectId: projObjId }),
    TaskModel.countDocuments({
      projectId: projObjId,
      dueDate: { $lt: now },
      completedAt: null,
    }),
    TaskModel.aggregate<{ _id: ColumnCategory; count: number }>([
      { $match: { projectId: projObjId } },
      {
        $lookup: {
          from: 'columns',
          localField: 'columnId',
          foreignField: '_id',
          as: 'col',
        },
      },
      { $unwind: { path: '$col', preserveNullAndEmptyArrays: false } },
      { $group: { _id: '$col.category', count: { $sum: 1 } } },
    ]),
    TaskModel.aggregate<{ _id: Priority; count: number }>([
      { $match: { projectId: projObjId } },
      { $group: { _id: '$priority', count: { $sum: 1 } } },
    ]),
    TaskModel.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          projectId: projObjId,
          completedAt: { $gte: fourteenDaysAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    TaskModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { projectId: projObjId, completedAt: null } },
      { $unwind: '$assigneeIds' },
      { $group: { _id: '$assigneeIds', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    listWorkspaceMembers(project.workspaceId.toString()),
  ]);

  const categoryMap = new Map<ColumnCategory, number>(categoryAgg.map((c) => [c._id, c.count]));
  const byCategory: ProjectStatsDTO['byCategory'] = (['todo', 'in_progress', 'done'] as const).map(
    (category) => ({
      category,
      count: categoryMap.get(category) ?? 0,
    }),
  );

  const priorityMap = new Map<Priority, number>(priorityAgg.map((p) => [p._id, p.count]));
  const byPriority: ProjectStatsDTO['byPriority'] = (
    ['urgent', 'high', 'medium', 'low'] as const
  ).map((priority) => ({
    priority,
    count: priorityMap.get(priority) ?? 0,
  }));

  // Build continuous 14-day timeline
  const completedMap = new Map<string, number>(completedAgg.map((d) => [d._id, d.count]));
  const completedPerDay: ProjectStatsDTO['completedPerDay'] = [];
  for (let i = 0; i < 14; i++) {
    const day = new Date(fourteenDaysAgo.getTime() + i * 24 * 60 * 60 * 1000);
    const key = day.toISOString().slice(0, 10);
    completedPerDay.push({ date: key, count: completedMap.get(key) ?? 0 });
  }

  const memberNameMap = new Map(members.map((m) => [m.userId, m.name]));
  const workloadPerAssignee: ProjectStatsDTO['workloadPerAssignee'] = workloadAgg.map((w) => ({
    userId: w._id.toString(),
    name: memberNameMap.get(w._id.toString()) ?? 'Unknown',
    count: w.count,
  }));

  return {
    totalTasks,
    overdueCount,
    byCategory,
    byPriority,
    completedPerDay,
    workloadPerAssignee,
  };
}
