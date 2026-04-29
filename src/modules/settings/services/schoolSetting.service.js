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
  return setting || null;
}


// ==========================
// 🏫 UPSERT GENERAL SETTINGS
// ==========================
export async function upsertSchoolSetting(payload) {
  const existingSetting = await getSchoolSetting();

  const normalizedPayload = {
    schoolName: payload.schoolName?.trim(),
    schoolCode: payload.schoolCode?.trim().toUpperCase(),
    logoUrl: payload.logoUrl?.trim() || '',
    contactEmail: payload.contactEmail?.trim().toLowerCase() || '',
    contactPhone: payload.contactPhone?.trim() || '',
    address: payload.address?.trim() || '',

    currency: payload.currency?.trim().toUpperCase() || 'INR',
    timezone: payload.timezone?.trim() || 'Asia/Kolkata',
    receiptPrefix: payload.receiptPrefix?.trim().toUpperCase() || 'RCPT',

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
// 🔐 DEFAULT PERMISSIONS
// ==========================
function getDefaultPermissions() {
  return [
    {
      role: 'ADMIN',
      access: {
        feeStructure: 'full',
        studentManagement: 'full',
        feeCollection: 'full',
        reports: 'full'
      }
    },
    {
      role: 'ACCOUNTS',
      access: {
        feeStructure: 'none',
        studentManagement: 'full',
        feeCollection: 'full',
        reports: 'view'
      }
    },
    // ✅ STAFF add karo — same pattern
    {
      role: 'STAFF',
      access: {
        feeStructure: 'none',
        studentManagement: 'none',
        feeCollection: 'none',
        reports: 'view'
      }
    }
  ];
}


// ==========================
// 🔐 GET PERMISSIONS
// ==========================
export async function getPermissions() {
  let setting = await getSchoolSetting();

  // 👉 If no settings exist → create with defaults
  if (!setting) {
    setting = await createSchoolSetting({
      permissions: getDefaultPermissions()
    });
  }

  // 👉 If permissions missing → fix it
  if (!setting.permissions || setting.permissions.length === 0) {
    setting.permissions = getDefaultPermissions();
    await setting.save();
  }

  return setting.permissions;
}


// ==========================
// 🔐 UPDATE PERMISSIONS
// ==========================
export async function updatePermissions(payload) {
  let setting = await getSchoolSetting();

  // ✅ Validate payload
  if (!Array.isArray(payload)) {
    throw new AppError(
      'Permissions must be an array',
      StatusCodes.BAD_REQUEST
    );
  }

  // ✅ Normalize payload
  const normalizedPermissions = payload.map((item) => ({
    role: item.role,
    access: {
      feeStructure: item.access?.feeStructure || 'none',
      studentManagement: item.access?.studentManagement || 'none',
      feeCollection: item.access?.feeCollection || 'none',
      reports: item.access?.reports || 'none'
    }
  }));

  // 👉 If no document → create
  if (!setting) {
    setting = await createSchoolSetting({
      permissions: normalizedPermissions
    });
    return setting.permissions;
  }

  // 👉 Update existing
  setting.permissions = normalizedPermissions;
  await setting.save();

  return setting.permissions;
}