import type { TaskCardDTO } from '@tandem/shared';
import type { TaskDocument } from './task.model';

export type TaskCardSource = Pick<TaskDocument,
  '_id' | 'projectId' | 'columnId' | 'number' | 'key' | 'title' | 'assigneeIds' | 'reporterId' |
  'priority' | 'labels' | 'dueDate' | 'position' | 'version' | 'completedAt' | 'checklist' |
  'attachments' | 'createdAt' | 'updatedAt'>;

export function toTaskCardDTO(t: TaskCardSource): TaskCardDTO {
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
