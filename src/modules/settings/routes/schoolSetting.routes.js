import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  getSchoolSettingHandler,
  upsertSchoolSettingHandler
} from '../controllers/schoolSetting.controller.js';

import {
  upsertSchoolSettingValidator
} from '../validators/schoolSetting.validator.js';

const router = express.Router();

// 🔐 All routes require authentication
router.use(authMiddleware);

// ✅ GET SETTINGS
router.get(
  '/',
  authorizeMiddleware([permissions.settings.read]),
  getSchoolSettingHandler
);

// ✅ FULL UPDATE (used by Save Changes button)
router.put(
  '/',
  authorizeMiddleware([permissions.settings.update]),
  upsertSchoolSettingValidator,
  validateMiddleware,
  upsertSchoolSettingHandler
);

// 🔥 NEW: PARTIAL UPDATE (for auto-save / toggles)
router.patch(
  '/',
  authorizeMiddleware([permissions.settings.update]),
  upsertSchoolSettingHandler
);

export default router;