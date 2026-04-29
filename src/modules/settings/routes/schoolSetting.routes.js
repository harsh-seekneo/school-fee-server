// src/modules/settings/routes/schoolSetting.routes.js

import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';  // ✅ permissionMiddleware HATAO
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';  // ✅ constants use karo

import {
  getSchoolSettingHandler,
  upsertSchoolSettingHandler,
  getPermissionsHandler,
  updatePermissionsHandler,
} from '../controllers/schoolSetting.controller.js';

import {
  upsertSchoolSettingValidator,
} from '../validators/schoolSetting.validator.js';

const router = express.Router();

// ==========================
// 🔐 ALL ROUTES REQUIRE AUTH
// ==========================
router.use(authMiddleware);

// ==========================
// 🏫 SYSTEM / SCHOOL SETTINGS
// ==========================

// ✅ GET SETTINGS — any user with settings.read
router.get(
  '/',
  authorizeMiddleware([permissions.settings.read]),
  getSchoolSettingHandler
);

// ✅ FULL UPDATE — only settings.update
router.put(
  '/',
  authorizeMiddleware([permissions.settings.update]),
  upsertSchoolSettingValidator,
  validateMiddleware,
  upsertSchoolSettingHandler
);

// ✅ PARTIAL UPDATE (autoLogout toggle etc.) — only settings.update
router.patch(
  '/',
  authorizeMiddleware([permissions.settings.update]),
  upsertSchoolSettingHandler
);

// ==========================
// 🔐 ROLES & PERMISSIONS
// ==========================

// ✅ GET PERMISSIONS — settings.read level enough
router.get(
  '/permissions',
  authorizeMiddleware([permissions.permissions.read]),
  getPermissionsHandler
);

// ✅ UPDATE PERMISSIONS — only permissions.update (admin only)
router.put(
  '/permissions',
  authorizeMiddleware([permissions.permissions.update]),
  updatePermissionsHandler
);

export default router;