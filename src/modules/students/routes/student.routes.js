import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  createStudentHandler,
  getStudentsHandler,
  getStudentByIdHandler,
  updateStudentHandler,
  deleteStudentHandler,
  getStudentDetailsHandler,
  getNextStudentIdHandler,
  getAdmissionYearsHandler
} from '../controllers/student.controller.js';

import {
  createStudentValidator,
  updateStudentValidator,
  studentIdParamValidator,
  listStudentsValidator
} from '../validators/student.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.students.create]),
  createStudentValidator,
  validateMiddleware,
  createStudentHandler
);

router.get(
  '/',
  authorizeMiddleware([permissions.students.read]),
  listStudentsValidator,
  validateMiddleware,
  getStudentsHandler
);

router.get(
  '/admission-years',
  authorizeMiddleware([permissions.students.read]),
  getAdmissionYearsHandler
);

router.get(
  '/next-id',
  authorizeMiddleware([permissions.students.create]),
  getNextStudentIdHandler
);

router.get(
  '/:studentId',
  authorizeMiddleware([permissions.students.read]),
  studentIdParamValidator,
  validateMiddleware,
  getStudentByIdHandler
);

router.get(
  '/:studentId/details',
  authorizeMiddleware([permissions.students.read]),
  studentIdParamValidator,
  validateMiddleware,
  getStudentDetailsHandler
);

router.patch(
  '/:studentId',
  authorizeMiddleware([permissions.students.update]),
  updateStudentValidator,
  validateMiddleware,
  updateStudentHandler
);

router.delete(
  '/:studentId',
  authorizeMiddleware([permissions.students.delete]),
  studentIdParamValidator,
  validateMiddleware,
  deleteStudentHandler
);



export default router;
