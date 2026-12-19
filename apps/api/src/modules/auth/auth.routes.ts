import { Router, type Request, type Response, type NextFunction } from 'express';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import { loginSchema, registerSchema } from '@tandem/shared';
import { authenticate } from '../../middleware/authenticate';
import { authRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import {
  loginController,
  logoutController,
  meController,
  refreshController,
  registerController,
} from './auth.controller';

export const authRouter = Router();

function requireTrustedOrigin(req: Request, _res: Response, next: NextFunction) {
  const origin = req.get('origin');
  if (origin && !env.corsOriginsList.includes(origin)) {
    return next(AppError.forbidden('Untrusted request origin'));
  }
  next();
}

authRouter.use('/auth', requireTrustedOrigin);

authRouter.post('/auth/register', authRateLimiter, validate({ body: registerSchema }), registerController);
authRouter.post('/auth/login', authRateLimiter, validate({ body: loginSchema }), loginController);
authRouter.post('/auth/refresh', authRateLimiter, refreshController);
authRouter.post('/auth/logout', logoutController);
authRouter.get('/me', authenticate, meController);
