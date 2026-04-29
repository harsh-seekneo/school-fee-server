import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  createDiscountHandler,
  getDiscountsHandler,
  getDiscountByIdHandler,
  updateDiscountHandler,
  deleteDiscountHandler,
  applyDiscountHandler
} from '../controllers/discount.controller.js';

import {
  createDiscountValidator,
  updateDiscountValidator,
  discountIdParamValidator,
  listDiscountsValidator,
  applyDiscountValidator
} from '../validators/discount.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.discounts.create]),
  createDiscountValidator,
  validateMiddleware,
  createDiscountHandler
);

router.get(
  '/',
  authorizeMiddleware([permissions.discounts.read]),
  listDiscountsValidator,
  validateMiddleware,
  getDiscountsHandler
);

router.post(
  '/apply',
  authorizeMiddleware([permissions.discounts.apply]),
  applyDiscountValidator,
  validateMiddleware,
  applyDiscountHandler
);

router.get(
  '/:discountId',
  authorizeMiddleware([permissions.discounts.read]),
  discountIdParamValidator,
  validateMiddleware,
  getDiscountByIdHandler
);

router.patch(
  '/:discountId',
  authorizeMiddleware([permissions.discounts.update]),
  updateDiscountValidator,
  validateMiddleware,
  updateDiscountHandler
);

router.delete(
  '/:discountId',
  authorizeMiddleware([permissions.discounts.delete]),
  discountIdParamValidator,
  validateMiddleware,
  deleteDiscountHandler
);

export default router;
