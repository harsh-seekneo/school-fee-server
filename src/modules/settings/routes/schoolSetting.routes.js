import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import permissionMiddleware from '../../../common/middlewares/permission.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';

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

// 🔐 ALL ROUTES REQUIRE AUTH
router.use(authMiddleware);


// ==========================
// 🏫 SCHOOL SETTINGS
// ==========================

// ⚠️ Settings page itself → keep FULL access only
router.get(
  '/',
  permissionMiddleware('feeStructure', 'view'), // or restrict to ADMIN if needed
  getSchoolSettingHandler
);

router.put(
  '/',
  permissionMiddleware('feeStructure', 'full'),
  upsertSchoolSettingValidator,
  validateMiddleware,
  upsertSchoolSettingHandler
);

router.patch(
  '/',
  permissionMiddleware('feeStructure', 'full'),
  upsertSchoolSettingHandler
);


// ==========================
// 🔐 ROLES & PERMISSIONS
// ==========================

// ⚠️ Only ADMIN should access this ideally
router.get(
  '/permissions',
  permissionMiddleware('reports', 'view'), // you can tighten later
  getPermissionsHandler
);

router.put(
  '/permissions',
  permissionMiddleware('reports', 'full'),
  updatePermissionsHandler
);

export default router;