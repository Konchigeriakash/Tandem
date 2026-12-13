import { SOCKET_EVENTS, type NotificationDTO, type NotificationType } from '@tandem/shared';
import { emitToUser } from '../../realtime/emitters';
import { NotificationModel } from './notification.model';

export async function createNotification(params: {
  userId: string;
  type: NotificationType;
  refs: NotificationDTO['refs'];
}): Promise<NotificationDTO> {
  const doc = await NotificationModel.create({
    userId: params.userId,
    type: params.type,
    refs: params.refs,
  });

  const dto: NotificationDTO = {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    type: doc.type,
    refs: doc.refs as NotificationDTO['refs'],
    readAt: null,
    createdAt: doc.createdAt.toISOString(),
  };

  emitToUser(params.userId, SOCKET_EVENTS.NOTIFICATION_NEW, dto);
  return dto;
}

export async function listUserNotifications(userId: string): Promise<{
  items: NotificationDTO[];
  unreadCount: number;
}> {
  const [docs, unreadCount] = await Promise.all([
    NotificationModel.find({ userId }).sort({ createdAt: -1 }).limit(40).lean(),
    NotificationModel.countDocuments({ userId, readAt: null }),
  ]);

  return {
    items: docs.map((d) => ({
      id: d._id.toString(),
      userId: d.userId.toString(),
      type: d.type,
      refs: (d.refs ?? {}) as NotificationDTO['refs'],
      readAt: d.readAt ? d.readAt.toISOString() : null,
      createdAt: d.createdAt.toISOString(),
    })),
    unreadCount,
  };
}

export async function markNotificationsRead(params: {
  userId: string;
  notificationIds?: string[];
  all?: boolean;
}): Promise<void> {
  const filter: Record<string, unknown> = { userId: params.userId, readAt: null };
  if (!params.all && params.notificationIds && params.notificationIds.length > 0) {
    filter._id = { $in: params.notificationIds };
  }
  await NotificationModel.updateMany(filter, { $set: { readAt: new Date() } });
}
