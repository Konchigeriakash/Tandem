import type {
  CreateInviteInput,
  CreateWorkspaceInput,
  InviteDTO,
  Role,
  WorkspaceDTO,
  WorkspaceMemberDTO,
} from '@tandem/shared';
import { getSocketServer } from '../../realtime/emitters';
import { AppError } from '../../utils/AppError';
import { generateOpaqueToken, hashToken } from '../../utils/crypto';
import { UserModel } from '../auth/auth.model';
import { ActivityModel } from '../activity/activity.model';
import { CommentModel } from '../comments/comment.model';
import { ColumnModel, ProjectModel } from '../projects/project.model';
import { TaskModel } from '../tasks/task.model';
import { InviteModel, MembershipModel, WorkspaceModel } from './workspace.model';

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || 'workspace';
}

export async function createWorkspace(
  userId: string,
  input: CreateWorkspaceInput,
): Promise<WorkspaceDTO> {
  let slug = input.slug ? input.slug : slugify(input.name);
  const existing = await WorkspaceModel.findOne({ slug }).lean();
  if (existing) {
    if (input.slug) {
      throw AppError.conflict('Workspace slug is already taken', undefined, 'SLUG_EXISTS');
    }
    slug = `${slug}-${generateOpaqueToken(3)}`;
  }

  const workspace = await WorkspaceModel.create({
    name: input.name,
    slug,
    ownerId: userId,
  });

  await MembershipModel.create({
    workspaceId: workspace._id,
    userId,
    role: 'owner',
  });

  return {
    id: workspace._id.toString(),
    name: workspace.name,
    slug: workspace.slug,
    ownerId: workspace.ownerId.toString(),
    role: 'owner',
    createdAt: workspace.createdAt.toISOString(),
  };
}

export async function listUserWorkspaces(userId: string): Promise<WorkspaceDTO[]> {
  const memberships = await MembershipModel.find({ userId }).lean();
  if (memberships.length === 0) return [];

  const workspaceIds = memberships.map((m) => m.workspaceId);
  const workspaces = await WorkspaceModel.find({ _id: { $in: workspaceIds } })
    .sort({ createdAt: 1 })
    .lean();

  const roleByWorkspace = new Map<string, Role>(
    memberships.map((m) => [m.workspaceId.toString(), m.role]),
  );

  return workspaces.map((ws) => ({
    id: ws._id.toString(),
    name: ws.name,
    slug: ws.slug,
    ownerId: ws.ownerId.toString(),
    role: roleByWorkspace.get(ws._id.toString()) ?? 'viewer',
    createdAt: ws.createdAt.toISOString(),
  }));
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  const projects = await ProjectModel.find({ workspaceId }).select('_id').lean();
  const projectIds = projects.map((p) => p._id);
  const tasks = await TaskModel.find({ projectId: { $in: projectIds } })
    .select('_id')
    .lean();
  const taskIds = tasks.map((t) => t._id);

  await Promise.all([
    CommentModel.deleteMany({ taskId: { $in: taskIds } }),
    ActivityModel.deleteMany({ projectId: { $in: projectIds } }),
    TaskModel.deleteMany({ projectId: { $in: projectIds } }),
    ColumnModel.deleteMany({ projectId: { $in: projectIds } }),
    ProjectModel.deleteMany({ workspaceId }),
    InviteModel.deleteMany({ workspaceId }),
    MembershipModel.deleteMany({ workspaceId }),
    WorkspaceModel.deleteOne({ _id: workspaceId }),
  ]);
}

export async function listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDTO[]> {
  const memberships = await MembershipModel.find({ workspaceId }).sort({ createdAt: 1 }).lean();
  const userIds = memberships.map((m) => m.userId);
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select('name email avatarUrl')
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  return memberships
    .map((m): WorkspaceMemberDTO | null => {
      const user = userMap.get(m.userId.toString());
      if (!user) return null;
      return {
        userId: user._id.toString(),
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl ?? null,
        role: m.role,
        joinedAt: m.createdAt.toISOString(),
      };
    })
    .filter((m): m is WorkspaceMemberDTO => m !== null);
}

export async function createInvite(
  workspaceId: string,
  input: CreateInviteInput,
): Promise<InviteDTO> {
  const existingUser = await UserModel.findOne({ email: input.email }).select('_id').lean();
  if (existingUser) {
    const existingMember = await MembershipModel.findOne({
      workspaceId,
      userId: existingUser._id,
    }).lean();
    if (existingMember) {
      throw AppError.conflict('User is already a member of this workspace');
    }
  }

  const rawToken = generateOpaqueToken(24);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const invite = await InviteModel.create({
    workspaceId,
    email: input.email,
    role: input.role,
    tokenHash,
    expiresAt,
    status: 'pending',
  });

  return {
    id: invite._id.toString(),
    workspaceId: invite.workspaceId.toString(),
    email: invite.email,
    role: invite.role,
    status: invite.status,
    expiresAt: invite.expiresAt.toISOString(),
    token: rawToken,
  };
}

export async function listWorkspaceInvites(workspaceId: string): Promise<InviteDTO[]> {
  const invites = await InviteModel.find({ workspaceId, status: 'pending' })
    .sort({ createdAt: -1 })
    .lean();
  return invites.map((inv) => ({
    id: inv._id.toString(),
    workspaceId: inv.workspaceId.toString(),
    email: inv.email,
    role: inv.role,
    status: inv.status,
    expiresAt: inv.expiresAt.toISOString(),
  }));
}

export async function acceptInvite(userId: string, rawToken: string): Promise<WorkspaceDTO> {
  const tokenHash = hashToken(rawToken);
  const invite = await InviteModel.findOne({ tokenHash });

  if (!invite || invite.status !== 'pending') {
    throw AppError.badRequest('Invite token is invalid or has already been used');
  }

  if (invite.expiresAt.getTime() <= Date.now()) {
    invite.status = 'expired';
    await invite.save();
    throw AppError.badRequest('Invite token has expired');
  }

  const user = await UserModel.findById(userId).lean();
  if (!user) {
    throw AppError.notFound('User not found');
  }

  if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw AppError.forbidden('This invite was issued for a different email address');
  }

  const workspace = await WorkspaceModel.findById(invite.workspaceId).lean();
  if (!workspace) {
    throw AppError.notFound('Workspace no longer exists');
  }

  const existingMembership = await MembershipModel.findOne({
    workspaceId: invite.workspaceId,
    userId,
  });

  if (!existingMembership) {
    await MembershipModel.create({
      workspaceId: invite.workspaceId,
      userId,
      role: invite.role,
    });
  }

  invite.status = 'accepted';
  await invite.save();

  return {
    id: workspace._id.toString(),
    name: workspace.name,
    slug: workspace.slug,
    ownerId: workspace.ownerId.toString(),
    role: existingMembership?.role ?? invite.role,
    createdAt: workspace.createdAt.toISOString(),
  };
}

export async function updateMemberRole(
  workspaceId: string,
  targetUserId: string,
  newRole: Role,
): Promise<WorkspaceMemberDTO> {
  const workspace = await WorkspaceModel.findById(workspaceId).lean();
  if (!workspace) {
    throw AppError.notFound('Workspace not found');
  }
  if (workspace.ownerId.toString() === targetUserId) {
    throw AppError.forbidden('Cannot change the role of the workspace owner');
  }

  const membership = await MembershipModel.findOneAndUpdate(
    { workspaceId, userId: targetUserId },
    { $set: { role: newRole } },
    { new: true },
  ).lean();

  if (!membership) {
    throw AppError.notFound('Member not found in this workspace');
  }

  const user = await UserModel.findById(targetUserId).select('name email avatarUrl').lean();
  if (!user) {
    throw AppError.notFound('User not found');
  }

  return {
    userId: user._id.toString(),
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    role: membership.role,
    joinedAt: membership.createdAt.toISOString(),
  };
}

export async function removeMember(workspaceId: string, targetUserId: string): Promise<void> {
  const workspace = await WorkspaceModel.findById(workspaceId).lean();
  if (!workspace) {
    throw AppError.notFound('Workspace not found');
  }
  if (workspace.ownerId.toString() === targetUserId) {
    throw AppError.forbidden('Cannot remove the workspace owner');
  }

  const deleted = await MembershipModel.findOneAndDelete({
    workspaceId,
    userId: targetUserId,
  });

  if (!deleted) {
    throw AppError.notFound('Member not found in this workspace');
  }
  // Disconnect active sockets so removed users must repeat room authorization.
  getSocketServer()?.in(`user:${targetUserId}`).disconnectSockets(true);
}
