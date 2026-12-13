import type { z } from 'zod';
import type {
  ActivityType,
  ColumnCategory,
  InviteStatus,
  NotificationType,
  Priority,
  Role,
} from './constants';
import type {
  checklistItemSchema,
  createColumnSchema,
  createCommentSchema,
  createInviteSchema,
  createProjectSchema,
  createTaskSchema,
  createWorkspaceSchema,
  labelSchema,
  loginSchema,
  moveColumnSchema,
  moveTaskSchema,
  registerSchema,
  updateColumnSchema,
  updateTaskSchema,
} from './schemas';

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CreateColumnInput = z.infer<typeof createColumnSchema>;
export type UpdateColumnInput = z.infer<typeof updateColumnSchema>;
export type MoveColumnInput = z.infer<typeof moveColumnSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type MoveTaskInput = z.infer<typeof moveTaskSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type ChecklistItem = z.infer<typeof checklistItemSchema>;
export type TaskLabel = z.infer<typeof labelSchema>;

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
}

export interface WorkspaceDTO {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  role: Role;
  createdAt: string;
}

export interface WorkspaceMemberDTO {
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  role: Role;
  joinedAt: string;
}

export interface InviteDTO {
  id: string;
  workspaceId: string;
  email: string;
  role: Role;
  status: InviteStatus;
  expiresAt: string;
  token?: string;
}

export interface ProjectDTO {
  id: string;
  workspaceId: string;
  name: string;
  key: string;
  description?: string;
  taskCounter: number;
  archived: boolean;
  createdAt: string;
}

export interface ColumnDTO {
  id: string;
  projectId: string;
  name: string;
  position: string;
  category: ColumnCategory;
  wipLimit?: number | null;
}

export interface AttachmentDTO {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface TaskCardDTO {
  id: string;
  projectId: string;
  columnId: string;
  number: number;
  key: string;
  title: string;
  assigneeIds: string[];
  reporterId: string;
  priority: Priority;
  labels: TaskLabel[];
  dueDate: string | null;
  position: string;
  version: number;
  completedAt: string | null;
  checklistCount: number;
  checklistCompletedCount: number;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetailDTO extends TaskCardDTO {
  description: string;
  checklist: ChecklistItem[];
  attachments: AttachmentDTO[];
  lastEditedBy?: UserSummary | null;
}

export interface BoardResponseDTO {
  project: ProjectDTO;
  role: Role;
  columns: ColumnDTO[];
  tasks: TaskCardDTO[];
  members: WorkspaceMemberDTO[];
}

export interface CommentDTO {
  id: string;
  taskId: string;
  authorId: string;
  author?: UserSummary;
  body: string;
  mentions: string[];
  editedAt: string | null;
  createdAt: string;
}

export interface ActivityDTO {
  id: string;
  projectId: string;
  taskId?: string | null;
  actorId: string;
  actor?: UserSummary;
  type: ActivityType;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationDTO {
  id: string;
  userId: string;
  type: NotificationType;
  refs: {
    workspaceId?: string;
    projectId?: string;
    taskId?: string;
    taskKey?: string;
    taskTitle?: string;
    actorName?: string;
    message?: string;
  };
  readAt: string | null;
  createdAt: string;
}

export interface ProjectStatsDTO {
  totalTasks: number;
  overdueCount: number;
  byCategory: Array<{ category: ColumnCategory; count: number }>;
  byPriority: Array<{ priority: Priority; count: number }>;
  completedPerDay: Array<{ date: string; count: number }>;
  workloadPerAssignee: Array<{ userId: string; name: string; count: number }>;
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
}

export interface PresenceUser {
  userId: string;
  name: string;
  avatarUrl?: string | null;
}

export interface RealtimeEnvelope<T> {
  actorId: string;
  clientMutationId?: string;
  data: T;
}
