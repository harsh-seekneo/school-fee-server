import express from "express";

import userController from "../controllers/user.controller.js";

import authMiddleware from "../../../common/middlewares/auth.middleware.js";

import authorizeMiddleware from "../../../common/middlewares/authorize.middleware.js";

import validateMiddleware from "../../../common/middlewares/validate.middleware.js";

import {
  permissions,
} from "../../../common/constants/permission.constants.js";

import {
  createUserValidator,
  updateUserValidator,
  userIdParamValidator,
} from "../validators/user.validator.js";

const router = express.Router();

// ================= GLOBAL AUTH =================
router.use(authMiddleware);

// ======================================================
// CREATE USER
// POST /api/v1/users
// ======================================================
router.post(
  "/",

  authorizeMiddleware([
    permissions.users.create,
  ]),

  createUserValidator,

  validateMiddleware,

  userController.createUser
);

// ======================================================
// GET ALL USERS
// GET /api/v1/users
// ======================================================
router.get(
  "/",

  authorizeMiddleware([
    permissions.users.read,
  ]),

  userController.getUsers
);

// ======================================================
// GET USER BY ID
// GET /api/v1/users/:userId
// ======================================================
router.get(
  "/:userId",

  authorizeMiddleware([
    permissions.users.read,
  ]),

  userIdParamValidator,

  validateMiddleware,

  userController.getUserById
);

// ======================================================
// UPDATE USER
// PUT /api/v1/users/:userId
// FULL UPDATE
// ======================================================
router.put(
  "/:userId",

  authorizeMiddleware([
    permissions.users.update,
  ]),

  updateUserValidator,

  validateMiddleware,

  userController.updateUser
);

// ======================================================
// PATCH USER
// PATCH /api/v1/users/:userId
// PARTIAL UPDATE
// ======================================================
router.patch(
  "/:userId",

  authorizeMiddleware([
    permissions.users.update,
  ]),

  updateUserValidator,

  validateMiddleware,

  userController.updateUser
);

// ======================================================
// DELETE USER
// ======================================================
router.delete(
  "/:userId",

  authorizeMiddleware([
    permissions.users.delete,
  ]),

  userIdParamValidator,

  validateMiddleware,

  userController.deleteUser
);

export default router;