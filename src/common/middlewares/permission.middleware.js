import AppError from "../errors/app.error.js";
import { StatusCodes } from "http-status-codes";

const permissionMiddleware = (module, action = "full") => {
  return (req, res, next) => {
    try {
      // ==========================
      // 📦 GET PERMISSIONS FROM AUTH
      // ==========================
      const permissions = req.auth?.permissions || [];

      console.log("🔐 REQUIRED:", module, action);
      console.log("👤 USER PERMISSIONS:", permissions);

      // ==========================
      // ✅ SUPER ADMIN ACCESS
      // ==========================
      if (permissions.includes("*")) {
        console.log("✅ FULL ACCESS GRANTED (*)");
        return next();
      }

      // ==========================
      // ❌ NO PERMISSIONS
      // ==========================
      if (!permissions.length) {
        return next(
          new AppError("Unauthorized - No permissions", StatusCodes.UNAUTHORIZED)
        );
      }

      // ==========================
      // ✅ NORMAL PERMISSION CHECK
      // ==========================
      const hasPermission = permissions.some((perm) => {
        return (
          perm.module === module &&
          (perm.access === action || perm.access === "full")
        );
      });

      if (!hasPermission) {
        console.log("❌ ACCESS DENIED");
        return next(
          new AppError("Unauthorized", StatusCodes.UNAUTHORIZED)
        );
      }

      console.log("✅ ACCESS GRANTED");
      next();
    } catch (error) {
      console.error("PERMISSION MIDDLEWARE ERROR:", error);

      return next(
        new AppError("Permission check failed", StatusCodes.UNAUTHORIZED)
      );
    }
  };
};

export default permissionMiddleware;