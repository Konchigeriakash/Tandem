import type { Request, Response } from 'express';
import { asyncHandler, param } from '../../utils/asyncHandler';
import { createComment, listTaskComments } from './comment.service';

export const createCommentController = asyncHandler(async (req: Request, res: Response) => {
  const comment = await createComment(param(req, 'id'), req.user!.id, req.user!.name, req.body);
  res.status(201).json({ comment });
});

export const listCommentsController = asyncHandler(async (req: Request, res: Response) => {
  const { cursor, limit } = req.validatedQuery as { cursor?: string; limit: number };
  const result = await listTaskComments({ taskId: param(req, 'id'), cursor, limit });
  res.status(200).json(result);
});
