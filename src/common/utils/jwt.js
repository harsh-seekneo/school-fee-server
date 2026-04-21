import jwt from 'jsonwebtoken';
import env from '../../config/env.js';
import { tokenTypes } from '../constants/app.constants.js';

export function signAccessToken(payload) {
  return jwt.sign(
    {
      sub: payload.userId,
      email: payload.email,
      roleName: payload.roleName,
      permissions: payload.permissions,
      type: tokenTypes.ACCESS
    },
    env.jwtAccessSecret,
    {
      expiresIn: env.jwtAccessExpiresIn,
      issuer: env.jwtIssuer,
      audience: env.jwtAudience
    }
  );
}

export function signRefreshToken(payload) {
  return jwt.sign(
    {
      sub: payload.userId,
      tokenId: payload.tokenId,
      type: tokenTypes.REFRESH
    },
    env.jwtRefreshSecret,
    {
      expiresIn: env.jwtRefreshExpiresIn,
      issuer: env.jwtIssuer,
      audience: env.jwtAudience
    }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret, {
    issuer: env.jwtIssuer,
    audience: env.jwtAudience
  });
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwtRefreshSecret, {
    issuer: env.jwtIssuer,
    audience: env.jwtAudience
  });
}

