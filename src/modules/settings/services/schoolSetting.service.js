import { StatusCodes } from "http-status-codes";
import AppError from "../../../common/errors/app.error.js";

import {
  getSchoolSetting,
  createSchoolSetting,
  updateSchoolSettingById,
} from "../repositories/schoolSetting.repository.js";


// ==========================
// GET SETTINGS
// ==========================
export async function getSchoolSettingDetail() {
  const setting = await getSchoolSetting();
  return setting || null;
}


// ==========================
// DEFAULT PERMISSIONS
// ==========================
function getDefaultPermissions() {
  return [
    {
      role: "ADMIN",
      access: {
        feeStructure: "full",
        studentManagement: "full",
        feeCollection: "full",
        reports: "full",
      },
    },
    {
      role: "ACCOUNTS",
      access: {
        feeStructure: "none",
        studentManagement: "full",
        feeCollection: "full",
        reports: "view",
      },
    },
  ];
}


// ==========================
// UPSERT SETTINGS (JSON ONLY)
// ==========================
export async function upsertSchoolSetting(payload = {}) {
  const existing = await getSchoolSetting();

  console.log("🔥 SERVICE PAYLOAD:", payload);

  if (!payload.schoolName?.trim()) {
    throw new AppError("School name is required", StatusCodes.BAD_REQUEST);
  }

const normalized = {
  schoolName: payload.schoolName?.trim() || "",
  schoolCode: payload.schoolCode?.trim()?.toUpperCase() || "SCH001",
  logoUrl: payload.logoUrl || existing?.logoUrl || "",
  contactEmail: payload.contactEmail?.trim()?.toLowerCase() || "",
  contactPhone: payload.contactPhone?.trim() || "",
  address: payload.address?.trim() || "",
  currency: payload.currency?.toUpperCase() || "INR",
  timezone: payload.timezone || "Asia/Kolkata",
  receiptPrefix: payload.receiptPrefix || "RCPT",
  sessionTimeout: Number(payload.sessionTimeout ?? 30),
  autoLogout: Boolean(payload.autoLogout),
};

  console.log("🔥 NORMALIZED SETTINGS:", normalized);

  if (!existing) {
    return await createSchoolSetting(normalized);
  }

  return await updateSchoolSettingById(existing._id, normalized);
}


// ==========================
// GET PERMISSIONS
// ==========================
export async function getPermissions() {
  let setting = await getSchoolSetting();

  if (!setting) {
    setting = await createSchoolSetting({
      permissions: getDefaultPermissions(),
    });
  }

  if (!setting.permissions || setting.permissions.length === 0) {
    setting.permissions = getDefaultPermissions();
    await setting.save();
  }

  return setting.permissions;
}


// ==========================
// UPDATE PERMISSIONS
// ==========================
export async function updatePermissions(payload) {
  if (!Array.isArray(payload)) {
    throw new AppError(
      "Permissions must be an array",
      StatusCodes.BAD_REQUEST
    );
  }

  let setting = await getSchoolSetting();

  const normalizedPermissions = payload.map((item) => ({
    role: item.role,
    access: {
      feeStructure: item.access?.feeStructure || "none",
      studentManagement: item.access?.studentManagement || "none",
      feeCollection: item.access?.feeCollection || "none",
      reports: item.access?.reports || "none",
    },
  }));

  if (!setting) {
    setting = await createSchoolSetting({
      permissions: normalizedPermissions,
    });
    return setting.permissions;
  }

  setting.permissions = normalizedPermissions;
  await setting.save();

  return setting.permissions;
}