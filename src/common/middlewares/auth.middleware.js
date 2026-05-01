import { StatusCodes } from "http-status-codes";
import AppError from "../errors/app.error.js";
import { verifyAccessToken } from "../utils/jwt.js";
import User from "../../modules/users/models/user.model.js";

async function authMiddleware(req, res, next) {
  try {
    console.log("AUTH HEADER:", req.headers.authorization);
    console.log("COOKIES:", req.cookies);

    // ==========================
    // 🔐 GET TOKEN (PRIMARY: HEADER)
    // ==========================
    const authHeader = req.headers.authorization;

    let token;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    }

    // ==========================
    // 🍪 OPTIONAL COOKIE FALLBACK
    // ==========================
    if (!token && req.cookies?.accessToken) {
      console.log("⚠️ Using token from cookies");
      token = req.cookies.accessToken;
    }

    // ==========================
    // ❌ NO TOKEN → STOP
    // ==========================
    if (!token) {
      console.log("❌ NO TOKEN FOUND");

      return res.status(StatusCodes.UNAUTHORIZED).json({
        success: false,
        message: "Authentication required",
      });
    }

    console.log("✅ TOKEN FOUND");

    // ==========================
    // 🔐 VERIFY TOKEN
    // ==========================
    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      console.log("❌ TOKEN VERIFY FAILED:", err.message);

      return next(
        new AppError("Invalid or expired token", StatusCodes.UNAUTHORIZED)
      );
    }

    // ==========================
    // 🧾 EXTRACT USER ID
    // ==========================
    const userId = decoded.sub || decoded.id || decoded._id;

    if (!userId) {
      return next(
        new AppError("Invalid token payload", StatusCodes.UNAUTHORIZED)
      );
    }

    // ==========================
    // 👤 FETCH USER
    // ==========================
    const user = await User.findById(userId)
      .populate("roleId")
      .lean();

    if (!user) {
      return next(
        new AppError("User not found", StatusCodes.UNAUTHORIZED)
      );
    }

    if (!user.isActive) {
      return next(
        new AppError("User is inactive", StatusCodes.UNAUTHORIZED)
      );
    }

    // ==========================
    // 📦 ATTACH AUTH CONTEXT
    // ==========================
    req.auth = {
      userId: user._id.toString(),
      email: user.email,
      roleId: user.roleId?._id?.toString() || null,
      roleName: user.roleId?.name || null,
      permissions: user.roleId?.permissions || [],
    };


  next();
  } catch (error) {
    console.error("AUTH MIDDLEWARE ERROR:", error);

    return next(
      new AppError("Authentication failed", StatusCodes.UNAUTHORIZED)
    );
  }
}

export default authMiddleware;