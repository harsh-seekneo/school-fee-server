import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  getSchoolSettingDetail,
  upsertSchoolSetting,
  getPermissions,
  updatePermissions
} from '../services/schoolSetting.service.js';

import AppError from '../../../common/errors/app.error.js';


// ==========================
// ✅ GET SETTINGS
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

  // 🔥 BASIC VALIDATION
  if (!schoolName || !schoolName.trim()) {
    throw new AppError('School name is required', StatusCodes.BAD_REQUEST);
  }

  if (!schoolCode || !schoolCode.trim()) {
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
// 🔐 GET PERMISSIONS
// ==========================
export const getPermissionsHandler = asyncHandler(async (req, res) => {
  const data = await getPermissions();

  return sendSuccess(
    res,
    data,
    'Permissions fetched successfully',
    StatusCodes.OK
  );
});


// ==========================
// 🔐 UPDATE PERMISSIONS
// ==========================
export const updatePermissionsHandler = asyncHandler(async (req, res) => {
  const { permissions } = req.body;

  if (!Array.isArray(permissions)) {
    throw new AppError(
      'Permissions must be an array',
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