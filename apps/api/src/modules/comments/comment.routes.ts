import { Router } from 'express';
import { createCommentSchema, cursorPaginationSchema } from '@tandem/shared';
import { requireRole } from '../../middleware/requireRole';
import { validate } from '../../middleware/validate';
import { createCommentController, listCommentsController } from './comment.controller';

export const commentRouter = Router();


commentRouter.post(
  '/tasks/:id/comments',
  requireRole('member', 'task'),
  validate({ body: createCommentSchema }),
  createCommentController,
);

commentRouter.get(
  '/tasks/:id/comments',
  requireRole('viewer', 'task'),
  validate({ query: cursorPaginationSchema }),
  listCommentsController,
);
