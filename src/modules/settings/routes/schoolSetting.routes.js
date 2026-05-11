import express from "express";

import authMiddleware from "../../../common/middlewares/auth.middleware.js";
import permissionMiddleware from "../../../common/middlewares/permission.middleware.js";
import validateMiddleware from "../../../common/middlewares/validate.middleware.js";
import upload from "../../../common/middlewares/upload.middleware.js";

import {
  getSchoolSettingHandler,
  updateSettingsHandler,
  updateLogoHandler,
  getPermissionsHandler,
  updatePermissionsHandler,
} from "../controllers/schoolSetting.controller.js";

import {
  upsertSchoolSettingValidator,
} from "../validators/schoolSetting.validator.js";

const router = express.Router();
console.log("🔥 SETTINGS ROUTE FILE LOADED");

// ==========================
// 🔐 AUTH
// ==========================
router.use(authMiddleware);

// ==========================
// 🏫 SETTINGS
// ==========================

router.get(
  "/",
  permissionMiddleware("feeStructure", "view"),
  getSchoolSettingHandler
);

router.put(
  "/",
  permissionMiddleware("feeStructure", "full"),
  upsertSchoolSettingValidator,
  validateMiddleware,
  updateSettingsHandler
);

router.patch(
  "/",
  permissionMiddleware("feeStructure", "full"),
  updateSettingsHandler
);

// LOGO
router.put(
  "/logo",
  upload.single("logo"),
  permissionMiddleware("feeStructure", "full"),
  updateLogoHandler
);

// ==========================
// 🔐 PERMISSIONS
// ==========================

router.get(
  "/permissions",
  permissionMiddleware("reports", "view"),
  getPermissionsHandler
);

router.put(
  "/permissions",
  permissionMiddleware("reports", "full"),
  updatePermissionsHandler
);

export default router;