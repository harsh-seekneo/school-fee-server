import express from 'express';

import userController from '../controllers/user.controller.js';
import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import authorizeMiddleware from '../../../common/middlewares/authorize.middleware.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import { permissions } from '../../../common/constants/permission.constants.js';
import {
  createUserValidator,
  updateUserValidator,
  userIdParamValidator
 } from '../validators/user.validator.js';

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  authorizeMiddleware([permissions.users.create]),
  createUserValidator,
  validateMiddleware,
  userController.createUser
);

router.get(
  '/',
  authorizeMiddleware([permissions.users.read]),
  userController.getUsers
);

router.get(
  '/:userId',
  authorizeMiddleware([permissions.users.read]),
  userIdParamValidator,
  validateMiddleware,
  userController.getUserById
);

router.patch(
  '/:userId',
  authorizeMiddleware([permissions.users.update]),
  updateUserValidator,
  validateMiddleware,
  userController.updateUser
);

router.delete(
  '/:userId',
  authorizeMiddleware([permissions.users.delete]),  // add 'users.delete' to permissions constants
  userIdParamValidator,
  validateMiddleware,
  userController.deleteUser   // ✅ now exists
);

export default router;