import type { Request, Response } from 'express';
import { asyncHandler, param } from '../../utils/asyncHandler';
import { listProjectActivity } from './activity.service';

export const listProjectActivityController = asyncHandler(async (req: Request, res: Response) => {
  const { cursor, limit } = req.validatedQuery as { cursor?: string; limit: number };
  const taskId = typeof req.query.taskId === 'string' ? req.query.taskId : undefined;
  const result = await listProjectActivity({
    projectId: param(req, 'id'),
    taskId,
    cursor,
    limit,
  });
  res.status(200).json(result);
});
