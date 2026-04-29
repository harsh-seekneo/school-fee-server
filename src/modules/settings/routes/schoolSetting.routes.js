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
// 🔐 ALL ROUTES REQUIRE AUTH
// ==========================
router.use(authMiddleware);

// ==========================
// 🏫 SYSTEM / SCHOOL SETTINGS
// ==========================

// ✅ GET SETTINGS
router.get(
  "/",
  permissionMiddleware("feeStructure", "view"),
  getSchoolSettingHandler
);

// ✅ CREATE / UPDATE (FULL UPDATE)
router.put(
  "/",
  permissionMiddleware("feeStructure", "full"),
  upsertSchoolSettingValidator,
  validateMiddleware,
  upsertSchoolSettingHandler
);

// ✅ PARTIAL UPDATE
router.patch(
  "/",
  permissionMiddleware("feeStructure", "full"),
  upsertSchoolSettingHandler
);

// ==========================
// 🔐 ROLES & PERMISSIONS
// ==========================

// ✅ GET PERMISSIONS (FROM DB)
router.get(
  "/permissions",
  permissionMiddleware("reports", "view"),
  getPermissionsHandler
);

// ✅ UPDATE PERMISSIONS (FIXED)
router.put(
  "/permissions",
  permissionMiddleware("reports", "full"),
  updatePermissionsHandler
);

export default router;