import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { TaskModel } from '../src/modules/tasks/task.model';
import { runDueSoonCheck } from '../src/modules/tasks/dueSoonJob';

const app = createApp();

describe('Task Attachments & Due-Soon Cron Job', () => {
  it('uploads valid attachment, rejects disallowed mime types, and deletes attachment', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Uploader', email: 'upload@acme.com', password: 'Password123!' });
    const token = reg.body.accessToken as string;

    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Files WS' });
    const proj = await request(app)
      .post(`/api/v1/workspaces/${ws.body.workspace.id}/projects`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Docs', key: 'DOC' });
    const board = await request(app)
      .get(`/api/v1/projects/${proj.body.project.id}/board`)
      .set('Authorization', `Bearer ${token}`);
    const task = await request(app)
      .post(`/api/v1/projects/${proj.body.project.id}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ columnId: board.body.columns[0].id, title: 'Attach spec' });
    const taskId = task.body.task.id as string;

    // Valid text attachment
    const okUpload = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('hello tandem'), {
        filename: 'spec.txt',
        contentType: 'text/plain',
      });
    expect(okUpload.status).toBe(201);
    expect(okUpload.body.attachment.filename).toBe('spec.txt');
    expect(okUpload.body.attachment.url).toMatch(/^\/api\/v1\/tasks\/.+\/download$/);
    const url = okUpload.body.attachment.url as string;
    expect((await request(app).get(url)).status).toBe(401);
    const outsider = await request(app).post('/api/v1/auth/register').send({ name: 'Outsider', email: 'outsider@acme.com', password: 'Password123!' });
    expect((await request(app).get(url).set('Authorization', `Bearer ${outsider.body.accessToken}`)).status).toBe(403);
    const download = await request(app).get(url).set('Authorization', `Bearer ${token}`);
    expect(download.status).toBe(200);
    expect(download.headers['content-disposition']).toContain('attachment');
    expect(download.body.toString()).toBe('hello tandem');
    const disguised = await request(app).post(`/api/v1/tasks/${taskId}/attachments`).set('Authorization', `Bearer ${token}`).attach('file', Buffer.from('not a png'), { filename: 'fake.png', contentType: 'image/png' });
    expect(disguised.status).toBe(400);

    // Disallowed mime type
    const badUpload = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('MZ'), {
        filename: 'payload.exe',
        contentType: 'application/x-msdownload',
      });
    expect(badUpload.status).toBe(400);

    // Delete attachment
    const delRes = await request(app)
      .delete(`/api/v1/tasks/${taskId}/attachments/${okUpload.body.attachment.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);

    // Leave one slot, then race two uploads against the database-side capacity predicate.
    await TaskModel.updateOne({ _id: taskId }, { $set: { attachments: Array.from({ length: 9 }, (_, i) => ({
      id: `fixture-${i}`, filename: 'fixture.txt', mimeType: 'text/plain', sizeBytes: 1,
      url: `/uploads/fixture-${i}.txt`, uploadedBy: reg.body.user.id, uploadedAt: new Date(),
    })) } });
    const upload = () => request(app).post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('race'), { filename: 'race.txt', contentType: 'text/plain' });
    const results = await Promise.all([upload(), upload()]);
    expect(results.filter((result) => result.status === 201)).toHaveLength(1);
    expect(results.filter((result) => [400, 409].includes(result.status))).toHaveLength(1);
    expect((await TaskModel.findById(taskId))?.attachments).toHaveLength(10);
    const winning = results.find((result) => result.status === 201)!;
    await request(app).delete(`/api/v1/tasks/${taskId}/attachments/${winning.body.attachment.id}`)
      .set('Authorization', `Bearer ${token}`).expect(200);
  });

  it('sends due-soon notification once for tasks due within 24 hours', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Cron User', email: 'cron@acme.com', password: 'Password123!' });
    const token = reg.body.accessToken as string;
    const userId = reg.body.user.id as string;

    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cron WS' });
    const proj = await request(app)
      .post(`/api/v1/workspaces/${ws.body.workspace.id}/projects`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cron Proj', key: 'CRON' });
    const board = await request(app)
      .get(`/api/v1/projects/${proj.body.project.id}/board`)
      .set('Authorization', `Bearer ${token}`);

    const in6Hours = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
    await request(app)
      .post(`/api/v1/projects/${proj.body.project.id}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        columnId: board.body.columns[0].id,
        title: 'Due soon task',
        assigneeIds: [userId],
        dueDate: in6Hours,
      });

    const [firstCount, concurrentCount] = await Promise.all([runDueSoonCheck(), runDueSoonCheck()]);
    expect(firstCount + concurrentCount).toBe(1);

    // Idempotent second run does not re-notify
    const secondCount = await runDueSoonCheck();
    expect(secondCount).toBe(0);

    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${token}`);
    expect(notifRes.body.items).toHaveLength(1);
    expect(notifRes.body.items[0].type).toBe('due_soon');
  });

  it('exercises Cloudinary upload path with mocked fetch and paginates project activity', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Cloud User', email: 'cloud@acme.com', password: 'Password123!' });
    const token = reg.body.accessToken as string;

    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cloud WS' });
    const proj = await request(app)
      .post(`/api/v1/workspaces/${ws.body.workspace.id}/projects`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cloud Proj', key: 'CLD' });
    const projectId = proj.body.project.id as string;

    const board = await request(app)
      .get(`/api/v1/projects/${projectId}/board`)
      .set('Authorization', `Bearer ${token}`);
    const task = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ columnId: board.body.columns[0].id, title: 'Cloud attachment' });

    const prevName = env.CLOUDINARY_CLOUD_NAME;
    const prevKey = env.CLOUDINARY_API_KEY;
    const prevSecret = env.CLOUDINARY_API_SECRET;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/spec.png' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    try {
      env.CLOUDINARY_CLOUD_NAME = 'demo';
      env.CLOUDINARY_API_KEY = 'key123';
      env.CLOUDINARY_API_SECRET = 'secret123';

      const uploadRes = await request(app)
        .post(`/api/v1/tasks/${task.body.task.id}/attachments`)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
          filename: 'spec.png',
          contentType: 'image/png',
        });

      expect(uploadRes.status).toBe(201);
      expect(uploadRes.body.attachment.url).toMatch(/^\/api\/v1\/tasks\/.+\/download$/);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      env.CLOUDINARY_CLOUD_NAME = prevName;
      env.CLOUDINARY_API_KEY = prevKey;
      env.CLOUDINARY_API_SECRET = prevSecret;
      fetchSpy.mockRestore();
    }

    const actRes = await request(app)
      .get(`/api/v1/projects/${projectId}/activity?limit=1`)
      .set('Authorization', `Bearer ${token}`);
    expect(actRes.status).toBe(200);
    expect(actRes.body.items).toHaveLength(1);
    expect(actRes.body.nextCursor).toBeTruthy();

    const notFoundRoute = await request(app).get('/does-not-exist');
    expect(notFoundRoute.status).toBe(404);
  });
});
