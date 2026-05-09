import { StatusCodes } from 'http-status-codes';
import fs from 'fs/promises';
import path from 'path';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  getPermissions,
  getSchoolSettingDetail,
  updatePermissions,
  upsertSchoolSetting,
} from '../services/schoolSetting.service.js';

import AppError from '../../../common/errors/app.error.js';
import { SCHOOL_LOGO_UPLOAD_DIR } from '../middlewares/schoolLogoUpload.middleware.js';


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
// ✅ PUBLIC BRANDING
// ==========================
export const getPublicSchoolBrandingHandler = asyncHandler(async (req, res) => {
  const setting = await getSchoolSettingDetail();

  return sendSuccess(
    res,
    {
      schoolName: setting?.schoolName || '',
      schoolCode: setting?.schoolCode || '',
      logoUrl: setting?.logoUrl || ''
    },
    'School branding fetched successfully',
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
  if (req.method !== 'PATCH' && !schoolName?.trim()) {
    throw new AppError('School name is required', StatusCodes.BAD_REQUEST);
  }

  if (req.method !== 'PATCH' && !schoolCode?.trim()) {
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

// ==========================
// ✅ UPLOAD SCHOOL LOGO
// ==========================
export const uploadSchoolLogoHandler = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Logo image is required', StatusCodes.BAD_REQUEST);
  }

  const relativeLogoUrl = `/uploads/school-logo/${req.file.filename}`;
  const setting = await upsertSchoolSetting({ logoUrl: relativeLogoUrl });

  const files = await fs.readdir(SCHOOL_LOGO_UPLOAD_DIR);
  await Promise.all(
    files
      .filter((fileName) => fileName !== req.file.filename)
      .map((fileName) =>
        fs.rm(path.join(SCHOOL_LOGO_UPLOAD_DIR, fileName), { force: true })
      )
  );

  return sendSuccess(
    res,
    setting,
    'School logo uploaded successfully',
    StatusCodes.OK
  );
});
