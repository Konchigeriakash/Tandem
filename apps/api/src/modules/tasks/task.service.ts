import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_ATTACHMENTS_PER_TASK,
  SOCKET_EVENTS,
  type AttachmentDTO,
  type CreateTaskInput,
  type MoveTaskInput,
  type PaginatedResponse,
  type Priority,
  type TaskCardDTO,
  type TaskDetailDTO,
  type UpdateTaskInput,
  type UserSummary,
} from '@tandem/shared';
import { env } from '../../config/env';
import { emitToProject } from '../../realtime/emitters';
import { AppError } from '../../utils/AppError';
import { computePositionBetween } from '../../utils/ordering';
import { decodeCursor, encodeCursor } from '../../utils/pagination';
import { recordActivity } from '../activity/activity.service';
import { UserModel } from '../auth/auth.model';
import { CommentModel } from '../comments/comment.model';
import { createNotification } from '../notifications/notification.service';
import { ColumnModel, ProjectModel } from '../projects/project.model';
import { toTaskCardDTO } from './task.dto';
import { MembershipModel } from '../workspaces/workspace.model';
import { TaskModel, type TaskDocument } from './task.model';
import { persistUploadedFile } from './upload';

async function validateWorkspaceAssignees(
  workspaceId: string,
  assigneeIds: string[],
): Promise<void> {
  if (assigneeIds.length === 0) return;
  const unique = Array.from(new Set(assigneeIds));
  const count = await MembershipModel.countDocuments({
    workspaceId,
    userId: { $in: unique },
  });
  if (count !== unique.length) {
    throw AppError.badRequest('One or more assignees are not members of this workspace');
  }
}

export async function toTaskDetailDTO(t: TaskDocument): Promise<TaskDetailDTO> {
  let lastEditedBy: UserSummary | null = null;
  if (t.lastEditedById) {
    const editor = await UserModel.findById(t.lastEditedById)
      .select('name email avatarUrl')
      .lean();
    if (editor) {
      lastEditedBy = {
        id: editor._id.toString(),
        name: editor.name,
        email: editor.email,
        avatarUrl: editor.avatarUrl,
      };
    }
  }

  return {
    ...toTaskCardDTO(t),
    description: t.description,
    checklist: t.checklist.map((c) => ({
      id: c.id,
      text: c.text,
      completed: c.completed,
    })),
    attachments: t.attachments.map((a) => ({
      id: a.id,
      filename: a.filename,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      url: attachmentDownloadUrl(t._id.toString(), a.id),
      uploadedBy: a.uploadedBy.toString(),
      uploadedAt: a.uploadedAt.toISOString(),
    })),
    lastEditedBy,
  };
}

export async function createTask(
  projectId: string,
  actorId: string,
  actorName: string,
  input: CreateTaskInput,
): Promise<TaskDetailDTO> {
  const column = await ColumnModel.findOne({ _id: input.columnId, projectId }).lean();
  if (!column) {
    throw AppError.badRequest('Target column does not belong to this project');
  }

  const project = await ProjectModel.findByIdAndUpdate(
    projectId,
    { $inc: { taskCounter: 1 } },
    { new: true },
  );
  if (!project) {
    throw AppError.notFound('Project not found');
  }

  await validateWorkspaceAssignees(project.workspaceId.toString(), input.assigneeIds);

  const lastTask = await TaskModel.findOne({ projectId, columnId: column._id })
    .sort({ position: -1, _id: -1 })
    .select('position')
    .lean();

  const position = computePositionBetween(lastTask?.position ?? null, null);
  const number = project.taskCounter;
  const key = `${project.key}-${number}`;
  const completedAt = column.category === 'done' ? new Date() : null;

  const task = await TaskModel.create({
    workspaceId: project.workspaceId,
    projectId: project._id,
    columnId: column._id,
    number,
    key,
    title: input.title,
    description: input.description ?? '',
    assigneeIds: input.assigneeIds,
    reporterId: actorId,
    priority: input.priority,
    labels: input.labels,
    dueDate: input.dueDate ? new Date(input.dueDate) : null,
    position,
    version: 1,
    completedAt,
    lastEditedById: actorId,
    checklist: input.checklist,
  });

  const detail = await toTaskDetailDTO(task);
  const card = toTaskCardDTO(task);

  await recordActivity({
    projectId,
    taskId: detail.id,
    actorId,
    type: 'task.created',
    meta: { key: detail.key, title: detail.title, columnName: column.name },
  });

  // Notify assignees (except actor)
  await Promise.all(
    input.assigneeIds
      .filter((uid) => uid !== actorId)
      .map((uid) =>
        createNotification({
          userId: uid,
          type: 'assignment',
          refs: {
            workspaceId: project.workspaceId.toString(),
            projectId,
            taskId: detail.id,
            taskKey: detail.key,
            taskTitle: detail.title,
            actorName,
          },
        }),
      ),
  );

  emitToProject(projectId, SOCKET_EVENTS.TASK_CREATED, {
    actorId,
    clientMutationId: input.clientMutationId,
    data: card,
  });

  return detail;
}

export async function getTaskById(taskId: string): Promise<TaskDetailDTO> {
  const task = await TaskModel.findById(taskId);
  if (!task) {
    throw AppError.notFound('Task not found');
  }
  return toTaskDetailDTO(task);
}

export async function updateTask(
  taskId: string,
  actorId: string,
  actorName: string,
  input: UpdateTaskInput,
): Promise<TaskDetailDTO> {
  const existing = await TaskModel.findById(taskId);
  if (!existing) {
    throw AppError.notFound('Task not found');
  }

  if (input.assigneeIds !== undefined) {
    await validateWorkspaceAssignees(existing.workspaceId.toString(), input.assigneeIds);
  }

  const updates: Record<string, unknown> = {
    lastEditedById: actorId,
  };
  if (input.title !== undefined) updates.title = input.title;
  if (input.description !== undefined) updates.description = input.description;
  if (input.assigneeIds !== undefined) updates.assigneeIds = input.assigneeIds;
  if (input.priority !== undefined) updates.priority = input.priority;
  if (input.labels !== undefined) updates.labels = input.labels;
  if (input.dueDate !== undefined) {
    updates.dueDate = input.dueDate ? new Date(input.dueDate) : null;
    updates.dueSoonNotifiedAt = null;
  }
  if (input.checklist !== undefined) updates.checklist = input.checklist;

  const updated = await TaskModel.findOneAndUpdate(
    { _id: taskId, version: input.version },
    { $set: updates, $inc: { version: 1 } },
    { new: true },
  );

  if (!updated) {
    const latestDoc = await TaskModel.findById(taskId);
    if (!latestDoc) {
      throw AppError.notFound('Task not found');
    }
    const latest = await toTaskDetailDTO(latestDoc);
    const editorName = latest.lastEditedBy?.name ?? 'another teammate';
    throw AppError.conflict(
      `Updated by ${editorName}, review changes`,
      { latest },
      'VERSION_CONFLICT',
    );
  }

  const detail = await toTaskDetailDTO(updated);
  const projectId = updated.projectId.toString();

  await recordActivity({
    projectId,
    taskId: detail.id,
    actorId,
    type: 'task.updated',
    meta: {
      key: detail.key,
      fields: Object.keys(updates).filter((k) => k !== 'lastEditedById' && k !== 'dueSoonNotifiedAt'),
    },
  });

  if (input.assigneeIds) {
    const previousAssignees = new Set(existing.assigneeIds.map((id) => id.toString()));
    const newlyAdded = input.assigneeIds.filter((id) => !previousAssignees.has(id) && id !== actorId);
    await Promise.all(
      newlyAdded.map((uid) =>
        createNotification({
          userId: uid,
          type: 'assignment',
          refs: {
            workspaceId: updated.workspaceId.toString(),
            projectId,
            taskId: detail.id,
            taskKey: detail.key,
            taskTitle: detail.title,
            actorName,
          },
        }),
      ),
    );
  }

  emitToProject(projectId, SOCKET_EVENTS.TASK_UPDATED, {
    actorId,
    clientMutationId: input.clientMutationId,
    data: detail,
  });

  return detail;
}

/**
 * Last-write-wins for card moves; server computes fractional position from neighbors.
 */
export async function moveTask(
  taskId: string,
  actorId: string,
  input: MoveTaskInput,
): Promise<TaskCardDTO> {
  const task = await TaskModel.findById(taskId);
  if (!task) {
    throw AppError.notFound('Task not found');
  }

  const projectId = task.projectId.toString();
  const [fromColumn, toColumn] = await Promise.all([
    ColumnModel.findById(task.columnId).select('name category').lean(),
    ColumnModel.findOne({ _id: input.toColumnId, projectId }).select('name category').lean(),
  ]);

  if (!toColumn) {
    throw AppError.badRequest('Destination column does not belong to this project');
  }

  const [beforeTask, afterTask] = await Promise.all([
    input.beforeTaskId && input.beforeTaskId !== taskId
      ? TaskModel.findOne({ _id: input.beforeTaskId, projectId, columnId: input.toColumnId })
          .select('position')
          .lean()
      : null,
    input.afterTaskId && input.afterTaskId !== taskId
      ? TaskModel.findOne({ _id: input.afterTaskId, projectId, columnId: input.toColumnId })
          .select('position')
          .lean()
      : null,
  ]);

  let beforePos = beforeTask?.position ?? null;
  const afterPos = afterTask?.position ?? null;

  if (!input.beforeTaskId && !input.afterTaskId) {
    const lastInCol = await TaskModel.findOne({
      projectId,
      columnId: input.toColumnId,
      _id: { $ne: taskId },
    })
      .sort({ position: -1, _id: -1 })
      .select('position')
      .lean();
    beforePos = lastInCol?.position ?? null;
  }

  const position = computePositionBetween(beforePos, afterPos);
  const fromColumnId = task.columnId.toString();

  let completedAt = task.completedAt;
  if (toColumn.category === 'done' && !completedAt) {
    completedAt = new Date();
  } else if (toColumn.category !== 'done' && fromColumn?.category === 'done') {
    completedAt = null;
  }

  task.columnId = toColumn._id;
  task.position = position;
  task.completedAt = completedAt;
  await task.save();

  const card = toTaskCardDTO(task);

  await recordActivity({
    projectId,
    taskId: card.id,
    actorId,
    type: 'task.moved',
    meta: {
      key: card.key,
      fromColumnId,
      fromColumnName: fromColumn?.name ?? '',
      toColumnId: toColumn._id.toString(),
      toColumnName: toColumn.name,
    },
  });

  emitToProject(projectId, SOCKET_EVENTS.TASK_MOVED, {
    actorId,
    clientMutationId: input.clientMutationId,
    data: card,
  });

  return card;
}

export async function deleteTask(taskId: string, actorId: string): Promise<void> {
  const task = await TaskModel.findById(taskId);
  if (!task) {
    throw AppError.notFound('Task not found');
  }

  const projectId = task.projectId.toString();
  await Promise.all([
    CommentModel.deleteMany({ taskId }),
    TaskModel.deleteOne({ _id: taskId }),
  ]);

  await recordActivity({
    projectId,
    taskId: null,
    actorId,
    type: 'task.deleted',
    meta: { key: task.key, title: task.title },
  });

  emitToProject(projectId, SOCKET_EVENTS.TASK_DELETED, {
    actorId,
    data: { id: taskId, projectId },
  });
}

export async function listFilteredTasks(params: {
  projectId: string;
  assignee?: string;
  label?: string;
  priority?: Priority;
  due?: 'overdue' | 'soon' | 'none';
  q?: string;
  cursor?: string;
  limit: number;
}): Promise<PaginatedResponse<TaskCardDTO>> {
  const filter: Record<string, unknown> = { projectId: params.projectId };

  if (params.assignee) {
    filter.assigneeIds = params.assignee;
  }
  if (params.label) {
    filter['labels.name'] = params.label;
  }
  if (params.priority) {
    filter.priority = params.priority;
  }
  if (params.due) {
    const now = new Date();
    if (params.due === 'overdue') {
      filter.dueDate = { $lt: now };
      filter.completedAt = null;
    } else if (params.due === 'soon') {
      const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
      filter.dueDate = { $gte: now, $lte: in48h };
      filter.completedAt = null;
    } else if (params.due === 'none') {
      filter.dueDate = null;
    }
  }
  if (params.q) {
    const escaped = params.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ title: regex }, { key: regex }, { description: regex }];
  }

  const decoded = decodeCursor(params.cursor);
  if (decoded) {
    const cursorFilter = {
      $or: [
        { position: { $gt: decoded.v } },
        { position: decoded.v, _id: { $gt: decoded.id } },
      ],
    };
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, cursorFilter];
      delete filter.$or;
    } else {
      Object.assign(filter, cursorFilter);
    }
  }

  const docs = await TaskModel.find(filter)
    .sort({ position: 1, _id: 1 })
    .limit(params.limit + 1)
    .exec();

  const hasMore = docs.length > params.limit;
  const slice = hasMore ? docs.slice(0, params.limit) : docs;
  const items = slice.map(toTaskCardDTO);
  const last = slice[slice.length - 1];

  return {
    items,
    nextCursor: hasMore && last ? encodeCursor({ v: last.position, id: last._id.toString() }) : null,
  };
}

function attachmentDownloadUrl(taskId: string, attachmentId: string): string {
  return `/api/v1/tasks/${taskId}/attachments/${attachmentId}/download`;
}

export async function getAttachmentDownload(taskId: string, attachmentId: string) {
  const task = await TaskModel.findById(taskId).select('attachments').lean();
  const attachment = task?.attachments.find((item) => item.id === attachmentId);
  if (!attachment) throw AppError.notFound('Attachment not found');

  let bytes: Buffer;
  if (attachment.url.startsWith('/uploads/')) {
    const filename = path.basename(attachment.url);
    try {
      bytes = await fs.promises.readFile(path.resolve(process.cwd(), env.UPLOAD_DIR, filename));
    } catch {
      throw AppError.notFound('Attachment file not found');
    }
  } else {
    const url = new URL(attachment.url);
    if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' || url.username || url.password || url.port) {
      throw AppError.notFound('Attachment file not found');
    }
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!response.ok || !response.body) throw AppError.notFound('Attachment file not found');
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > env.MAX_ATTACHMENT_BYTES) throw AppError.badRequest('Attachment exceeds size limit');
        chunks.push(value);
      }
      bytes = Buffer.concat(chunks);
    } finally {
      await reader.cancel();
    }
  }
  return { filename: attachment.filename, bytes };
}

export async function addTaskAttachment(
  taskId: string,
  actorId: string,
  file: Express.Multer.File,
): Promise<AttachmentDTO> {
  const existing = await TaskModel.findById(taskId).select('attachments');
  if (!existing) {
    await fs.promises.unlink(file.path).catch(() => undefined);
    throw AppError.notFound('Task not found');
  }

  if (existing.attachments.length >= MAX_ATTACHMENTS_PER_TASK) {
    await fs.promises.unlink(file.path).catch(() => undefined);
    throw AppError.badRequest(`Maximum of ${MAX_ATTACHMENTS_PER_TASK} attachments per task reached`);
  }

  const url = await persistUploadedFile(file);
  const attachmentId = crypto.randomUUID();
  const uploadedAt = new Date();

  const task = await TaskModel.findOneAndUpdate(
    { _id: taskId, [`attachments.${MAX_ATTACHMENTS_PER_TASK - 1}`]: { $exists: false } },
    {
      $push: { attachments: { id: attachmentId, filename: file.originalname, mimeType: file.mimetype,
        sizeBytes: file.size, url, uploadedBy: actorId, uploadedAt } },
      $inc: { version: 1 },
      $set: { lastEditedById: actorId },
    },
    { new: true },
  );
  if (!task) {
    if (url.startsWith('/uploads/')) await fs.promises.unlink(file.path).catch(() => undefined);
    throw AppError.conflict('Attachment limit reached or task no longer exists');
  }

  const dto: AttachmentDTO = {
    id: attachmentId,
    filename: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    url: attachmentDownloadUrl(taskId, attachmentId),
    uploadedBy: actorId,
    uploadedAt: uploadedAt.toISOString(),
  };

  const projectId = task.projectId.toString();
  await recordActivity({
    projectId,
    taskId: task._id.toString(),
    actorId,
    type: 'attachment.added',
    meta: { key: task.key, filename: dto.filename },
  });

  const detail = await toTaskDetailDTO(task);
  emitToProject(projectId, SOCKET_EVENTS.TASK_UPDATED, {
    actorId,
    data: detail,
  });

  return dto;
}

export async function deleteTaskAttachment(
  taskId: string,
  attachmentId: string,
  actorId: string,
): Promise<void> {
  const previous = await TaskModel.findOneAndUpdate(
    { _id: taskId, 'attachments.id': attachmentId },
    { $pull: { attachments: { id: attachmentId } }, $inc: { version: 1 }, $set: { lastEditedById: actorId } },
    { new: false },
  );
  const removed = previous?.attachments.find((item) => item.id === attachmentId);
  if (!previous || !removed) throw AppError.notFound('Attachment not found');
  const task = await TaskModel.findById(taskId);
  if (!task) return;

  if (removed.url.startsWith('/uploads/')) {
    const filename = path.basename(removed.url);
    const localPath = path.resolve(process.cwd(), env.UPLOAD_DIR, filename);
    await fs.promises.unlink(localPath).catch(() => undefined);
  }

  const projectId = task.projectId.toString();
  await recordActivity({
    projectId,
    taskId: task._id.toString(),
    actorId,
    type: 'attachment.deleted',
    meta: { key: task.key, filename: removed.filename },
  });

  const detail = await toTaskDetailDTO(task);
  emitToProject(projectId, SOCKET_EVENTS.TASK_UPDATED, {
    actorId,
    data: detail,
  });
}
