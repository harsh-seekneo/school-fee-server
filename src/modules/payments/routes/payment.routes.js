import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  createPaymentHandler,
  getPaymentsHandler,
  getPaymentByIdHandler,
  reversePaymentHandler
} from '../controllers/payment.controller.js';

import {
  createPaymentValidator,
  paymentIdParamValidator,
  reversePaymentValidator,
  listPaymentsValidator
} from '../validators/payment.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.payments.create]),
  createPaymentValidator,
  validateMiddleware,
  createPaymentHandler
);

router.get(
  '/',
  authorizeMiddleware([permissions.payments.read]),
  listPaymentsValidator,
  validateMiddleware,
  getPaymentsHandler
);

router.post(
  '/:paymentTransactionId/reverse',
  authorizeMiddleware([permissions.payments.reverse]),
  reversePaymentValidator,
  validateMiddleware,
  reversePaymentHandler
);

router.get(
  '/:paymentTransactionId',
  authorizeMiddleware([permissions.payments.read]),
  paymentIdParamValidator,
  validateMiddleware,
  getPaymentByIdHandler
);

export default router;