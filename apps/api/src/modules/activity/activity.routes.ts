import { Router } from 'express';
import { cursorPaginationSchema } from '@tandem/shared';
import { requireRole } from '../../middleware/requireRole';
import { validate } from '../../middleware/validate';
import { listProjectActivityController } from './activity.controller';

export const activityRouter = Router();


activityRouter.get(
  '/projects/:id/activity',
  requireRole('viewer', 'project'),
  validate({ query: cursorPaginationSchema }),
  listProjectActivityController,
);
