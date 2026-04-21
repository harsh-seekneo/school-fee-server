import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  assignFeeStructureToStudentHandler,
  assignFeeStructureToClassHandler,
  getStudentFeeAssignmentByIdHandler,
  getStudentFeeAssignmentsHandler
} from '../controllers/studentFeeAssignment.controller.js';

import {
  assignFeeStructureToStudentValidator,
  assignFeeStructureToClassValidator,
  studentFeeAssignmentIdParamValidator,
  listStudentFeeAssignmentsValidator
} from '../validators/studentFeeAssignment.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/assign-to-student',
  authorizeMiddleware([permissions.feeStructures.assign]),
  assignFeeStructureToStudentValidator,
  validateMiddleware,
  assignFeeStructureToStudentHandler
);

router.post(
  '/assign-to-class',
  authorizeMiddleware([permissions.feeStructures.assign]),
  assignFeeStructureToClassValidator,
  validateMiddleware,
  assignFeeStructureToClassHandler
);

router.get(
  '/',
  authorizeMiddleware([permissions.feeStructures.read]),
  listStudentFeeAssignmentsValidator,
  validateMiddleware,
  getStudentFeeAssignmentsHandler
);

router.get(
  '/:assignmentId',
  authorizeMiddleware([permissions.feeStructures.read]),
  studentFeeAssignmentIdParamValidator,
  validateMiddleware,
  getStudentFeeAssignmentByIdHandler
);

export default router;