import  express from 'express';

import  roleController from '../controllers/role.controller.js';
import  authMiddleware from '../../../common/middlewares/auth.middleware.js';
import  authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import  validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import  { permissions } from '../../../common/constants/permission.constants.js';
import {
  createRoleValidator,
  updateRoleValidator,
  roleIdParamValidator
  }  from '../validators/role.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.roles.create]),
  createRoleValidator,
  validateMiddleware,
  roleController.createRole
);

router.get(
  '/',
  authorizeMiddleware([permissions.roles.read]),
  roleController.getRoles
);

router.get(
  '/:roleId',
  authorizeMiddleware([permissions.roles.read]),
  roleIdParamValidator,
  validateMiddleware,
  roleController.getRoleById
);

router.patch(
  '/:roleId',
  authorizeMiddleware([permissions.roles.update]),
  updateRoleValidator,
  validateMiddleware,
  roleController.updateRole
);

export default router;