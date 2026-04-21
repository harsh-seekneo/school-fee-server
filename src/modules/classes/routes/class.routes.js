import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  createClassHandler,
  getClassesHandler,
  getClassByIdHandler,
  updateClassHandler
} from '../controllers/class.controller.js';

import {
  createClassValidator,
  updateClassValidator,
  classIdParamValidator,
  listClassesValidator
} from '../validators/class.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.classes.create]),
  createClassValidator,
  validateMiddleware,
  createClassHandler
);

router.get(
  '/',
  authorizeMiddleware([permissions.classes.read]),
  listClassesValidator,
  validateMiddleware,
  getClassesHandler
);

router.get(
  '/:classId',
  authorizeMiddleware([permissions.classes.read]),
  classIdParamValidator,
  validateMiddleware,
  getClassByIdHandler
);

router.patch(
  '/:classId',
  authorizeMiddleware([permissions.classes.update]),
  updateClassValidator,
  validateMiddleware,
  updateClassHandler
);

export default router;