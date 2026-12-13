import { Router } from 'express';
import { cursorPaginationSchema } from '@tandem/shared';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/requireRole';
import { validate } from '../../middleware/validate';
import { listProjectActivityController } from './activity.controller';

export const activityRouter = Router();

activityRouter.use(authenticate);

activityRouter.get(
  '/projects/:id/activity',
  requireRole('viewer', 'project'),
  validate({ query: cursorPaginationSchema }),
  listProjectActivityController,
);
