import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  getPermissions,
  getSchoolSettingDetail,
  updatePermissions,
  upsertSchoolSetting,
} from '../services/schoolSetting.service.js';

import AppError from '../../../common/errors/app.error.js';


// ==========================
// ✅ GET SCHOOL SETTINGS
// ==========================
export const getSchoolSettingHandler = asyncHandler(async (req, res) => {
  const setting = await getSchoolSettingDetail();

  return sendSuccess(
    res,
    setting,
    'School setting fetched successfully',
    StatusCodes.OK
  );
});


// ==========================
// ✅ CREATE / UPDATE SETTINGS
// ==========================
export const upsertSchoolSettingHandler = asyncHandler(async (req, res) => {
  const {
    schoolName,
    schoolCode,
    sessionTimeout,
    autoLogout
  } = req.body;

  // 🔥 VALIDATION
  if (!schoolName?.trim()) {
    throw new AppError('School name is required', StatusCodes.BAD_REQUEST);
  }

  if (!schoolCode?.trim()) {
    throw new AppError('School code is required', StatusCodes.BAD_REQUEST);
  }

  if (
    sessionTimeout !== undefined &&
    (isNaN(sessionTimeout) || sessionTimeout <= 0)
  ) {
    throw new AppError(
      'Session timeout must be a positive number',
      StatusCodes.BAD_REQUEST
    );
  }

  if (
    autoLogout !== undefined &&
    typeof autoLogout !== 'boolean'
  ) {
    throw new AppError(
      'Auto logout must be boolean',
      StatusCodes.BAD_REQUEST
    );
  }

  const setting = await upsertSchoolSetting(req.body);

  return sendSuccess(
    res,
    setting,
    'School setting saved successfully',
    StatusCodes.OK
  );
});


// ==========================
// 🔐 GET PERMISSIONS (FIXED RBAC)
// ==========================
export const getPermissionsHandler = asyncHandler(async (req, res) => {
  const permissions = await getPermissions();  // service call

  return sendSuccess(
    res,
    permissions,
    'Permissions fetched successfully',
    StatusCodes.OK
  );
});


// ==========================
// 🔐 UPDATE PERMISSIONS
// ==========================
export const updatePermissionsHandler = asyncHandler(async (req, res) => {
  const permissions = req.body;

  // ✅ Validation
  if (!Array.isArray(permissions)) {
    throw new AppError(
      'Permissions must be an array',
      StatusCodes.BAD_REQUEST
    );
  }

  // ⚠️ Optional safety check (prevents garbage values)
  const isValid = permissions.every(
  (p) =>
    p &&
    typeof p === 'object' &&
    typeof p.role === 'string' &&
    typeof p.access === 'object'
);
if (!isValid) {
  throw new AppError(
    'Each permission must have role (string) and access (object)',
    StatusCodes.BAD_REQUEST
  );
}

  const updated = await updatePermissions(permissions);

  return sendSuccess(
    res,
    updated,
    'Permissions updated successfully',
    StatusCodes.OK
  );
});