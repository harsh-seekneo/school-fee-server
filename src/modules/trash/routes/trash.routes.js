import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';
import { getTrashReportHandler, restoreTrashRecordHandler } from '../controllers/trash.controller.js';

const router = express.Router();

router.use(authMiddleware);

router.get(
  '/',
  authorizeMiddleware([permissions.reports.read]),
  getTrashReportHandler
);

router.post(
  '/:trashRecordId/restore',
  authorizeMiddleware([permissions.students.delete]),
  restoreTrashRecordHandler
);

export default router;
