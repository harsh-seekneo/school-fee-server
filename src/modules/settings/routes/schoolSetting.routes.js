import express from "express";

import authMiddleware from "../../../common/middlewares/auth.middleware.js";
import permissionMiddleware from "../../../common/middlewares/permission.middleware.js";
import validateMiddleware from "../../../common/middlewares/validate.middleware.js";

import {
  getSchoolSettingHandler,
  upsertSchoolSettingHandler,
  getPermissionsHandler,
  updatePermissionsHandler,
} from "../controllers/schoolSetting.controller.js";

import {
  upsertSchoolSettingValidator,
} from "../validators/schoolSetting.validator.js";

const router = express.Router();

// ==========================
// 🔐 GLOBAL AUTH (applies to ALL routes below)
// ==========================
router.use(authMiddleware);

// ==========================
// 🏫 SCHOOL SETTINGS
// ==========================

// GET SETTINGS
router.get(
  "/",
  permissionMiddleware("feeStructure", "view"),
  getSchoolSettingHandler
);

// FULL UPDATE SETTINGS
router.put(
  "/",
  permissionMiddleware("feeStructure", "full"),
  upsertSchoolSettingValidator,
  validateMiddleware,
  upsertSchoolSettingHandler
);

// PARTIAL UPDATE SETTINGS
router.patch(
  "/",
  permissionMiddleware("feeStructure", "full"),
  upsertSchoolSettingHandler
);

// ==========================
// 🔐 PERMISSIONS
// ==========================

// GET PERMISSIONS
router.get(
  "/permissions",
  permissionMiddleware("reports", "view"),
  getPermissionsHandler
);

// UPDATE PERMISSIONS
router.put(
  "/permissions",
  permissionMiddleware("reports", "full"),
  updatePermissionsHandler
);

export default router;