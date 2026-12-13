import { Router } from 'express';
import {
  createColumnSchema,
  createProjectSchema,
  moveColumnSchema,
  updateColumnSchema,
} from '@tandem/shared';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/requireRole';
import { validate } from '../../middleware/validate';
import {
  createColumnController,
  createProjectController,
  deleteColumnController,
  deleteProjectController,
  getBoardController,
  getStatsController,
  listProjectsController,
  moveColumnController,
  updateColumnController,
} from './project.controller';

export const projectRouter = Router();

projectRouter.use(authenticate);

projectRouter.post(
  '/workspaces/:id/projects',
  requireRole('admin', 'workspace'),
  validate({ body: createProjectSchema }),
  createProjectController,
);

projectRouter.get(
  '/workspaces/:id/projects',
  requireRole('viewer', 'workspace'),
  listProjectsController,
);

projectRouter.delete(
  '/projects/:id',
  requireRole('admin', 'project'),
  deleteProjectController,
);

projectRouter.get(
  '/projects/:id/board',
  requireRole('viewer', 'project'),
  getBoardController,
);

projectRouter.get(
  '/projects/:id/stats',
  requireRole('viewer', 'project'),
  getStatsController,
);

projectRouter.post(
  '/projects/:id/columns',
  requireRole('admin', 'project'),
  validate({ body: createColumnSchema }),
  createColumnController,
);

projectRouter.patch(
  '/columns/:id',
  requireRole('admin', 'column'),
  validate({ body: updateColumnSchema }),
  updateColumnController,
);

projectRouter.patch(
  '/columns/:id/move',
  requireRole('admin', 'column'),
  validate({ body: moveColumnSchema }),
  moveColumnController,
);

projectRouter.delete(
  '/columns/:id',
  requireRole('admin', 'column'),
  deleteColumnController,
);
