import { connectDB, disconnectDB } from '../config/db';
import { logger } from '../config/logger';
import { UserModel } from '../modules/auth/auth.model';
import { ActivityModel } from '../modules/activity/activity.model';
import { CommentModel } from '../modules/comments/comment.model';
import { NotificationModel } from '../modules/notifications/notification.model';
import { ColumnModel, ProjectModel } from '../modules/projects/project.model';
import { TaskModel } from '../modules/tasks/task.model';
import { MembershipModel, WorkspaceModel } from '../modules/workspaces/workspace.model';
import { hashPassword } from '../utils/crypto';
import { computePositionBetween } from '../utils/ordering';

async function seed() {
  await connectDB();

  const demoEmail = 'alex@tandem.dev';
  const existing = await UserModel.findOne({ email: demoEmail }).lean();
  if (existing) {
    logger.info('Demo workspace already seeded; skipping.');
    await disconnectDB();
    return;
  }

  const passwordHash = await hashPassword('DemoPass123!');

  const [alex, priya, marcus, viewerUser] = await UserModel.create([
    { name: 'Alex Rivera', email: 'alex@tandem.dev', passwordHash },
    { name: 'Priya Nair', email: 'priya@tandem.dev', passwordHash },
    { name: 'Marcus Chen', email: 'marcus@tandem.dev', passwordHash },
    { name: 'Sam Taylor', email: 'sam@tandem.dev', passwordHash },
  ]);

  const workspace = await WorkspaceModel.create({
    name: 'Acme Engineering',
    slug: 'acme-engineering',
    ownerId: alex._id,
  });

  await MembershipModel.create([
    { workspaceId: workspace._id, userId: alex._id, role: 'owner' },
    { workspaceId: workspace._id, userId: priya._id, role: 'admin' },
    { workspaceId: workspace._id, userId: marcus._id, role: 'member' },
    { workspaceId: workspace._id, userId: viewerUser._id, role: 'viewer' },
  ]);

  const project = await ProjectModel.create({
    workspaceId: workspace._id,
    name: 'Web Platform v2',
    key: 'WEB',
    description: 'Core web client, real-time sync engine, and analytics pipeline.',
    taskCounter: 6,
  });

  const p1 = computePositionBetween(null, null);
  const p2 = computePositionBetween(p1, null);
  const p3 = computePositionBetween(p2, null);

  const [colTodo, colProgress, colDone] = await ColumnModel.create([
    { projectId: project._id, name: 'To Do', position: p1, category: 'todo' },
    { projectId: project._id, name: 'In Progress', position: p2, category: 'in_progress', wipLimit: 4 },
    { projectId: project._id, name: 'Done', position: p3, category: 'done' },
  ]);

  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  const tPos1 = computePositionBetween(null, null);
  const tPos2 = computePositionBetween(tPos1, null);
  const tPos3 = computePositionBetween(null, null);
  const tPos4 = computePositionBetween(tPos3, null);
  const tPos5 = computePositionBetween(null, null);
  const tPos6 = computePositionBetween(tPos5, null);

  const tasks = await TaskModel.create([
    {
      workspaceId: workspace._id,
      projectId: project._id,
      columnId: colTodo._id,
      number: 1,
      key: 'WEB-1',
      title: 'Implement keyboard-accessible card reordering',
      description: 'Use `dnd-kit` keyboard sensor and announce drag positions for screen readers.',
      assigneeIds: [marcus._id],
      reporterId: alex._id,
      priority: 'high',
      labels: [
        { name: 'frontend', color: '#2563EB' },
        { name: 'a11y', color: '#7C3AED' },
      ],
      dueDate: daysFromNow(2),
      position: tPos1,
      version: 1,
      checklist: [
        { id: 'c1', text: 'Configure KeyboardSensor with sortableKeyboardCoordinates', completed: true },
        { id: 'c2', text: 'Verify focus ring contrast in dark mode', completed: false },
      ],
    },
    {
      workspaceId: workspace._id,
      projectId: project._id,
      columnId: colTodo._id,
      number: 2,
      key: 'WEB-2',
      title: 'Add Redis adapter runbook for multi-node Socket.io',
      description: 'Document sticky session requirements and presence map migration.',
      assigneeIds: [priya._id],
      reporterId: alex._id,
      priority: 'medium',
      labels: [{ name: 'infra', color: '#059669' }],
      dueDate: daysFromNow(5),
      position: tPos2,
      version: 1,
    },
    {
      workspaceId: workspace._id,
      projectId: project._id,
      columnId: colProgress._id,
      number: 3,
      key: 'WEB-3',
      title: 'Optimistic concurrency conflict resolution banner',
      description: 'When PATCH returns 409, show who edited last and allow reviewing latest state.',
      assigneeIds: [alex._id, priya._id],
      reporterId: priya._id,
      priority: 'urgent',
      labels: [{ name: 'sync', color: '#DC2626' }],
      dueDate: daysAgo(1), // overdue for dashboard visibility
      position: tPos3,
      version: 2,
      lastEditedById: priya._id,
    },
    {
      workspaceId: workspace._id,
      projectId: project._id,
      columnId: colProgress._id,
      number: 4,
      key: 'WEB-4',
      title: 'MongoDB aggregation pipeline for sprint throughput',
      description: 'Group completed tasks over 14 days and calculate active workload per assignee.',
      assigneeIds: [marcus._id],
      reporterId: alex._id,
      priority: 'high',
      labels: [{ name: 'backend', color: '#D97706' }],
      dueDate: daysFromNow(1),
      position: tPos4,
      version: 1,
    },
    {
      workspaceId: workspace._id,
      projectId: project._id,
      columnId: colDone._id,
      number: 5,
      key: 'WEB-5',
      title: 'Rotating refresh token family & reuse detection',
      description: 'Revoke entire token family if a previously rotated refresh token is presented.',
      assigneeIds: [alex._id],
      reporterId: alex._id,
      priority: 'urgent',
      labels: [{ name: 'security', color: '#DC2626' }],
      completedAt: daysAgo(2),
      position: tPos5,
      version: 1,
    },
    {
      workspaceId: workspace._id,
      projectId: project._id,
      columnId: colDone._id,
      number: 6,
      key: 'WEB-6',
      title: 'Fractional indexing server-side position calculation',
      description: 'Compute lexicographic position between neighbors without renumbering siblings.',
      assigneeIds: [priya._id],
      reporterId: alex._id,
      priority: 'medium',
      labels: [{ name: 'backend', color: '#D97706' }],
      completedAt: daysAgo(1),
      position: tPos6,
      version: 1,
    },
  ]);

  await CommentModel.create([
    {
      taskId: tasks[2]._id,
      authorId: priya._id,
      body: 'Hey @Alex Rivera, I updated the 409 payload to return `lastEditedBy` so the banner names the editor.',
      mentions: [alex._id],
    },
    {
      taskId: tasks[2]._id,
      authorId: alex._id,
      body: 'Awesome — wiring the conflict banner in the drawer now.',
      mentions: [],
    },
  ]);

  await ActivityModel.create([
    {
      projectId: project._id,
      actorId: alex._id,
      type: 'project.created',
      meta: { name: project.name, key: project.key },
    },
    {
      projectId: project._id,
      taskId: tasks[2]._id,
      actorId: priya._id,
      type: 'task.updated',
      meta: { key: tasks[2].key, fields: ['description'] },
    },
    {
      projectId: project._id,
      taskId: tasks[5]._id,
      actorId: priya._id,
      type: 'task.moved',
      meta: { key: tasks[5].key, fromColumnName: 'In Progress', toColumnName: 'Done' },
    },
  ]);

  await NotificationModel.create([
    {
      userId: alex._id,
      type: 'mention',
      refs: {
        workspaceId: workspace._id.toString(),
        projectId: project._id.toString(),
        taskId: tasks[2]._id.toString(),
        taskKey: tasks[2].key,
        taskTitle: tasks[2].title,
        actorName: priya.name,
        message: 'I updated the 409 payload to return lastEditedBy...',
      },
    },
  ]);

  logger.info('Seeded demo workspace "Acme Engineering" (alex@tandem.dev / DemoPass123!)');
  await disconnectDB();
}

seed().catch((err) => {
  logger.error({ err }, 'Seed script failed');
  process.exit(1);
});
