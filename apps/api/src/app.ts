import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './config/logger';
import { authenticate } from './middleware/authenticate';
import { errorHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimit';
import { activityRouter } from './modules/activity/activity.routes';
import { authRouter } from './modules/auth/auth.routes';
import { commentRouter } from './modules/comments/comment.routes';
import { notificationRouter } from './modules/notifications/notification.routes';
import { projectRouter } from './modules/projects/project.routes';
import { taskRouter } from './modules/tasks/task.routes';
import { workspaceRouter } from './modules/workspaces/workspace.routes';
import { AppError } from './utils/AppError';

export function createApp() {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: env.corsOriginsList,
      credentials: true,
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ ok: ready, uptime: process.uptime() });
  });

  const apiV1 = express.Router();
  apiV1.use(apiRateLimiter);
  apiV1.use(authRouter);
  apiV1.use(authenticate);
  apiV1.use(workspaceRouter);
  apiV1.use(projectRouter);
  apiV1.use(taskRouter);
  apiV1.use(commentRouter);
  apiV1.use(activityRouter);
  apiV1.use(notificationRouter);

  app.use('/api/v1', apiV1);

  app.use((_req, _res, next) => {
    next(AppError.notFound('Route not found'));
  });

  app.use(errorHandler);

  return app;
}
