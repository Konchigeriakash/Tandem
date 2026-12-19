import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { asyncHandler, param } from '../../utils/asyncHandler';
import {
  addTaskAttachment,
  createTask,
  deleteTask,
  deleteTaskAttachment,
  getTaskById,
  getAttachmentDownload,
  listFilteredTasks,
  moveTask,
  updateTask,
} from './task.service';

export const createTaskController = asyncHandler(async (req: Request, res: Response) => {
  const task = await createTask(param(req, 'id'), req.user!.id, req.user!.name, req.body);
  res.status(201).json({ task });
});

export const listTasksController = asyncHandler(async (req: Request, res: Response) => {
  const q = req.validatedQuery as Parameters<typeof listFilteredTasks>[0];
  const result = await listFilteredTasks(q);
  res.status(200).json(result);
});

export const getTaskController = asyncHandler(async (req: Request, res: Response) => {
  const task = await getTaskById(param(req, 'id'));
  res.status(200).json({ task });
});

export const updateTaskController = asyncHandler(async (req: Request, res: Response) => {
  const task = await updateTask(param(req, 'id'), req.user!.id, req.user!.name, req.body);
  res.status(200).json({ task });
});

export const moveTaskController = asyncHandler(async (req: Request, res: Response) => {
  const task = await moveTask(param(req, 'id'), req.user!.id, req.body);
  res.status(200).json({ task });
});

export const deleteTaskController = asyncHandler(async (req: Request, res: Response) => {
  await deleteTask(param(req, 'id'), req.user!.id);
  res.status(200).json({ ok: true });
});

export const uploadAttachmentController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw AppError.badRequest('File is required');
  }
  const attachment = await addTaskAttachment(param(req, 'id'), req.user!.id, req.file);
  res.status(201).json({ attachment });
});

export const deleteAttachmentController = asyncHandler(async (req: Request, res: Response) => {
  await deleteTaskAttachment(param(req, 'id'), param(req, 'attachmentId'), req.user!.id);
  res.status(200).json({ ok: true });
});

export const downloadAttachmentController = asyncHandler(async (req: Request, res: Response) => {
  const file = await getAttachmentDownload(param(req, 'id'), param(req, 'attachmentId'));
  res.set('Cache-Control', 'private, no-store');
  res.attachment(file.filename).type('application/octet-stream').send(file.bytes);
});
