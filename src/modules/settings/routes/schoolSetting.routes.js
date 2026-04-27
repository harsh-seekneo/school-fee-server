import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  getSchoolSettingHandler,
  upsertSchoolSettingHandler,
  getPermissionsHandler,
  updatePermissionsHandler
} from '../controllers/schoolSetting.controller.js';

import {
  upsertSchoolSettingValidator
} from '../validators/schoolSetting.validator.js';

const router = express.Router();

router.get('/permissions', getPermissionsHandler);
router.post('/permissions', updatePermissionsHandler);

// 🔐 All routes require authentication
router.use(authMiddleware);


// ==========================
// 🏫 SCHOOL SETTINGS
// ==========================

// ✅ GET SETTINGS
router.get(
  '/',
  authorizeMiddleware([permissions.settings.read]),
  getSchoolSettingHandler
);

// ✅ FULL UPDATE
router.put(
  '/',
  authorizeMiddleware([permissions.settings.update]),
  upsertSchoolSettingValidator,
  validateMiddleware,
  upsertSchoolSettingHandler
);

// 🔥 PARTIAL UPDATE
router.patch(
  '/',
  authorizeMiddleware([permissions.settings.update]),
  upsertSchoolSettingHandler
);


// ==========================
// 🔐 ROLES & PERMISSIONS
// ==========================

// ✅ GET PERMISSIONS
router.get(
  '/permissions',
  authorizeMiddleware([permissions.settings.read]),
  getPermissionsHandler
);

// ✅ UPDATE PERMISSIONS
router.post(
  '/permissions',
  authorizeMiddleware([permissions.settings.update]),
  updatePermissionsHandler
);

export default router;