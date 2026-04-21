import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  createAcademicSessionHandler,
  getAcademicSessionsHandler,
  getAcademicSessionByIdHandler,
  updateAcademicSessionHandler
} from '../controllers/academicSession.controller.js';

import {
  createAcademicSessionValidator,
  updateAcademicSessionValidator,
  academicSessionIdParamValidator,
  listAcademicSessionsValidator
} from '../validators/academicSession.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.academicSessions.create]),
  createAcademicSessionValidator,
  validateMiddleware,
  createAcademicSessionHandler
);

router.get(
  '/',
  authorizeMiddleware([permissions.academicSessions.read]),
  listAcademicSessionsValidator,
  validateMiddleware,
  getAcademicSessionsHandler
);

router.get(
  '/:academicSessionId',
  authorizeMiddleware([permissions.academicSessions.read]),
  academicSessionIdParamValidator,
  validateMiddleware,
  getAcademicSessionByIdHandler
);

router.patch(
  '/:academicSessionId',
  authorizeMiddleware([permissions.academicSessions.update]),
  updateAcademicSessionValidator,
  validateMiddleware,
  updateAcademicSessionHandler
);

export default router;