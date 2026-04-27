import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import {
  getSchoolSetting,
  createSchoolSetting,
  updateSchoolSettingById
} from '../repositories/schoolSetting.repository.js';


// ==========================
// 🏫 GET FULL SETTING
// ==========================
export async function getSchoolSettingDetail() {
  const setting = await getSchoolSetting();

  if (!setting) {
    return null;
  }

  return setting;
}


// ==========================
// 🏫 UPSERT GENERAL SETTINGS
// ==========================
export async function upsertSchoolSetting(payload) {
  const existingSetting = await getSchoolSetting();

  const normalizedPayload = {
    // 🏫 General
    schoolName: payload.schoolName?.trim(),
    schoolCode: payload.schoolCode?.trim().toUpperCase(),
    logoUrl: payload.logoUrl?.trim() || '',
    contactEmail: payload.contactEmail?.trim().toLowerCase() || '',
    contactPhone: payload.contactPhone?.trim() || '',
    address: payload.address?.trim() || '',

    // ⚙️ System
    currency: payload.currency?.trim().toUpperCase() || 'INR',
    timezone: payload.timezone?.trim() || 'Asia/Kolkata',
    receiptPrefix: payload.receiptPrefix?.trim().toUpperCase() || 'RCPT',

    // ⏱️ Session Settings
    sessionTimeout:
      typeof payload.sessionTimeout === 'number'
        ? payload.sessionTimeout
        : 30,

    autoLogout:
      typeof payload.autoLogout === 'boolean'
        ? payload.autoLogout
        : true
  };

  // ❗ Remove undefined values
  Object.keys(normalizedPayload).forEach((key) => {
    if (normalizedPayload[key] === undefined) {
      delete normalizedPayload[key];
    }
  });

  if (!existingSetting) {
    return createSchoolSetting(normalizedPayload);
  }

  const updatedSetting = await updateSchoolSettingById(
    existingSetting._id,
    normalizedPayload
  );

  if (!updatedSetting) {
    throw new AppError(
      'School setting update failed',
      StatusCodes.INTERNAL_SERVER_ERROR
    );
  }

  return updatedSetting;
}


// ==========================
// 🔐 GET PERMISSIONS
// ==========================
export async function getPermissions() {
  const setting = await getSchoolSetting();

  if (!setting) return [];

  return setting.permissions || [];
}


// ==========================
// 🔐 UPDATE PERMISSIONS
// ==========================
export async function updatePermissions(payload) {
  const existingSetting = await getSchoolSetting();

  // ✅ Validate payload
  if (!Array.isArray(payload)) {
    throw new AppError(
      'Permissions must be an array',
      StatusCodes.BAD_REQUEST
    );
  }

  // ✅ Normalize permissions
  const normalizedPermissions = payload.map((item) => ({
    role: item.role,
    access: {
      feeStructure: item.access?.feeStructure || 'none',
      studentManagement: item.access?.studentManagement || 'none',
      feeCollection: item.access?.feeCollection || 'none',
      reports: item.access?.reports || 'none'
    }
  }));

  if (!existingSetting) {
    // create new doc with permissions
    return createSchoolSetting({
      permissions: normalizedPermissions
    });
  }

  const updatedSetting = await updateSchoolSettingById(
    existingSetting._id,
    { permissions: normalizedPermissions }
  );

  if (!updatedSetting) {
    throw new AppError(
      'Permissions update failed',
      StatusCodes.INTERNAL_SERVER_ERROR
    );
  }

  return updatedSetting.permissions;
}