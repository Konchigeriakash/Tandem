import type { Request, Response } from 'express';
import { asyncHandler, param } from '../../utils/asyncHandler';
import {
  createColumn,
  createProject,
  deleteColumn,
  deleteProject,
  getProjectBoard,
  getProjectStats,
  listWorkspaceProjects,
  moveColumn,
  updateColumn,
} from './project.service';

export const createProjectController = asyncHandler(async (req: Request, res: Response) => {
  const project = await createProject(param(req, 'id'), req.user!.id, req.body);
  res.status(201).json({ project });
});

export const listProjectsController = asyncHandler(async (req: Request, res: Response) => {
  const projects = await listWorkspaceProjects(param(req, 'id'));
  res.status(200).json({ projects });
});

export const deleteProjectController = asyncHandler(async (req: Request, res: Response) => {
  await deleteProject(param(req, 'id'));
  res.status(200).json({ ok: true });
});

export const getBoardController = asyncHandler(async (req: Request, res: Response) => {
  const board = await getProjectBoard(param(req, 'id'), req.membership!.role);
  res.status(200).json(board);
});

export const getStatsController = asyncHandler(async (req: Request, res: Response) => {
  const stats = await getProjectStats(param(req, 'id'));
  res.status(200).json({ stats });
});

export const createColumnController = asyncHandler(async (req: Request, res: Response) => {
  const column = await createColumn(param(req, 'id'), req.user!.id, req.body);
  res.status(201).json({ column });
});

export const updateColumnController = asyncHandler(async (req: Request, res: Response) => {
  const column = await updateColumn(param(req, 'id'), req.user!.id, req.body);
  res.status(200).json({ column });
});

export const moveColumnController = asyncHandler(async (req: Request, res: Response) => {
  const column = await moveColumn(param(req, 'id'), req.user!.id, req.body);
  res.status(200).json({ column });
});

export const deleteColumnController = asyncHandler(async (req: Request, res: Response) => {
  await deleteColumn(param(req, 'id'), req.user!.id);
  res.status(200).json({ ok: true });
});
