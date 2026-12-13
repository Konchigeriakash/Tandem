import { Router } from 'express';
import { markNotificationsReadSchema } from '@tandem/shared';
import { authenticate } from '../../middleware/authenticate';
import { validate } from '../../middleware/validate';
import {
  listNotificationsController,
  markNotificationsReadController,
} from './notification.controller';

export const notificationRouter = Router();

notificationRouter.use(authenticate);

notificationRouter.get('/notifications', listNotificationsController);
notificationRouter.post(
  '/notifications/read',
  validate({ body: markNotificationsReadSchema }),
  markNotificationsReadController,
);
