import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  getDashboardSummaryHandler,
  getClassWiseCollectionHandler,
  getSessionWiseCollectionHandler,
  getDefaultersHandler,
  getPartialPaymentRemindersHandler,
  getTransactionDataHandler
} from '../controllers/report.controller.js';

import {
  reportFilterValidator
} from '../validators/report.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.get(
  '/dashboard-summary',
  authorizeMiddleware([permissions.reports.read]),
  reportFilterValidator,
  validateMiddleware,
  getDashboardSummaryHandler
);

router.get(
  '/fetchTransactionData/:id',
  authorizeMiddleware([permissions.reports.read]),
  validateMiddleware,
  getTransactionDataHandler
);

router.get(
  '/class-wise-collection',
  authorizeMiddleware([permissions.reports.read]),
  reportFilterValidator,
  validateMiddleware,
  getClassWiseCollectionHandler
);

router.get(
  '/session-wise-collection',
  authorizeMiddleware([permissions.reports.read]),
  reportFilterValidator,
  validateMiddleware,
  getSessionWiseCollectionHandler
);

router.get(
  '/defaulters',
  authorizeMiddleware([permissions.reports.read]),
  reportFilterValidator,
  validateMiddleware,
  getDefaultersHandler
);

router.get(
  '/partial-payment-reminders',
  authorizeMiddleware([permissions.reports.read]),
  reportFilterValidator,
  validateMiddleware,
  getPartialPaymentRemindersHandler
);

export default router;
