import { StatusCodes } from 'http-status-codes';
import AppError from '../../../common/errors/app.error.js';
import {
  accessToPermissions,
  normalizePermissionList,
  normalizeRoleName,
  permissionsToAccess
} from '../../../common/constants/permission.constants.js';
import Role from '../../roles/models/role.model.js';

import {
  getSchoolSetting,
  createSchoolSetting,
  updateSchoolSettingById
} from '../repositories/schoolSetting.repository.js';

export async function getSchoolSettingDetail() {
  const setting = await getSchoolSetting();
  return setting || null;
}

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
      role: 'ACCOUNTANT',
      access: {
        feeStructure: 'none',
        studentManagement: 'full',
        feeCollection: 'full',
        reports: 'view'
      }
    },
    {
      role: 'STAFF',
      access: {
        feeStructure: 'none',
        studentManagement: 'view',
        feeCollection: 'none',
        reports: 'view'
      }
    }
  ];
}

function getDefaultSchoolSettingPayload(extra = {}) {
  return {
    schoolName: 'School',
    schoolCode: 'SCHOOL',
    ...extra
  };
}

export async function getPermissions() {
  let setting = await getSchoolSetting();

  if (!setting) {
    setting = await createSchoolSetting(getDefaultSchoolSettingPayload({
      permissions: getDefaultPermissions()
    }));
  }

  if (!setting.permissions || setting.permissions.length === 0) {
    setting.permissions = getDefaultPermissions();
    await setting.save();
  }

  const normalizedSettingPermissions = ['ADMIN', 'ACCOUNTANT', 'STAFF'].map((roleName) => {
    const settingPermission = setting.permissions.find(
      (item) => normalizeRoleName(item.role) === roleName
    );

    if (settingPermission) {
      return {
        role: roleName,
        access: settingPermission.access
      };
    }

    return null;
  });

  if (normalizedSettingPermissions.every(Boolean)) {
    return normalizedSettingPermissions;
  }

  const roles = await Role.find({ name: { $in: ['ADMIN', 'ACCOUNTANT', 'STAFF'] } });

  return ['ADMIN', 'ACCOUNTANT', 'STAFF'].map((roleName) => {
    const existing = normalizedSettingPermissions.find((item) => item?.role === roleName);
    if (existing) return existing;

    const role = roles.find((item) => item.name === roleName);
    const rolePermissions = normalizePermissionList(role?.permissions);
    return permissionsToAccess(roleName, rolePermissions);
  });
}

export async function updatePermissions(payload) {
  let setting = await getSchoolSetting();

  if (!Array.isArray(payload)) {
    throw new AppError(
      'Permissions must be an array',
      StatusCodes.BAD_REQUEST
    );
  }

  const normalizedPermissions = payload.map((item) => ({
    role: normalizeRoleName(item.role),
    access: {
      feeStructure: item.access?.feeStructure || 'none',
      studentManagement: item.access?.studentManagement || 'none',
      feeCollection: item.access?.feeCollection || 'none',
      reports: item.access?.reports || 'none'
    }
  }));

  if (!setting) {
    setting = await createSchoolSetting(getDefaultSchoolSettingPayload({
      permissions: normalizedPermissions
    }));
  } else {
    setting.permissions = normalizedPermissions;
    await setting.save();
  }

  await Promise.all(
    normalizedPermissions.map((item) =>
      Role.findOneAndUpdate(
        { name: item.role },
        { $set: { permissions: accessToPermissions(item.role, item.access) } },
        { new: true }
      )
    )
  );

  return setting.permissions;
}
