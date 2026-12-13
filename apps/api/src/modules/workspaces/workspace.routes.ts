import { Router } from 'express';
import {
  createInviteSchema,
  createWorkspaceSchema,
  objectIdSchema,
  updateMemberRoleSchema,
} from '@tandem/shared';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/requireRole';
import { validate } from '../../middleware/validate';
import {
  acceptInviteController,
  createInviteController,
  createWorkspaceController,
  deleteWorkspaceController,
  listInvitesController,
  listMembersController,
  listWorkspacesController,
  removeMemberController,
  updateMemberRoleController,
} from './workspace.controller';

export const workspaceRouter = Router();

workspaceRouter.use(authenticate);

workspaceRouter.post(
  '/workspaces',
  validate({ body: createWorkspaceSchema }),
  createWorkspaceController,
);

workspaceRouter.get('/workspaces', listWorkspacesController);

workspaceRouter.delete(
  '/workspaces/:id',
  requireRole('owner', 'workspace'),
  deleteWorkspaceController,
);

workspaceRouter.get(
  '/workspaces/:id/members',
  requireRole('viewer', 'workspace'),
  listMembersController,
);

workspaceRouter.get(
  '/workspaces/:id/invites',
  requireRole('admin', 'workspace'),
  listInvitesController,
);

workspaceRouter.post(
  '/workspaces/:id/invites',
  requireRole('admin', 'workspace'),
  validate({ body: createInviteSchema }),
  createInviteController,
);

workspaceRouter.post(
  '/invites/:token/accept',
  validate({ params: z.object({ token: z.string().min(10).max(128) }) }),
  acceptInviteController,
);

workspaceRouter.patch(
  '/workspaces/:id/members/:userId',
  requireRole('admin', 'workspace'),
  validate({
    params: z.object({ id: objectIdSchema, userId: objectIdSchema }),
    body: updateMemberRoleSchema,
  }),
  updateMemberRoleController,
);

workspaceRouter.delete(
  '/workspaces/:id/members/:userId',
  requireRole('admin', 'workspace'),
  validate({ params: z.object({ id: objectIdSchema, userId: objectIdSchema }) }),
  removeMemberController,
);
