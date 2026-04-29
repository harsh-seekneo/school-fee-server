import { StatusCodes } from 'http-status-codes';
import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';
import AppError from '../../../common/errors/app.error.js';

import {
  getSchoolSettingDetail,
  upsertSchoolSetting,
} from '../services/schoolSetting.service.js';

import SchoolSetting from '../models/schoolSetting.model.js';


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
// 🔐 GET PERMISSIONS (FIXED)
// ==========================
export const getPermissionsHandler = asyncHandler(async (req, res) => {
  const settings = await SchoolSetting.findOne();

  return sendSuccess(
    res,
    settings?.permissions || [],
    'Permissions fetched successfully',
    StatusCodes.OK
  );
});


// ==========================
// 🔐 UPDATE PERMISSIONS (FIXED)
// ==========================
export const updatePermissionsHandler = asyncHandler(async (req, res) => {
  const permissions = req.body;

  // ✅ Validate array
  if (!Array.isArray(permissions)) {
    throw new AppError(
      'Permissions must be an array',
      StatusCodes.BAD_REQUEST
    );
  }

  // ✅ Validate structure
  const validAccessValues = ['full', 'view', 'none'];

  const isValid = permissions.every((p) => {
    if (!p.role || typeof p.role !== 'string') return false;
    if (!p.access || typeof p.access !== 'object') return false;

    return Object.values(p.access).every((val) =>
      validAccessValues.includes(val)
    );
  });

  if (!isValid) {
    throw new AppError(
      'Invalid permissions format',
      StatusCodes.BAD_REQUEST
    );
  }

  // ✅ Save in DB
  const updated = await SchoolSetting.findOneAndUpdate(
    {},
    { permissions },
    { new: true, upsert: true }
  );

  return sendSuccess(
    res,
    updated.permissions,
    'Permissions updated successfully',
    StatusCodes.OK
  );
});