import { Router } from 'express';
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

authRouter.post('/auth/register', authRateLimiter, validate({ body: registerSchema }), registerController);
authRouter.post('/auth/login', authRateLimiter, validate({ body: loginSchema }), loginController);
authRouter.post('/auth/refresh', authRateLimiter, refreshController);
authRouter.post('/auth/logout', logoutController);
authRouter.get('/me', authenticate, meController);
