import { AppError } from '../../utils/AppError';
import type { ActivityDTO, ActivityType, PaginatedResponse, UserSummary } from '@tandem/shared';
import { decodeCursor, encodeCursor } from '../../utils/pagination';
import { UserModel } from '../auth/auth.model';
import { ActivityModel } from './activity.model';

export async function recordActivity(params: {
  projectId: string;
  taskId?: string | null;
  actorId: string;
  type: ActivityType;
  meta?: Record<string, unknown>;
}): Promise<ActivityDTO> {
  const doc = await ActivityModel.create({
    projectId: params.projectId,
    taskId: params.taskId ?? null,
    actorId: params.actorId,
    type: params.type,
    meta: params.meta ?? {},
  });

  return {
    id: doc._id.toString(),
    projectId: doc.projectId.toString(),
    taskId: doc.taskId ? doc.taskId.toString() : null,
    actorId: doc.actorId.toString(),
    type: doc.type,
    meta: doc.meta,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function listProjectActivity(params: {
  projectId: string;
  taskId?: string;
  cursor?: string;
  limit: number;
}): Promise<PaginatedResponse<ActivityDTO>> {
  const filter: Record<string, unknown> = { projectId: params.projectId };
  if (params.taskId) {
    filter.taskId = params.taskId;
  }

  const decoded = decodeCursor(params.cursor);
  if (decoded) {
    const cursorDate = new Date(decoded.v);
    if (Number.isNaN(cursorDate.getTime())) throw AppError.badRequest('Invalid pagination cursor');
    filter.$or = [
      { createdAt: { $lt: cursorDate } },
      { createdAt: cursorDate, _id: { $lt: decoded.id } },
    ];
  }

  const docs = await ActivityModel.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(params.limit + 1)
    .lean();

  const hasMore = docs.length > params.limit;
  const slice = hasMore ? docs.slice(0, params.limit) : docs;

  const actorIds = Array.from(new Set(slice.map((d) => d.actorId.toString())));
  const users = await UserModel.find({ _id: { $in: actorIds } })
    .select('name email avatarUrl')
    .lean();
  const userMap = new Map<string, UserSummary>(
    users.map((u) => [
      u._id.toString(),
      { id: u._id.toString(), name: u.name, email: u.email, avatarUrl: u.avatarUrl },
    ]),
  );

  const items: ActivityDTO[] = slice.map((d) => ({
    id: d._id.toString(),
    projectId: d.projectId.toString(),
    taskId: d.taskId ? d.taskId.toString() : null,
    actorId: d.actorId.toString(),
    actor: userMap.get(d.actorId.toString()),
    type: d.type,
    meta: d.meta ?? {},
    createdAt: d.createdAt.toISOString(),
  }));

  const last = slice[slice.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeCursor({ v: last.createdAt.toISOString(), id: last._id.toString() })
      : null;

  return { items, nextCursor };
}
