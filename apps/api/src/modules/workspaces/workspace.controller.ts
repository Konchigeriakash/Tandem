import type { Request, Response } from 'express';
import { asyncHandler, param } from '../../utils/asyncHandler';
import {
  acceptInvite,
  createInvite,
  createWorkspace,
  deleteWorkspace,
  listUserWorkspaces,
  listWorkspaceInvites,
  listWorkspaceMembers,
  removeMember,
  updateMemberRole,
} from './workspace.service';

export const createWorkspaceController = asyncHandler(async (req: Request, res: Response) => {
  const workspace = await createWorkspace(req.user!.id, req.body);
  res.status(201).json({ workspace });
});

export const listWorkspacesController = asyncHandler(async (req: Request, res: Response) => {
  const workspaces = await listUserWorkspaces(req.user!.id);
  res.status(200).json({ workspaces });
});

export const deleteWorkspaceController = asyncHandler(async (req: Request, res: Response) => {
  await deleteWorkspace(param(req, 'id'));
  res.status(200).json({ ok: true });
});

export const listMembersController = asyncHandler(async (req: Request, res: Response) => {
  const members = await listWorkspaceMembers(param(req, 'id'));
  res.status(200).json({ members });
});

export const createInviteController = asyncHandler(async (req: Request, res: Response) => {
  const invite = await createInvite(param(req, 'id'), req.body);
  res.status(201).json({ invite });
});

export const listInvitesController = asyncHandler(async (req: Request, res: Response) => {
  const invites = await listWorkspaceInvites(param(req, 'id'));
  res.status(200).json({ invites });
});

export const acceptInviteController = asyncHandler(async (req: Request, res: Response) => {
  const workspace = await acceptInvite(req.user!.id, param(req, 'token'));
  res.status(200).json({ workspace });
});

export const updateMemberRoleController = asyncHandler(async (req: Request, res: Response) => {
  const member = await updateMemberRole(param(req, 'id'), param(req, 'userId'), req.body.role);
  res.status(200).json({ member });
});

export const removeMemberController = asyncHandler(async (req: Request, res: Response) => {
  await removeMember(param(req, 'id'), param(req, 'userId'));
  res.status(200).json({ ok: true });
});
