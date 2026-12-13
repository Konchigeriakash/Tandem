import cron from 'node-cron';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { createNotification } from '../notifications/notification.service';
import { TaskModel } from './task.model';

export async function runDueSoonCheck(): Promise<number> {
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const dueSoonTasks = await TaskModel.find({
    completedAt: null,
    dueSoonNotifiedAt: null,
    dueDate: { $gte: now, $lte: in24Hours },
  }).lean();

  let notified = 0;
  for (const task of dueSoonTasks) {
    await Promise.all(
      task.assigneeIds.map((uid) =>
        createNotification({
          userId: uid.toString(),
          type: 'due_soon',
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
    await TaskModel.updateOne({ _id: task._id }, { $set: { dueSoonNotifiedAt: now } });
    notified += 1;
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
