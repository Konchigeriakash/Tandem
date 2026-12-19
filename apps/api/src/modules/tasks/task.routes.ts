import { Router } from 'express';
import {
  createTaskSchema,
  moveTaskSchema,
  taskFilterQuerySchema,
  updateTaskSchema,
} from '@tandem/shared';
import { requireRole } from '../../middleware/requireRole';
import { validate } from '../../middleware/validate';
import {
  createTaskController,
  deleteAttachmentController,
  downloadAttachmentController,
  deleteTaskController,
  getTaskController,
  listTasksController,
  moveTaskController,
  updateTaskController,
  uploadAttachmentController,
} from './task.controller';
import { uploadMiddleware } from './upload';

export const taskRouter = Router();


taskRouter.post(
  '/projects/:id/tasks',
  requireRole('member', 'project'),
  validate({ body: createTaskSchema }),
  createTaskController,
);

taskRouter.get(
  '/tasks',
  validate({ query: taskFilterQuerySchema }),
  requireRole('viewer', 'projectQuery'),
  listTasksController,
);

taskRouter.get('/tasks/:id', requireRole('viewer', 'task'), getTaskController);

taskRouter.patch(
  '/tasks/:id',
  requireRole('member', 'task'),
  validate({ body: updateTaskSchema }),
  updateTaskController,
);

taskRouter.patch(
  '/tasks/:id/move',
  requireRole('member', 'task'),
  validate({ body: moveTaskSchema }),
  moveTaskController,
);

taskRouter.delete('/tasks/:id', requireRole('member', 'task'), deleteTaskController);

taskRouter.post(
  '/tasks/:id/attachments',
  requireRole('member', 'task'),
  uploadMiddleware.single('file'),
  uploadAttachmentController,
);

taskRouter.get('/tasks/:id/attachments/:attachmentId/download', requireRole('viewer', 'task'), downloadAttachmentController);

taskRouter.delete(
  '/tasks/:id/attachments/:attachmentId',
  requireRole('member', 'task'),
  deleteAttachmentController,
);
