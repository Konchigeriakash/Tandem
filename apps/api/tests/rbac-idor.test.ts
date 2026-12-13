import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

const app = createApp();

async function registerUser(name: string, email: string) {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'Password123!' });
  return {
    id: res.body.user.id as string,
    email,
    token: res.body.accessToken as string,
  };
}

async function setupWorkspaceWithRoles() {
  const owner = await registerUser('Owner', 'owner@acme.com');
  const admin = await registerUser('Admin', 'admin@acme.com');
  const member = await registerUser('Member', 'member@acme.com');
  const viewer = await registerUser('Viewer', 'viewer@acme.com');

  const wsRes = await request(app)
    .post('/api/v1/workspaces')
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ name: 'Acme Engineering' });
  const workspaceId = wsRes.body.workspace.id as string;

  for (const [u, role] of [
    [admin, 'admin'],
    [member, 'member'],
    [viewer, 'viewer'],
  ] as const) {
    const inv = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/invites`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: u.email, role });
    await request(app)
      .post(`/api/v1/invites/${inv.body.invite.token}/accept`)
      .set('Authorization', `Bearer ${u.token}`);
  }

  const projRes = await request(app)
    .post(`/api/v1/workspaces/${workspaceId}/projects`)
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ name: 'Core Platform', key: 'CORE' });
  const projectId = projRes.body.project.id as string;

  const boardRes = await request(app)
    .get(`/api/v1/projects/${projectId}/board`)
    .set('Authorization', `Bearer ${owner.token}`);

  const todoColId = boardRes.body.columns[0].id as string;
  const doneColId = boardRes.body.columns[2].id as string;

  const taskRes = await request(app)
    .post(`/api/v1/projects/${projectId}/tasks`)
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ columnId: todoColId, title: 'Seeded task' });

  return {
    owner,
    admin,
    member,
    viewer,
    workspaceId,
    projectId,
    todoColId,
    doneColId,
    taskId: taskRes.body.task.id as string,
  };
}

describe('RBAC Matrix & Cross-Workspace IDOR Protection', () => {
  it('enforces the full Owner/Admin/Member/Viewer permission matrix', async () => {
    const ctx = await setupWorkspaceWithRoles();

    // 1. VIEWER: can view, blocked (403) on all mutations
    expect(
      (
        await request(app)
          .get(`/api/v1/projects/${ctx.projectId}/board`)
          .set('Authorization', `Bearer ${ctx.viewer.token}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .post(`/api/v1/projects/${ctx.projectId}/tasks`)
          .set('Authorization', `Bearer ${ctx.viewer.token}`)
          .send({ columnId: ctx.todoColId, title: 'Viewer blocked' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/v1/tasks/${ctx.taskId}`)
          .set('Authorization', `Bearer ${ctx.viewer.token}`)
          .send({ version: 1, title: 'Blocked' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/v1/tasks/${ctx.taskId}/move`)
          .set('Authorization', `Bearer ${ctx.viewer.token}`)
          .send({ toColumnId: ctx.doneColId })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/v1/tasks/${ctx.taskId}/comments`)
          .set('Authorization', `Bearer ${ctx.viewer.token}`)
          .send({ body: 'Blocked comment' })
      ).status,
    ).toBe(403);

    // 2. MEMBER: can create/edit/move tasks & comment, blocked (403) on columns, projects, invites, workspace delete
    const memberTask = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.member.token}`)
      .send({ columnId: ctx.todoColId, title: 'Member task' });
    expect(memberTask.status).toBe(201);

    expect(
      (
        await request(app)
          .patch(`/api/v1/tasks/${memberTask.body.task.id}/move`)
          .set('Authorization', `Bearer ${ctx.member.token}`)
          .send({ toColumnId: ctx.doneColId })
      ).status,
    ).toBe(200);

    expect(
      (
        await request(app)
          .post(`/api/v1/tasks/${memberTask.body.task.id}/comments`)
          .set('Authorization', `Bearer ${ctx.member.token}`)
          .send({ body: 'Member comment' })
      ).status,
    ).toBe(201);

    expect(
      (
        await request(app)
          .post(`/api/v1/projects/${ctx.projectId}/columns`)
          .set('Authorization', `Bearer ${ctx.member.token}`)
          .send({ name: 'QA', category: 'in_progress' })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .post(`/api/v1/workspaces/${ctx.workspaceId}/invites`)
          .set('Authorization', `Bearer ${ctx.member.token}`)
          .send({ email: 'new@acme.com', role: 'viewer' })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .delete(`/api/v1/workspaces/${ctx.workspaceId}`)
          .set('Authorization', `Bearer ${ctx.member.token}`)
      ).status,
    ).toBe(403);

    // 3. ADMIN: can create columns, manage member roles, create projects, blocked (403) on deleting workspace or demoting owner
    const adminCol = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/columns`)
      .set('Authorization', `Bearer ${ctx.admin.token}`)
      .send({ name: 'Review', category: 'in_progress' });
    expect(adminCol.status).toBe(201);

    const roleUpdate = await request(app)
      .patch(`/api/v1/workspaces/${ctx.workspaceId}/members/${ctx.viewer.id}`)
      .set('Authorization', `Bearer ${ctx.admin.token}`)
      .send({ role: 'member' });
    expect(roleUpdate.status).toBe(200);
    expect(roleUpdate.body.member.role).toBe('member');

    const demoteOwner = await request(app)
      .patch(`/api/v1/workspaces/${ctx.workspaceId}/members/${ctx.owner.id}`)
      .set('Authorization', `Bearer ${ctx.admin.token}`)
      .send({ role: 'viewer' });
    expect(demoteOwner.status).toBe(403);

    expect(
      (
        await request(app)
          .delete(`/api/v1/workspaces/${ctx.workspaceId}`)
          .set('Authorization', `Bearer ${ctx.admin.token}`)
      ).status,
    ).toBe(403);

    // 4. OWNER: can delete workspace
    expect(
      (
        await request(app)
          .delete(`/api/v1/workspaces/${ctx.workspaceId}`)
          .set('Authorization', `Bearer ${ctx.owner.token}`)
      ).status,
    ).toBe(200);
  });

  it('blocks all cross-workspace IDOR access attempts and mismatched invite acceptance', async () => {
    const ctx = await setupWorkspaceWithRoles();
    const outsider = await registerUser('Outsider', 'outsider@rival.com');

    // Outsider creates their own workspace so they are a legitimate authenticated user elsewhere
    await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Rival Org' });

    const idorEndpoints = [
      request(app).get(`/api/v1/workspaces/${ctx.workspaceId}/members`),
      request(app).get(`/api/v1/workspaces/${ctx.workspaceId}/projects`),
      request(app).get(`/api/v1/projects/${ctx.projectId}/board`),
      request(app).get(`/api/v1/projects/${ctx.projectId}/stats`),
      request(app).get(`/api/v1/projects/${ctx.projectId}/activity`),
      request(app).get(`/api/v1/tasks?projectId=${ctx.projectId}`),
      request(app).get(`/api/v1/tasks/${ctx.taskId}`),
      request(app).get(`/api/v1/tasks/${ctx.taskId}/comments`),
      request(app)
        .patch(`/api/v1/tasks/${ctx.taskId}`)
        .send({ version: 1, title: 'IDOR overwrite' }),
      request(app)
        .patch(`/api/v1/columns/${ctx.todoColId}`)
        .send({ name: 'IDOR col' }),
      request(app).delete(`/api/v1/tasks/${ctx.taskId}`),
    ];

    for (const reqPromise of idorEndpoints) {
      const res = await reqPromise.set('Authorization', `Bearer ${outsider.token}`);
      expect(res.status).toBe(403);
    }

    // Invite issued for someone else cannot be accepted by outsider
    const inv = await request(app)
      .post(`/api/v1/workspaces/${ctx.workspaceId}/invites`)
      .set('Authorization', `Bearer ${ctx.owner.token}`)
      .send({ email: 'intended@acme.com', role: 'member' });

    const hijackInvite = await request(app)
      .post(`/api/v1/invites/${inv.body.invite.token}/accept`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(hijackInvite.status).toBe(403);
  });
});
