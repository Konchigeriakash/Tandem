import cron from 'node-cron';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { NotificationModel } from '../notifications/notification.model';
import { MembershipModel } from '../workspaces/workspace.model';
import { createNotification } from '../notifications/notification.service';
import { TaskModel } from './task.model';

export async function runDueSoonCheck(): Promise<number> {
  await NotificationModel.init();
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const dueSoonTasks = await TaskModel.find({
    completedAt: null,
    dueSoonNotifiedAt: null,
    dueDate: { $gte: now, $lte: in24Hours },
  }).lean();

  let notified = 0;
  for (const task of dueSoonTasks) {
    const assignees = await MembershipModel.find({ workspaceId: task.workspaceId, userId: { $in: task.assigneeIds } }).select('userId').lean();
    await Promise.all(
      assignees.map(({ userId: uid }) =>
        createNotification({
          userId: uid.toString(),
          type: 'due_soon',
          dedupeKey: `due:${task._id}:${task.dueDate?.toISOString()}`,
          refs: {
            workspaceId: task.workspaceId.toString(),
            projectId: task.projectId.toString(),
            taskId: task._id.toString(),
            taskKey: task.key,
            taskTitle: task.title,
          },
        }),
      ),
    );
    const result = await TaskModel.updateOne({ _id: task._id, dueDate: task.dueDate, completedAt: null, dueSoonNotifiedAt: null }, { $set: { dueSoonNotifiedAt: now } });
    notified += result.modifiedCount;
  }

  return notified;
}

export function startDueSoonJob(): cron.ScheduledTask | null {
  if (env.NODE_ENV === 'test') return null;
  if (!cron.validate(env.DUE_SOON_CRON)) {
    logger.warn({ expr: env.DUE_SOON_CRON }, 'Invalid DUE_SOON_CRON expression; job skipped');
    return null;
  }

  const job = cron.schedule(env.DUE_SOON_CRON, async () => {
    try {
      const count = await runDueSoonCheck();
      if (count > 0) {
        logger.info({ count }, 'Sent due-soon task notifications');
      }
    } catch (err) {
      logger.error({ err }, 'Error in due-soon cron job');
    }
  });

  return job;
}
