import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { listUserNotifications, markNotificationsRead } from './notification.service';

export const listNotificationsController = asyncHandler(async (req: Request, res: Response) => {
  const result = await listUserNotifications(req.user!.id);
  res.status(200).json(result);
});

export const markNotificationsReadController = asyncHandler(async (req: Request, res: Response) => {
  await markNotificationsRead({
    userId: req.user!.id,
    notificationIds: req.body.notificationIds,
    all: req.body.all,
  });
  res.status(200).json({ ok: true });
});
