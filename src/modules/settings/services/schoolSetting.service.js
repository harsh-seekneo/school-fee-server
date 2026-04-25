import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import {
  getSchoolSetting,
  createSchoolSetting,
  updateSchoolSettingById
} from '../repositories/schoolSetting.repository.js';

export async function getSchoolSettingDetail() {
  const setting = await getSchoolSetting();

  if (!setting) {
    return null;
  }

  return setting;
}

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

    // ⏱️ NEW: Session Settings
    sessionTimeout:
      typeof payload.sessionTimeout === 'number'
        ? payload.sessionTimeout
        : 30,

    autoLogout:
      typeof payload.autoLogout === 'boolean'
        ? payload.autoLogout
        : true
  };

  // ❗ Remove undefined values (important to avoid overwriting)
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