import crypto from 'node:crypto';
import type { RegisterInput, LoginInput, UserSummary } from '@tandem/shared';
import { env } from '../../config/env';
import { signAccessToken } from '../../middleware/authenticate';
import { AppError } from '../../utils/AppError';
import { generateOpaqueToken, hashPassword, hashToken, verifyPassword } from '../../utils/crypto';
import { RefreshFamilyModel, RefreshTokenModel, UserModel, type UserDocument } from './auth.model';

export const REFRESH_COOKIE_NAME = 'tandem_refresh_token';

function toUserSummary(user: UserDocument): UserSummary {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
  };
}

const refreshLifetimeMs = env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000;

async function requireActiveFamily(familyId: string, expiresAt: Date) {
  const family = await RefreshFamilyModel.findOneAndUpdate(
    { familyId },
    { $setOnInsert: { revokedAt: null }, $max: { expiresAt } },
    { upsert: true, new: true },
  );
  if (!family || family.revokedAt) {
    throw AppError.unauthorized('Session family revoked', 'TOKEN_REUSE_DETECTED');
  }
}

async function revokeFamily(familyId: string) {
  const now = new Date();
  // Persist revocation independently so a concurrent rotation cannot create a valid successor.
  await RefreshFamilyModel.updateOne(
    { familyId },
    { $set: { revokedAt: now }, $max: { expiresAt: new Date(now.getTime() + refreshLifetimeMs) } },
    { upsert: true },
  );
  await RefreshTokenModel.updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: now } });
}

async function issueSessionTokens(user: UserDocument, existingFamilyId?: string) {
  const familyId = existingFamilyId ?? crypto.randomUUID();
  const rawRefreshToken = generateOpaqueToken(40);
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + refreshLifetimeMs);

  await requireActiveFamily(familyId, expiresAt);
  await RefreshTokenModel.create({
    userId: user._id,
    familyId,
    tokenHash,
    expiresAt,
  });

  await requireActiveFamily(familyId, expiresAt);

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    email: user.email,
    name: user.name,
  });

  return {
    accessToken,
    rawRefreshToken,
    expiresAt,
  };
}

export async function registerUser(input: RegisterInput) {
  const existing = await UserModel.findOne({ email: input.email }).lean();
  if (existing) {
    throw AppError.conflict('An account with this email already exists', undefined, 'EMAIL_EXISTS');
  }

  const passwordHash = await hashPassword(input.password);
  const user = await UserModel.create({
    name: input.name,
    email: input.email,
    passwordHash,
  });

  const tokens = await issueSessionTokens(user);
  return {
    user: toUserSummary(user),
    ...tokens,
  };
}

export async function loginUser(input: LoginInput) {
  const user = await UserModel.findOne({ email: input.email });
  if (!user) {
    throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const tokens = await issueSessionTokens(user);
  return {
    user: toUserSummary(user),
    ...tokens,
  };
}

export async function rotateRefreshToken(rawToken: string | undefined) {
  if (!rawToken) {
    throw AppError.unauthorized('Missing refresh token', 'NO_REFRESH_TOKEN');
  }

  const tokenHash = hashToken(rawToken);
  const stored = await RefreshTokenModel.findOne({ tokenHash });

  if (!stored) {
    throw AppError.unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }

  // Reuse detection: if token was already revoked, compromise is assumed -> revoke entire family
  if (stored.revokedAt !== null) {
    await revokeFamily(stored.familyId);
    throw AppError.unauthorized(
      'Refresh token reuse detected. All sessions in this family have been revoked.',
      'TOKEN_REUSE_DETECTED',
    );
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    throw AppError.unauthorized('Refresh token expired', 'REFRESH_EXPIRED');
  }

  await requireActiveFamily(stored.familyId, stored.expiresAt);

  // Atomically consume this token so concurrent races cannot both rotate
  const consumed = await RefreshTokenModel.findOneAndUpdate(
    { _id: stored._id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { new: true },
  );

  if (!consumed) {
    await revokeFamily(stored.familyId);
    throw AppError.unauthorized('Refresh token reuse detected', 'TOKEN_REUSE_DETECTED');
  }

  const user = await UserModel.findById(stored.userId);
  if (!user) {
    throw AppError.unauthorized('User no longer exists');
  }

  const tokens = await issueSessionTokens(user, stored.familyId);
  return {
    user: toUserSummary(user),
    ...tokens,
  };
}

export async function logoutSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  const stored = await RefreshTokenModel.findOne({ tokenHash }).lean();
  if (!stored) return;

  await revokeFamily(stored.familyId);
}

export async function getMe(userId: string): Promise<UserSummary> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw AppError.notFound('User not found');
  }
  return toUserSummary(user);
}
