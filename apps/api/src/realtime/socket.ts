import type { Server as HttpServer } from 'node:http';
import mongoose from 'mongoose';
import { Server, type Socket } from 'socket.io';
import { SOCKET_EVENTS } from '@tandem/shared';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { verifyAccessToken } from '../middleware/authenticate';
import { UserModel } from '../modules/auth/auth.model';
import { ProjectModel } from '../modules/projects/project.model';
import { MembershipModel } from '../modules/workspaces/workspace.model';
import { setSocketServer } from './emitters';
import {
  addPresence,
  removePresenceFromProject,
  removeSocketPresenceAll,
} from './presence';

interface SocketUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
}

interface AuthedSocket extends Socket {
  data: {
    user: SocketUser;
    joinedProjects: Set<string>;
    expiresAt: number;
  };
}

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    allowRequest: (req, done) => done(null, !req.headers.origin || env.corsOriginsList.includes(req.headers.origin)),
    cors: {
      origin: env.corsOriginsList,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) {
        return next(new Error('Unauthorized: missing token'));
      }
      const payload = verifyAccessToken(token);
      const user = await UserModel.findById(payload.sub).select('name email avatarUrl').lean();
      if (!user) {
        return next(new Error('Unauthorized: user not found'));
      }
      (socket as AuthedSocket).data = {
        user: {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          avatarUrl: user.avatarUrl,
        },
        joinedProjects: new Set<string>(),
        expiresAt: (payload.exp ?? 0) * 1000,
      };
      next();
    } catch {
      next(new Error('Unauthorized: invalid token'));
    }
  });

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as AuthedSocket;
    const { user } = socket.data;

    socket.join(`user:${user.id}`);
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expiresAt - Date.now()));

    socket.on(
      SOCKET_EVENTS.PROJECT_JOIN,
      async (
        payload: { projectId?: string },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        try {
          const projectId = payload?.projectId;
          if (!projectId || !mongoose.isValidObjectId(projectId)) {
            ack?.({ ok: false, error: 'Invalid projectId' });
            return;
          }

          const project = await ProjectModel.findById(projectId).select('workspaceId').lean();
          if (!project) {
            ack?.({ ok: false, error: 'Project not found' });
            return;
          }

          const membership = await MembershipModel.findOne({
            workspaceId: project.workspaceId,
            userId: user.id,
          }).lean();

          if (!membership) {
            ack?.({ ok: false, error: 'Forbidden: not a workspace member' });
            return;
          }

          const roomName = `project:${projectId}`;
          await socket.join(roomName);
          socket.data.joinedProjects.add(projectId);

          const users = addPresence(projectId, socket.id, {
            userId: user.id,
            name: user.name,
            avatarUrl: user.avatarUrl,
          });
          io.to(roomName).emit(SOCKET_EVENTS.PRESENCE_UPDATE, { projectId, users });
          ack?.({ ok: true });
        } catch (err) {
          logger.error({ err }, 'Error joining project room');
          ack?.({ ok: false, error: 'Failed to join project' });
        }
      },
    );

    socket.on(SOCKET_EVENTS.PROJECT_LEAVE, async (payload: { projectId?: string }) => {
      const projectId = payload?.projectId;
      if (!projectId) return;
      const roomName = `project:${projectId}`;
      await socket.leave(roomName);
      socket.data.joinedProjects.delete(projectId);
      const users = removePresenceFromProject(projectId, socket.id);
      io.to(roomName).emit(SOCKET_EVENTS.PRESENCE_UPDATE, { projectId, users });
    });

    socket.on(SOCKET_EVENTS.TYPING_START, (payload: { projectId?: string; taskId?: string }) => {
      if (!payload?.projectId || !payload?.taskId) return;
      if (!socket.data.joinedProjects.has(payload.projectId)) return;
      socket.to(`project:${payload.projectId}`).emit(SOCKET_EVENTS.TYPING_UPDATE, {
        projectId: payload.projectId,
        taskId: payload.taskId,
        userId: user.id,
        name: user.name,
        typing: true,
      });
    });

    socket.on(SOCKET_EVENTS.TYPING_STOP, (payload: { projectId?: string; taskId?: string }) => {
      if (!payload?.projectId || !payload?.taskId) return;
      if (!socket.data.joinedProjects.has(payload.projectId)) return;
      socket.to(`project:${payload.projectId}`).emit(SOCKET_EVENTS.TYPING_UPDATE, {
        projectId: payload.projectId,
        taskId: payload.taskId,
        userId: user.id,
        name: user.name,
        typing: false,
      });
    });

    socket.on('disconnect', () => {
      clearTimeout(expiry);
      const updates = removeSocketPresenceAll(socket.id);
      for (const { projectId, users } of updates) {
        io.to(`project:${projectId}`).emit(SOCKET_EVENTS.PRESENCE_UPDATE, { projectId, users });
      }
    });
  });

  setSocketServer(io);
  return io;
}
