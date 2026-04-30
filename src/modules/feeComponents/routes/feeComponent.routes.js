import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  createFeeComponentHandler,
  getFeeComponentsHandler,
  getFeeComponentByIdHandler,
  updateFeeComponentHandler,
  deleteFeeComponentHandler,
  getStudentsByFeeComponentIdHandler
} from '../controllers/feeComponent.controller.js';

import {
  createFeeComponentValidator,
  updateFeeComponentValidator,
  feeComponentIdParamValidator,
  listFeeComponentsValidator
} from '../validators/feeComponent.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.feeComponents.create]),
  createFeeComponentValidator,
  validateMiddleware,
  createFeeComponentHandler
);

router.get(
  '/',
  authorizeMiddleware([permissions.feeComponents.read]),
  listFeeComponentsValidator,
  validateMiddleware,
  getFeeComponentsHandler
);

router.get(
  '/:feeComponentId',
  authorizeMiddleware([permissions.feeComponents.read]),
  feeComponentIdParamValidator,
  validateMiddleware,
  getFeeComponentByIdHandler
);

router.get(
  '/:feeComponentId/students',
  authorizeMiddleware([permissions.feeComponents.read]),
  feeComponentIdParamValidator,
  validateMiddleware,
  getStudentsByFeeComponentIdHandler  // ← naam update karo
);

router.patch(
  '/:feeComponentId',
  authorizeMiddleware([permissions.feeComponents.update]),
  updateFeeComponentValidator,
  validateMiddleware,
  updateFeeComponentHandler
);

router.delete(
  '/:feeComponentId',
  authorizeMiddleware([permissions.feeComponents.delete]),
  feeComponentIdParamValidator,
  validateMiddleware,
  deleteFeeComponentHandler
);

export default router;
