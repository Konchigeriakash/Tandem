import type { PresenceUser } from '@tandem/shared';

// In-memory presence map: projectId -> Map<socketId, PresenceUser>
// In a multi-instance setup, replace with Redis hash + keyspace/adapter.
const projectPresence = new Map<string, Map<string, PresenceUser>>();

export function addPresence(projectId: string, socketId: string, user: PresenceUser): PresenceUser[] {
  let sockets = projectPresence.get(projectId);
  if (!sockets) {
    sockets = new Map();
    projectPresence.set(projectId, sockets);
  }
  sockets.set(socketId, user);
  return getProjectPresence(projectId);
}

export function removePresenceFromProject(projectId: string, socketId: string): PresenceUser[] {
  const sockets = projectPresence.get(projectId);
  if (!sockets) return [];
  sockets.delete(socketId);
  if (sockets.size === 0) {
    projectPresence.delete(projectId);
    return [];
  }
  return getProjectPresence(projectId);
}

export function removeSocketPresenceAll(socketId: string): Array<{ projectId: string; users: PresenceUser[] }> {
  const affected: Array<{ projectId: string; users: PresenceUser[] }> = [];
  for (const [projectId, sockets] of projectPresence.entries()) {
    if (sockets.has(socketId)) {
      sockets.delete(socketId);
      if (sockets.size === 0) {
        projectPresence.delete(projectId);
        affected.push({ projectId, users: [] });
      } else {
        affected.push({ projectId, users: getProjectPresence(projectId) });
      }
    }
  }
  return affected;
}

export function getProjectPresence(projectId: string): PresenceUser[] {
  const sockets = projectPresence.get(projectId);
  if (!sockets) return [];
  const uniqueByUser = new Map<string, PresenceUser>();
  for (const user of sockets.values()) {
    uniqueByUser.set(user.userId, user);
  }
  return Array.from(uniqueByUser.values());
}
