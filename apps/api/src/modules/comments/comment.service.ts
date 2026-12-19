import {
  SOCKET_EVENTS,
  type CommentDTO,
  type CreateCommentInput,
  type PaginatedResponse,
  type UserSummary,
} from '@tandem/shared';
import { emitToProject } from '../../realtime/emitters';
import { AppError } from '../../utils/AppError';
import { decodeCursor, encodeCursor } from '../../utils/pagination';
import { recordActivity } from '../activity/activity.service';
import { UserModel } from '../auth/auth.model';
import { createNotification } from '../notifications/notification.service';
import { TaskModel } from '../tasks/task.model';
import { MembershipModel } from '../workspaces/workspace.model';
import { CommentModel } from './comment.model';

export async function createComment(
  taskId: string,
  actorId: string,
  actorName: string,
  input: CreateCommentInput,
): Promise<CommentDTO> {
  const task = await TaskModel.findById(taskId).lean();
  if (!task) {
    throw AppError.notFound('Task not found');
  }

  const workspaceId = task.workspaceId.toString();
  const projectId = task.projectId.toString();

  // Server validates mentioned users are workspace members
  const uniqueMentions = Array.from(new Set(input.mentions));
  let validMentions: string[] = [];
  if (uniqueMentions.length > 0) {
    const memberships = await MembershipModel.find({
      workspaceId,
      userId: { $in: uniqueMentions },
    })
      .select('userId')
      .lean();
    if (memberships.length !== uniqueMentions.length) {
      throw AppError.badRequest('One or more mentioned users are not members of this workspace');
    }
    validMentions = memberships.map((m) => m.userId.toString());
  }

  const comment = await CommentModel.create({
    taskId,
    authorId: actorId,
    body: input.body,
    mentions: validMentions,
  });

  const authorDoc = await UserModel.findById(actorId).select('name email avatarUrl').lean();
  const author: UserSummary | undefined = authorDoc
    ? {
        id: authorDoc._id.toString(),
        name: authorDoc.name,
        email: authorDoc.email,
        avatarUrl: authorDoc.avatarUrl,
      }
    : undefined;

  const dto: CommentDTO = {
    id: comment._id.toString(),
    taskId: comment.taskId.toString(),
    authorId: comment.authorId.toString(),
    author,
    body: comment.body,
    mentions: comment.mentions.map((m) => m.toString()),
    editedAt: null,
    createdAt: comment.createdAt.toISOString(),
  };

  await recordActivity({
    projectId,
    taskId,
    actorId,
    type: 'comment.added',
    meta: { key: task.key, commentId: dto.id },
  });

  await Promise.all(
    validMentions
      .filter((uid) => uid !== actorId)
      .map((uid) =>
        createNotification({
          userId: uid,
          type: 'mention',
          refs: {
            workspaceId,
            projectId,
            taskId,
            taskKey: task.key,
            taskTitle: task.title,
            actorName,
            message: input.body.slice(0, 120),
          },
        }),
      ),
  );

  emitToProject(projectId, SOCKET_EVENTS.COMMENT_ADDED, {
    actorId,
    clientMutationId: input.clientMutationId,
    data: dto,
  });

  return dto;
}

export async function listTaskComments(params: {
  taskId: string;
  cursor?: string;
  limit: number;
}): Promise<PaginatedResponse<CommentDTO>> {
  const filter: Record<string, unknown> = { taskId: params.taskId };
  const decoded = decodeCursor(params.cursor);
  if (decoded) {
    const cursorDate = new Date(decoded.v);
    if (Number.isNaN(cursorDate.getTime())) throw AppError.badRequest('Invalid pagination cursor');
    filter.$or = [
      { createdAt: { $gt: cursorDate } },
      { createdAt: cursorDate, _id: { $gt: decoded.id } },
    ];
  }

  const docs = await CommentModel.find(filter)
    .sort({ createdAt: 1, _id: 1 })
    .limit(params.limit + 1)
    .lean();

  const hasMore = docs.length > params.limit;
  const slice = hasMore ? docs.slice(0, params.limit) : docs;

  const authorIds = Array.from(new Set(slice.map((c) => c.authorId.toString())));
  const users = await UserModel.find({ _id: { $in: authorIds } })
    .select('name email avatarUrl')
    .lean();
  const userMap = new Map<string, UserSummary>(
    users.map((u) => [
      u._id.toString(),
      { id: u._id.toString(), name: u.name, email: u.email, avatarUrl: u.avatarUrl },
    ]),
  );

  const items: CommentDTO[] = slice.map((c) => ({
    id: c._id.toString(),
    taskId: c.taskId.toString(),
    authorId: c.authorId.toString(),
    author: userMap.get(c.authorId.toString()),
    body: c.body,
    mentions: c.mentions.map((m) => m.toString()),
    editedAt: c.editedAt ? c.editedAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
  }));

  const last = slice[slice.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeCursor({ v: last.createdAt.toISOString(), id: last._id.toString() })
      : null;

  return { items, nextCursor };
}
