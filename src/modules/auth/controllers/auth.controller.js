import { StatusCodes } from 'http-status-codes';
import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';
import env from '../../../config/env.js';
import authService from '../services/auth.service.js';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    domain: env.cookieDomain || undefined,
    path: `${env.apiPrefix}/auth`,
    maxAge: 30 * 24 * 60 * 60 * 1000
  };
}

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, req);

  // ✅ IMPORTANT: update last login if user exists
  if (result?.user?._id && result?.userModel) {
    result.userModel.lastLoginAt = new Date();
    await result.userModel.save();
  }

  res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions());

  return sendSuccess(
    res,
    {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken
    },
    'Login successful',
    StatusCodes.OK
  );
});

export const refreshToken = asyncHandler(async (req, res) => {
  const result = await authService.refreshAccessToken(req.cookies.refreshToken, req);

  res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions());

  return sendSuccess(
    res,
    {
      user: result.user,
      accessToken: result.accessToken
    },
    'Token refreshed successfully',
    StatusCodes.OK
  );
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logout(req.cookies.refreshToken, req);

  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    domain: env.cookieDomain || undefined,
    path: `${env.apiPrefix}/auth`
  });

  return sendSuccess(res, null, 'Logout successful');
});

export const me = asyncHandler(async (req, res) => {
  return sendSuccess(
    res,
    {
      user: req.auth
    },
    'Current user fetched successfully'
  );
});

export default {
  login,
  refreshToken,
  logout,
  me
};