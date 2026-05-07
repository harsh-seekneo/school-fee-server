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
// 🔐 GET PERMISSIONS (DB → UI)
// ==========================
export const getPermissionsHandler = asyncHandler(async (req, res) => {
  const settings = await SchoolSetting.findOne().lean(); // 🔥 IMPORTANT

  const permissionsArray = settings?.permissions || [];

  const formatted = {
    admin: {},
    accounts: {},
  };

  permissionsArray.forEach((perm) => {
    const roleKey =
      perm.role?.toLowerCase() === "admin" ? "admin" : "accounts";

    const access = perm.access || {};

    Object.entries(access).forEach(([module, value]) => {
      formatted[roleKey][module] = value;
    });
  });

  console.log("📤 PERMISSIONS SENT TO UI:", formatted);

  return sendSuccess(
    res,
    formatted,
    "Permissions fetched successfully",
    StatusCodes.OK
  );
});


// ==========================
// 🔐 UPDATE PERMISSIONS (UI → DB)
// ==========================
export const updatePermissionsHandler = asyncHandler(async (req, res) => {
  console.log("🔥 INCOMING DATA (UI):", req.body);

  if (!req.body || typeof req.body !== "object") {
    throw new AppError("Invalid permissions format", StatusCodes.BAD_REQUEST);
  }

  const roles = ["admin", "accounts"];

  const permissionsArray = roles.map((role) => ({
    role,
    access: req.body[role] || {},
  }));

  console.log("🧠 CONVERTED FOR DB:", permissionsArray);

  const updated = await SchoolSetting.findOneAndUpdate(
    {},
    { permissions: permissionsArray },
    { returnDocument: "after", upsert: true } // ✅ FIXED
  );
  res.set("Cache-Control", "no-store");

  console.log("✅ SAVED IN DB:", updated.permissions);

  return sendSuccess(
    res,
    updated.permissions, // ✅ return actual DB data
    'Permissions updated successfully',
    StatusCodes.OK
  );
});