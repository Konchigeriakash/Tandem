import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { SOCKET_EVENTS } from '@tandem/shared';
import { createApp } from '../src/app';
import { initSocketServer } from '../src/realtime/socket';

function connectClient(url: string, token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const client = ioClient(url, {
      auth: { token },
      transports: ['websocket'],
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', reject);
  });
}

describe('Realtime Socket.io Broadcasts, Auth & Room Security', () => {
  it('rejects unauthenticated socket handshakes', async () => {
    const app = createApp();
    const httpServer = http.createServer(app);
    const io = initSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;

    try {
      await expect(connectClient(`http://localhost:${port}`, 'invalid-jwt')).rejects.toBeTruthy();
    } finally {
      io.close();
      httpServer.close();
    }
  });

  it('refuses non-members on project:join and broadcasts task/comment/mention events to members', async () => {
    const app = createApp();
    const httpServer = http.createServer(app);
    const io = initSocketServer(httpServer);

    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    const baseUrl = `http://localhost:${port}`;

    try {
      const userA = await request(app)
        .post('/api/v1/auth/register')
        .send({ name: 'Alice', email: 'alice@rt.com', password: 'Password123!' });
      const userB = await request(app)
        .post('/api/v1/auth/register')
        .send({ name: 'Bob', email: 'bob@rt.com', password: 'Password123!' });
      const outsider = await request(app)
        .post('/api/v1/auth/register')
        .send({ name: 'Eve', email: 'eve@rt.com', password: 'Password123!' });

      const ws = await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userA.body.accessToken}`)
        .send({ name: 'Realtime WS' });
      const workspaceId = ws.body.workspace.id;

      const inv = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/invites`)
        .set('Authorization', `Bearer ${userA.body.accessToken}`)
        .send({ email: 'bob@rt.com', role: 'member' });

      await request(app)
        .post(`/api/v1/invites/${inv.body.invite.token}/accept`)
        .set('Authorization', `Bearer ${userB.body.accessToken}`);

      const proj = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/projects`)
        .set('Authorization', `Bearer ${userA.body.accessToken}`)
        .send({ name: 'RT Project', key: 'RT' });
      const projectId = proj.body.project.id;

      const board = await request(app)
        .get(`/api/v1/projects/${projectId}/board`)
        .set('Authorization', `Bearer ${userA.body.accessToken}`);
      const todoColId = board.body.columns[0].id;
      const inProgressColId = board.body.columns[1].id;

      const socketB = await connectClient(baseUrl, userB.body.accessToken);
      const socketOutsider = await connectClient(baseUrl, outsider.body.accessToken);

      // 1. Outsider refused on project:join
      const outsiderAck = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        socketOutsider.emit(SOCKET_EVENTS.PROJECT_JOIN, { projectId }, resolve);
      });
      expect(outsiderAck.ok).toBe(false);

      // 2. Member B joins project room & receives presence:update
      const presencePromise = new Promise<{ users: Array<{ userId: string }> }>((resolve) => {
        socketB.once(SOCKET_EVENTS.PRESENCE_UPDATE, resolve);
      });
      const memberAck = await new Promise<{ ok: boolean }>((resolve) => {
        socketB.emit(SOCKET_EVENTS.PROJECT_JOIN, { projectId }, resolve);
      });
      expect(memberAck.ok).toBe(true);
      const presence = await presencePromise;
      expect(presence.users.some((u) => u.userId === userB.body.user.id)).toBe(true);

      // 3. Task created -> Member B receives task:created
      const createdPromise = new Promise<{
        actorId: string;
        clientMutationId?: string;
        data: { id: string; title: string };
      }>((resolve) => {
        socketB.once(SOCKET_EVENTS.TASK_CREATED, resolve);
      });

      const taskRes = await request(app)
        .post(`/api/v1/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${userA.body.accessToken}`)
        .send({
          columnId: todoColId,
          title: 'Sync across sockets',
          clientMutationId: 'cm-create-1',
        });

      const createdEvt = await createdPromise;
      expect(createdEvt.actorId).toBe(userA.body.user.id);
      expect(createdEvt.clientMutationId).toBe('cm-create-1');
      expect(createdEvt.data.title).toBe('Sync across sockets');

      // 4. Task moved -> Member B receives task:moved
      const movedPromise = new Promise<{ data: { id: string; columnId: string } }>((resolve) => {
        socketB.once(SOCKET_EVENTS.TASK_MOVED, resolve);
      });

      await request(app)
        .patch(`/api/v1/tasks/${taskRes.body.task.id}/move`)
        .set('Authorization', `Bearer ${userA.body.accessToken}`)
        .send({ toColumnId: inProgressColId, clientMutationId: 'cm-move-1' });

      const movedEvt = await movedPromise;
      expect(movedEvt.data.columnId).toBe(inProgressColId);

      // 5. Comment mentioning Bob -> Member B receives comment:added AND live notification:new
      const commentPromise = new Promise<{ data: { body: string } }>((resolve) => {
        socketB.once(SOCKET_EVENTS.COMMENT_ADDED, resolve);
      });
      const notifPromise = new Promise<{ type: string; refs: { taskKey: string } }>((resolve) => {
        socketB.once(SOCKET_EVENTS.NOTIFICATION_NEW, resolve);
      });

      await request(app)
        .post(`/api/v1/tasks/${taskRes.body.task.id}/comments`)
        .set('Authorization', `Bearer ${userA.body.accessToken}`)
        .send({ body: 'Heads up @Bob', mentions: [userB.body.user.id] });

      const commentEvt = await commentPromise;
      const notifEvt = await notifPromise;
      expect(commentEvt.data.body).toBe('Heads up @Bob');
      expect(notifEvt.type).toBe('mention');
      expect(notifEvt.refs.taskKey).toBe('RT-1');

      socketB.disconnect();
      socketOutsider.disconnect();
    } finally {
      io.close();
      httpServer.close();
    }
  });
});
