import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  getMe,
  loginUser,
  logoutSession,
  REFRESH_COOKIE_NAME,
  registerUser,
  rotateRefreshToken,
} from './auth.service';

function getRefreshCookieOptions(expiresAt: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    expires: expiresAt,
    path: '/api/v1/auth',
  };
}

export const registerController = asyncHandler(async (req: Request, res: Response) => {
  const result = await registerUser(req.body);
  res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, getRefreshCookieOptions(result.expiresAt));
  res.status(201).json({
    user: result.user,
    accessToken: result.accessToken,
  });
});

export const loginController = asyncHandler(async (req: Request, res: Response) => {
  const result = await loginUser(req.body);
  res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, getRefreshCookieOptions(result.expiresAt));
  res.status(200).json({
    user: result.user,
    accessToken: result.accessToken,
  });
});

export const refreshController = asyncHandler(async (req: Request, res: Response) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  try {
    const result = await rotateRefreshToken(rawToken);
    res.cookie(
      REFRESH_COOKIE_NAME,
      result.rawRefreshToken,
      getRefreshCookieOptions(result.expiresAt),
    );
    res.status(200).json({
      user: result.user,
      accessToken: result.accessToken,
    });
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    throw err;
  }
});

export const logoutController = asyncHandler(async (req: Request, res: Response) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await logoutSession(rawToken);
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  res.status(200).json({ ok: true });
});

export const meController = asyncHandler(async (req: Request, res: Response) => {
  const user = await getMe(req.user!.id);
  res.status(200).json({ user });
});
