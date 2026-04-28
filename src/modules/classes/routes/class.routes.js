import express from 'express';

import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';

import {
  createClassHandler,
  getClassesHandler,
  getClassByIdHandler,
  updateClassHandler,
  createSectionHandler,
  updateSectionHandler,
  deleteSectionHandler
} from '../controllers/class.controller.js';

import {
  createClassValidator,
  updateClassValidator,
  classIdParamValidator,
  listClassesValidator,

  // ✅ NEW validators
  createSectionValidator,
  updateSectionValidator,
  sectionParamsValidator
} from '../validators/class.validator.js';

const router = express.Router();

router.use(authMiddleware);

//
// 🔹 CLASS ROUTES
//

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

//
// 🔥 SECTION ROUTES (NEW)
//

// ➕ Add section
router.post(
  '/:classId/sections',
  authorizeMiddleware([permissions.classes.update]),
  classIdParamValidator,
  createSectionValidator,
  validateMiddleware,
  createSectionHandler
);

// ✏️ Update section
router.patch(
  '/:classId/sections/:sectionId',
  authorizeMiddleware([permissions.classes.update]),
  sectionParamsValidator,
  updateSectionValidator,
  validateMiddleware,
  updateSectionHandler
);

// ❌ Delete section
router.delete(
  '/:classId/sections/:sectionId',
  authorizeMiddleware([permissions.classes.update]),
  sectionParamsValidator,
  validateMiddleware,
  deleteSectionHandler
);

export default router;