export const ROLES = ['viewer', 'member', 'admin', 'owner'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_RANK: Record<Role, number> = {
  viewer: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export const ASSIGNABLE_ROLES = ['viewer', 'member', 'admin'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const COLUMN_CATEGORIES = ['todo', 'in_progress', 'done'] as const;
export type ColumnCategory = (typeof COLUMN_CATEGORIES)[number];

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const INVITE_STATUSES = ['pending', 'accepted', 'expired', 'revoked'] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];

export const ACTIVITY_TYPES = [
  'project.created',
  'column.created',
  'column.updated',
  'column.moved',
  'column.deleted',
  'task.created',
  'task.updated',
  'task.moved',
  'task.deleted',
  'comment.added',
  'attachment.added',
  'attachment.deleted',
  'member.joined',
  'member.role_updated',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const NOTIFICATION_TYPES = ['mention', 'assignment', 'due_soon'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
] as const;

export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ATTACHMENTS_PER_TASK = 10;

export const SOCKET_EVENTS = {
  PROJECT_JOIN: 'project:join',
  PROJECT_LEAVE: 'project:leave',
  TYPING_START: 'typing:start',
  TYPING_STOP: 'typing:stop',
  TYPING_UPDATE: 'typing:update',
  PRESENCE_UPDATE: 'presence:update',
  TASK_CREATED: 'task:created',
  TASK_UPDATED: 'task:updated',
  TASK_MOVED: 'task:moved',
  TASK_DELETED: 'task:deleted',
  COLUMN_CREATED: 'column:created',
  COLUMN_UPDATED: 'column:updated',
  COLUMN_MOVED: 'column:moved',
  COLUMN_DELETED: 'column:deleted',
  COMMENT_ADDED: 'comment:added',
  NOTIFICATION_NEW: 'notification:new',
} as const;
