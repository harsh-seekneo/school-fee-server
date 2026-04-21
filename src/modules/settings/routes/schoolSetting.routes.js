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

router.use(authMiddleware);

router.get(
  '/',
  authorizeMiddleware([permissions.settings.read]),
  getSchoolSettingHandler
);

router.put(
  '/',
  authorizeMiddleware([permissions.settings.update]),
  upsertSchoolSettingValidator,
  validateMiddleware,
  upsertSchoolSettingHandler
);

export default router;