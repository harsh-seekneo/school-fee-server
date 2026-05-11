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


// ======================================================
// ✏️ UPDATE SETTINGS (JSON ONLY - NO FILES)
// ======================================================
export const updateSettingsHandler = asyncHandler(async (req, res) => {
  console.log("🔥 JSON BODY:", req.body);
  console.log("🔥 FINAL BODY RECEIVED:", req.body); // 👈 DEBUG ADDED
  console.log("TYPE:", Array.isArray(req.body));

  const updated = await upsertSchoolSetting(req.body);

  return sendSuccess(
    res,
    updated,
    "Settings updated successfully",
    StatusCodes.OK
  );
});


// ======================================================
// 🖼️ UPDATE LOGO ONLY (MULTER ONLY)
// ======================================================
export const updateLogoHandler = asyncHandler(async (req, res) => {
  console.log("🔥 FILE:", req.file);

  if (!req.file) {
    throw new AppError("Logo file is required", StatusCodes.BAD_REQUEST);
  }

  const logoUrl = `/uploads/${req.file.filename}`;

  const updated = await upsertSchoolSetting({
    logoUrl,
  });

  return sendSuccess(
    res,
    updated,
    "Logo updated successfully",
    StatusCodes.OK
  );
});


// ==========================
// 🔐 GET PERMISSIONS
// ==========================
export const getPermissionsHandler = asyncHandler(async (req, res) => {
  const settings = await SchoolSetting.findOne().lean();

  const permissionsArray = settings?.permissions || [];

  const formatted = {
    admin: permissionsArray.find((r) => r.role === "ADMIN")?.access || {},
    accounts: permissionsArray.find((r) => r.role === "ACCOUNTS")?.access || {},
  };

  const updated = await SchoolSetting.findOneAndUpdate(
    {},
    { permissions: formatted },
    { new: true, upsert: true }
  );

  return res.json({
    success: true,
    data: updated.permissions,
  });
});


// ==========================
// 🔐 UPDATE PERMISSIONS
// ==========================
export const updatePermissionsHandler = async (req, res) => {
  try {
    console.log("🔥 RECEIVED:", req.body);

    const data = req.body;

    if (!Array.isArray(data)) {
      return res.status(400).json({
        success: false,
        message: "Expected array payload",
      });
    }

    const admin = data.find(r => r.role === "ADMIN")?.access || {};
    const accounts = data.find(r => r.role === "ACCOUNTS")?.access || {};

    const updated = await SchoolSetting.findOneAndUpdate(
      {},
      {
        permissions: {
          admin,
          accounts,
        },
      },
      { new: true, upsert: true }
    );

    return res.json({
      success: true,
      data: updated.permissions,
    });

  } catch (err) {
    console.error("❌ ERROR:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};