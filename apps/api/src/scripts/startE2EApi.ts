import http from 'node:http';
import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { UserModel } from '../modules/auth/auth.model';
import { ColumnModel, ProjectModel } from '../modules/projects/project.model';
import { TaskModel } from '../modules/tasks/task.model';
import { MembershipModel, WorkspaceModel } from '../modules/workspaces/workspace.model';
import { initSocketServer } from '../realtime/socket';
import { hashPassword } from '../utils/crypto';
import { computePositionBetween } from '../utils/ordering';

async function main() {
  const cachedDir = path.resolve(__dirname, '../../../../node_modules/.cache/mongodb-memory-server');
  const mongo = await MongoMemoryServer.create({
    binary: { downloadDir: cachedDir },
  });
  await mongoose.connect(mongo.getUri());

  const passwordHash = await hashPassword('DemoPass123!');
  const [alex, priya] = await UserModel.create([
    { name: 'Alex Rivera', email: 'alex@tandem.dev', passwordHash },
    { name: 'Priya Nair', email: 'priya@tandem.dev', passwordHash },
  ]);

  const ws = await WorkspaceModel.create({
    name: 'Acme Engineering',
    slug: 'acme-engineering',
    ownerId: alex._id,
  });

  await MembershipModel.create([
    { workspaceId: ws._id, userId: alex._id, role: 'owner' },
    { workspaceId: ws._id, userId: priya._id, role: 'admin' },
  ]);

  const project = await ProjectModel.create({
    workspaceId: ws._id,
    name: 'Web Platform v2',
    key: 'WEB',
    taskCounter: 1,
  });

  const p1 = computePositionBetween(null, null);
  const p2 = computePositionBetween(p1, null);
  const p3 = computePositionBetween(p2, null);

  const [colTodo] = await ColumnModel.create([
    { projectId: project._id, name: 'To Do', position: p1, category: 'todo' },
    { projectId: project._id, name: 'In Progress', position: p2, category: 'in_progress' },
    { projectId: project._id, name: 'Done', position: p3, category: 'done' },
  ]);

  await TaskModel.create({
    workspaceId: ws._id,
    projectId: project._id,
    columnId: colTodo._id,
    number: 1,
    key: 'WEB-1',
    title: 'Existing E2E task',
    reporterId: alex._id,
    priority: 'medium',
    position: computePositionBetween(null, null),
    version: 1,
  });

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  const port = Number(process.env.PORT || 4000);
  await new Promise<void>((resolve) => httpServer.listen(port, resolve));
  console.log(`E2E_API_READY:${port}`);

  const shutdown = async () => {
    httpServer.close();
    await mongoose.disconnect();
    await mongo.stop();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
