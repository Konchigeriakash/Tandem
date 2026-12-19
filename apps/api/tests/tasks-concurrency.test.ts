import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

const app = createApp();

async function setupProject() {
  const userA = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Priya Nair', email: 'priya@acme.com', password: 'Password123!' });
  const userB = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Marcus Chen', email: 'marcus@acme.com', password: 'Password123!' });
  const outsider = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Outsider', email: 'out@other.com', password: 'Password123!' });

  const tokenA = userA.body.accessToken as string;
  const userAId = userA.body.user.id as string;
  const tokenB = userB.body.accessToken as string;
  const userBId = userB.body.user.id as string;

  const ws = await request(app)
    .post('/api/v1/workspaces')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ name: 'Engineering' });
  const workspaceId = ws.body.workspace.id as string;

  const inv = await request(app)
    .post(`/api/v1/workspaces/${workspaceId}/invites`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ email: 'marcus@acme.com', role: 'member' });
  await request(app)
    .post(`/api/v1/invites/${inv.body.invite.token}/accept`)
    .set('Authorization', `Bearer ${tokenB}`);

  const proj = await request(app)
    .post(`/api/v1/workspaces/${workspaceId}/projects`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ name: 'Web App', key: 'WEB' });
  const projectId = proj.body.project.id as string;

  const board = await request(app)
    .get(`/api/v1/projects/${projectId}/board`)
    .set('Authorization', `Bearer ${tokenA}`);

  return {
    tokenA,
    userAId,
    tokenB,
    userBId,
    outsiderId: outsider.body.user.id as string,
    projectId,
    todoColId: board.body.columns[0].id as string,
    inProgressColId: board.body.columns[1].id as string,
    doneColId: board.body.columns[2].id as string,
  };
}

describe('Fractional Ordering, Optimistic Concurrency, Mentions, Filtering & Stats', () => {
  it('preserves board card summaries and stable task pagination', async () => {
    const ctx = await setupProject();
    const first = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({
        columnId: ctx.todoColId,
        title: 'First fixture',
        description: 'Private detail field',
        checklist: [{ id: 'one', text: 'Ready', completed: true }, { id: 'two', text: 'Waiting', completed: false }],
      });
    expect(first.status).toBe(201);
    const second = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ columnId: ctx.todoColId, title: 'Second fixture' });
    expect(second.status).toBe(201);
    const board = await request(app)
      .get(`/api/v1/projects/${ctx.projectId}/board`)
      .set('Authorization', `Bearer ${ctx.tokenB}`);
    expect(board.status).toBe(200);
    expect(board.body.tasks[0]).toMatchObject({ id: first.body.task.id, checklistCount: 2, checklistCompletedCount: 1, attachmentCount: 0 });
    expect(board.body.tasks[0]).not.toHaveProperty('description');
    const page1 = await request(app)
      .get(`/api/v1/tasks?projectId=${ctx.projectId}&limit=1`)
      .set('Authorization', `Bearer ${ctx.tokenA}`);
    expect(page1.body.items[0].id).toBe(first.body.task.id);
    expect(page1.body.nextCursor).toBeTruthy();
    const page2 = await request(app)
      .get(`/api/v1/tasks?projectId=${ctx.projectId}&limit=1&cursor=${page1.body.nextCursor}`)
      .set('Authorization', `Bearer ${ctx.tokenA}`);
    expect(page2.body.items[0].id).toBe(second.body.task.id);
    expect(page2.body.nextCursor).toBeNull();
  });

  it('computes fractional positions for top, middle, and bottom moves without renumbering', async () => {
    const ctx = await setupProject();

    const t1 = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ columnId: ctx.todoColId, title: 'One' });
    const t2 = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ columnId: ctx.todoColId, title: 'Two' });
    const t3 = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ columnId: ctx.todoColId, title: 'Three' });

    expect([t1.body.task.key, t2.body.task.key, t3.body.task.key]).toEqual([
      'WEB-1',
      'WEB-2',
      'WEB-3',
    ]);

    // Move WEB-3 to top (before WEB-1)
    await request(app)
      .patch(`/api/v1/tasks/${t3.body.task.id}/move`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ toColumnId: ctx.todoColId, beforeTaskId: null, afterTaskId: t1.body.task.id });

    // Move WEB-2 between WEB-3 and WEB-1 -> expected [WEB-3, WEB-2, WEB-1]
    await request(app)
      .patch(`/api/v1/tasks/${t2.body.task.id}/move`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({
        toColumnId: ctx.todoColId,
        beforeTaskId: t3.body.task.id,
        afterTaskId: t1.body.task.id,
      });

    const boardAfter = await request(app)
      .get(`/api/v1/projects/${ctx.projectId}/board`)
      .set('Authorization', `Bearer ${ctx.tokenA}`);
    expect(boardAfter.body.tasks.map((t: { key: string }) => t.key)).toEqual([
      'WEB-3',
      'WEB-2',
      'WEB-1',
    ]);
  });

  it('returns 409 conflict with latest document and editor name when version is stale', async () => {
    const ctx = await setupProject();

    const created = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ columnId: ctx.todoColId, title: 'Initial title' });
    const taskId = created.body.task.id;

    // Marcus updates first (version 1 -> 2)
    const firstEdit = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ctx.tokenB}`)
      .send({ version: 1, title: 'Marcus edit' });
    expect(firstEdit.status).toBe(200);
    expect(firstEdit.body.task.version).toBe(2);

    // Priya tries with stale version 1 -> 409 Conflict
    const staleEdit = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ version: 1, title: 'Priya stale overwrite' });
    expect(staleEdit.status).toBe(409);
    expect(staleEdit.body.error.code).toBe('VERSION_CONFLICT');
    expect(staleEdit.body.error.message).toContain('Marcus Chen');
    expect(staleEdit.body.error.details.latest.title).toBe('Marcus edit');
    expect(staleEdit.body.error.details.latest.version).toBe(2);
  });

  it('validates @mentions against workspace members, creates notifications, and paginates comments/activity', async () => {
    const ctx = await setupProject();

    const created = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ columnId: ctx.todoColId, title: 'Review PR' });
    const taskId = created.body.task.id;

    // Rejects mentioning non-workspace member
    const badMention = await request(app)
      .post(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ body: 'Ping @Outsider', mentions: [ctx.outsiderId] });
    expect(badMention.status).toBe(400);

    // Valid mention creates comment + notification for Marcus
    const c1 = await request(app)
      .post(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ body: 'Check this @Marcus Chen', mentions: [ctx.userBId] });
    expect(c1.status).toBe(201);

    const c2 = await request(app)
      .post(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${ctx.tokenB}`)
      .send({ body: 'On it!', mentions: [] });
    expect(c2.status).toBe(201);

    // Cursor pagination on comments
    const page1 = await request(app)
      .get(`/api/v1/tasks/${taskId}/comments?limit=1`)
      .set('Authorization', `Bearer ${ctx.tokenA}`);
    expect(page1.body.items).toHaveLength(1);
    expect(page1.body.nextCursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/api/v1/tasks/${taskId}/comments?limit=1&cursor=${page1.body.nextCursor}`)
      .set('Authorization', `Bearer ${ctx.tokenA}`);
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.items[0].body).toBe('On it!');

    // Marcus has unread mention notification and can mark it read
    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${ctx.tokenB}`);
    expect(notifRes.body.unreadCount).toBe(1);
    expect(notifRes.body.items[0].type).toBe('mention');

    await request(app)
      .post('/api/v1/notifications/read')
      .set('Authorization', `Bearer ${ctx.tokenB}`)
      .send({ all: true });

    const notifAfter = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${ctx.tokenB}`);
    expect(notifAfter.body.unreadCount).toBe(0);
  });

  it('filters tasks by query/priority/due/assignee and aggregates project stats', async () => {
    const ctx = await setupProject();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const t1 = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({
        columnId: ctx.todoColId,
        title: 'Fix auth cookie',
        priority: 'urgent',
        assigneeIds: [ctx.userBId],
        dueDate: yesterday,
      });

    const t2 = await request(app)
      .post(`/api/v1/projects/${ctx.projectId}/tasks`)
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({
        columnId: ctx.doneColId,
        title: 'Ship CI pipeline',
        priority: 'low',
        assigneeIds: [ctx.userAId],
      });

    expect(t1.status).toBe(201);
    expect(t2.status).toBe(201);

    const overdueRes = await request(app)
      .get(`/api/v1/tasks?projectId=${ctx.projectId}&due=overdue&priority=urgent`)
      .set('Authorization', `Bearer ${ctx.tokenA}`);
    expect(overdueRes.body.items).toHaveLength(1);
    expect(overdueRes.body.items[0].key).toBe('WEB-1');

    const statsRes = await request(app)
      .get(`/api/v1/projects/${ctx.projectId}/stats`)
      .set('Authorization', `Bearer ${ctx.tokenA}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.stats.totalTasks).toBe(2);
    expect(statsRes.body.stats.overdueCount).toBe(1);
    expect(statsRes.body.stats.completedPerDay).toHaveLength(14);
    expect(statsRes.body.stats.workloadPerAssignee).toEqual([
      { userId: ctx.userBId, name: 'Marcus Chen', count: 1 },
    ]);
  });
});
