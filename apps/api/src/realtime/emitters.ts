import type { Server } from 'socket.io';
import type { RealtimeEnvelope } from '@tandem/shared';

let ioInstance: Server | null = null;

export function setSocketServer(io: Server): void {
  ioInstance = io;
}

export function getSocketServer(): Server | null {
  return ioInstance;
}

export function emitToProject<T>(
  projectId: string,
  event: string,
  payload: RealtimeEnvelope<T>,
): void {
  if (!ioInstance) return;
  ioInstance.to(`project:${projectId}`).emit(event, payload);
}

export function emitToUser<T>(userId: string, event: string, data: T): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, data);
}
