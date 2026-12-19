import { z } from 'zod';
import {
  ASSIGNABLE_ROLES,
  COLUMN_CATEGORIES,
  PRIORITIES,
} from './constants';

const objectIdRegex = /^[a-f\d]{24}$/i;
export const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ID format');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .refine((password) => new TextEncoder().encode(password).length <= 72, 'Password must be at most 72 UTF-8 bytes'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128)
    .refine((password) => new TextEncoder().encode(password).length <= 72, 'Password must be at most 72 UTF-8 bytes'),
});

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
    .min(2)
    .max(40)
    .optional(),
});

export const createInviteSchema = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  role: z.enum(ASSIGNABLE_ROLES).default('member'),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(ASSIGNABLE_ROLES),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(80),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, 'Key must be 2-10 uppercase alphanumeric characters starting with a letter'),
  description: z.string().trim().max(500).optional(),
});

export const createColumnSchema = z.object({
  name: z.string().trim().min(1, 'Column name is required').max(50),
  category: z.enum(COLUMN_CATEGORIES).default('todo'),
  wipLimit: z.number().int().min(1).max(100).nullable().optional(),
});

export const updateColumnSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  category: z.enum(COLUMN_CATEGORIES).optional(),
  wipLimit: z.number().int().min(1).max(100).nullable().optional(),
});

export const moveColumnSchema = z.object({
  beforeColumnId: objectIdSchema.nullable().optional(),
  afterColumnId: objectIdSchema.nullable().optional(),
  clientMutationId: z.string().max(64).optional(),
});

export const checklistItemSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().min(1).max(200),
  completed: z.boolean().default(false),
});

export const labelSchema = z.object({
  name: z.string().trim().min(1).max(30),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a hex code'),
});

export const createTaskSchema = z.object({
  columnId: objectIdSchema,
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().max(20000).optional().default(''),
  assigneeIds: z.array(objectIdSchema).max(20).optional().default([]),
  priority: z.enum(PRIORITIES).optional().default('medium'),
  labels: z.array(labelSchema).max(10).optional().default([]),
  dueDate: z.string().datetime().nullable().optional(),
  checklist: z.array(checklistItemSchema).max(50).optional().default([]),
  clientMutationId: z.string().max(64).optional(),
});

export const updateTaskSchema = z.object({
  version: z.number().int().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(20000).optional(),
  assigneeIds: z.array(objectIdSchema).max(20).optional(),
  priority: z.enum(PRIORITIES).optional(),
  labels: z.array(labelSchema).max(10).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  checklist: z.array(checklistItemSchema).max(50).optional(),
  clientMutationId: z.string().max(64).optional(),
});

export const moveTaskSchema = z.object({
  toColumnId: objectIdSchema,
  beforeTaskId: objectIdSchema.nullable().optional(),
  afterTaskId: objectIdSchema.nullable().optional(),
  clientMutationId: z.string().max(64).optional(),
});

export const taskFilterQuerySchema = z.object({
  projectId: objectIdSchema,
  assignee: objectIdSchema.optional(),
  label: z.string().trim().max(30).optional(),
  priority: z.enum(PRIORITIES).optional(),
  due: z.enum(['overdue', 'soon', 'none']).optional(),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
  mentions: z.array(objectIdSchema).max(20).optional().default([]),
  clientMutationId: z.string().max(64).optional(),
});

export const cursorPaginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const markNotificationsReadSchema = z.object({
  notificationIds: z.array(objectIdSchema).optional(),
  all: z.boolean().optional(),
});
