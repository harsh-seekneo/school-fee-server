import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  createFeeStructureHandler,
  getFeeStructuresHandler,
  getFeeStructureByIdHandler,
  updateFeeStructureHandler,
  deleteFeeStructureHandler
} from '../controllers/feeStructure.controller.js';

import {
  createFeeStructureValidator,
  updateFeeStructureValidator,
  feeStructureIdParamValidator,
  listFeeStructuresValidator
} from '../validators/feeStructure.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.feeStructures.create]),
  createFeeStructureValidator,
  validateMiddleware,
  createFeeStructureHandler
);

router.get(
  '/',
  authorizeMiddleware([permissions.feeStructures.read]),
  listFeeStructuresValidator,
  validateMiddleware,
  getFeeStructuresHandler
);

router.get(
  '/:feeStructureId',
  authorizeMiddleware([permissions.feeStructures.read]),
  feeStructureIdParamValidator,
  validateMiddleware,
  getFeeStructureByIdHandler
);

router.patch(
  '/:feeStructureId',
  authorizeMiddleware([permissions.feeStructures.update]),
  updateFeeStructureValidator,
  validateMiddleware,
  updateFeeStructureHandler
);

router.delete(
  '/:feeStructureId',
  authorizeMiddleware([permissions.feeStructures.delete]),
  feeStructureIdParamValidator,
  validateMiddleware,
  deleteFeeStructureHandler
);

export default router;
