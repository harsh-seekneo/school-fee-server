import crypto from 'crypto';
import ms from 'ms';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { comparePassword } from '../../../common/utils/password.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../../common/utils/jwt.js';
import { hashToken } from '../../../common/utils/token.js';
import env from '../../../config/env.js';
import {
  accessToPermissions,
  normalizePermissionList,
  normalizeRoleName
} from '../../../common/constants/permission.constants.js';

import userRepository from '../../users/repositories/user.repository.js';
import refreshTokenRepository from '../../users/repositories/refreshToken.repository.js';
import SchoolSetting from '../../settings/models/schoolSetting.model.js';

async function resolveEffectivePermissions(role) {
  const roleName = normalizeRoleName(role?.name);

  if (roleName === 'ADMIN') {
    return ['*'];
  }

  const setting = await SchoolSetting.findOne().lean();
  const rolePermission = setting?.permissions?.find(
    (item) => normalizeRoleName(item.role) === roleName
  );

  if (rolePermission) {
    return accessToPermissions(roleName, rolePermission.access || {});
  }

  return normalizePermissionList(role?.permissions);
}

function buildAuthUser(user, rolePermissions) {
  return {
    _id: user._id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    isActive: user.isActive,
    role: user.roleId
      ? {
          _id: user.roleId._id,
          name: normalizeRoleName(user.roleId.name),
          permissions: rolePermissions
        }
      : null
  };
}

function buildAccessToken(user, rolePermissions) {
  return signAccessToken({
    userId: user._id.toString(),
    email: user.email,
    roleName: normalizeRoleName(user.roleId.name),
    permissions: rolePermissions
  });
}

async function createRefreshSession(user, req, replacedTokenId = null) {
  const tokenId = crypto.randomUUID();

  const refreshToken = signRefreshToken({
    userId: user._id.toString(),
    tokenId
  });

  const expiresAt = new Date(Date.now() + ms(env.jwtRefreshExpiresIn));

  await refreshTokenRepository.createRefreshToken({
    userId: user._id,
    tokenId,
    tokenHash: hashToken(refreshToken),
    expiresAt,
    replacedByTokenId: replacedTokenId,
    createdByIp: req.ip,
    userAgent: req.headers['user-agent'] || null
  });

  return refreshToken;
}

/* =========================
   LOGIN
========================= */
export async function login(payload, req) {
  const INVALID_CREDENTIALS_MSG = 'Invalid email or password';

  const user = await userRepository.getUserByEmail(payload.email, true);

  if (!user) {
    throw new AppError(INVALID_CREDENTIALS_MSG, StatusCodes.UNAUTHORIZED);
  }

  if (!user.isActive) {
    throw new AppError('Your account is inactive', StatusCodes.FORBIDDEN);
  }

  if (!user.roleId || !user.roleId.isActive) {
    throw new AppError('Assigned role is inactive', StatusCodes.FORBIDDEN);
  }

  const isPasswordValid = await comparePassword(payload.password, user.passwordHash);

  if (!isPasswordValid) {
    throw new AppError(INVALID_CREDENTIALS_MSG, StatusCodes.UNAUTHORIZED);
  }

  // 🔥 ✅ CORRECT WAY (your requested change)
  user.lastLoginAt = new Date();
  await user.save();

  const rolePermissions = await resolveEffectivePermissions(user.roleId);
  const accessToken = buildAccessToken(user, rolePermissions);
  const refreshToken = await createRefreshSession(user, req);

  return {
    user: buildAuthUser(user, rolePermissions),
    accessToken,
    refreshToken
  };
}

/* =========================
    REFRESH TOKEN
========================= */
export async function refreshAccessToken(existingRefreshToken, req) {
  if (!existingRefreshToken) {
    throw new AppError('Refresh token is required', StatusCodes.UNAUTHORIZED);
  }

  let decoded;

  try {
    decoded = verifyRefreshToken(existingRefreshToken);
  } catch (error) {
    throw new AppError('Invalid or expired refresh token', StatusCodes.UNAUTHORIZED);
  }

  const storedToken = await refreshTokenRepository.getRefreshTokenByTokenId(decoded.tokenId);

  if (!storedToken) {
    throw new AppError('Refresh token not recognized', StatusCodes.UNAUTHORIZED);
  }

  if (storedToken.revokedAt) {
    throw new AppError('Refresh token already revoked', StatusCodes.UNAUTHORIZED);
  }

  if (storedToken.expiresAt < new Date()) {
    throw new AppError('Refresh token expired', StatusCodes.UNAUTHORIZED);
  }

  const incomingTokenHash = hashToken(existingRefreshToken);

  if (incomingTokenHash !== storedToken.tokenHash) {
    await refreshTokenRepository.revokeAllUserRefreshTokens(storedToken.userId, {
      revokedAt: new Date(),
      revokedByIp: req.ip
    });

    throw new AppError('Refresh token reuse detected', StatusCodes.UNAUTHORIZED);
  }

  const user = await userRepository.getUserById(storedToken.userId);

  if (!user || !user.isActive) {
    throw new AppError('User not found or inactive', StatusCodes.UNAUTHORIZED);
  }

  if (!user.roleId || !user.roleId.isActive) {
    throw new AppError('Assigned role is inactive', StatusCodes.FORBIDDEN);
  }

  const newRefreshTokenId = crypto.randomUUID();

  await refreshTokenRepository.revokeRefreshTokenByTokenId(decoded.tokenId, {
    revokedAt: new Date(),
    revokedByIp: req.ip,
    replacedByTokenId: newRefreshTokenId
  });

  const rotatedRefreshToken = signRefreshToken({
    userId: user._id.toString(),
    tokenId: newRefreshTokenId
  });

  await refreshTokenRepository.createRefreshToken({
    userId: user._id,
    tokenId: newRefreshTokenId,
    tokenHash: hashToken(rotatedRefreshToken),
    expiresAt: new Date(Date.now() + ms(env.jwtRefreshExpiresIn)),
    createdByIp: req.ip,
    userAgent: req.headers['user-agent'] || null
  });

  const rolePermissions = await resolveEffectivePermissions(user.roleId);
  const accessToken = buildAccessToken(user, rolePermissions);

  return {
    user: buildAuthUser(user, rolePermissions),
    accessToken,
    refreshToken: rotatedRefreshToken
  };
}

/* =========================
   LOGOUT
========================= */
export async function logout(existingRefreshToken, req) {
  if (!existingRefreshToken) return;

  try {
    const decoded = verifyRefreshToken(existingRefreshToken);

    await refreshTokenRepository.revokeRefreshTokenByTokenId(decoded.tokenId, {
      revokedAt: new Date(),
      revokedByIp: req.ip
    });
  } catch (error) {
    return;
  }
}
  
export default {
  login,
  refreshAccessToken,
  logout
};
