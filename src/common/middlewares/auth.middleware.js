import { StatusCodes } from 'http-status-codes';
import AppError from '../errors/app.error.js';
import { verifyAccessToken } from '../utils/jwt.js';
import User from '../../modules/users/models/user.model.js';

async function authMiddleware(req, res, next) {
  try {
    let token = null;

    // ==========================
    // 🔍 DEBUG (REMOVE IN PROD)
    // ==========================
console.log("HEADERS AUTH:", req.headers.authorization);
console.log("COOKIES:", req.cookies);

    // ==========================
    // ✅ 1. CHECK COOKIE FIRST
    // ==========================
    if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    // ==========================
    // ✅ 2. FALLBACK TO HEADER
    // ==========================
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    // ==========================
    // ❌ NO TOKEN FOUND
    // ==========================
    if (!token) {
      return next(
        new AppError('Authentication required', StatusCodes.UNAUTHORIZED)
      );
    }

    // ==========================
    // 🔐 VERIFY TOKEN
    // ==========================
    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      console.error("TOKEN VERIFY ERROR:", err);
      return next(
        new AppError('Invalid or expired token', StatusCodes.UNAUTHORIZED)
      );
    }

    // ==========================
    // 🆔 EXTRACT USER ID
    // ==========================
    const userId = decoded.sub || decoded.id || decoded._id;

    if (!userId) {
      return next(
        new AppError('Invalid token payload', StatusCodes.UNAUTHORIZED)
      );
    }

    // ==========================
    // 👤 FETCH USER FROM DB
    // ==========================
    const user = await User.findById(userId)
      .populate('roleId')
      .lean();

    if (!user) {
      return next(
        new AppError('User not found', StatusCodes.UNAUTHORIZED)
      );
    }

    if (!user.isActive) {
      return next(
        new AppError('User is inactive', StatusCodes.UNAUTHORIZED)
      );
    }

    // ==========================
    // 📦 ATTACH AUTH DATA
    // ==========================
    req.auth = {
      userId: user._id.toString(),
      email: user.email,
      roleId: user.roleId?._id?.toString() || null,
      roleName: user.roleId?.name || null,
      permissions: user.roleId?.permissions || []
    };

    // ==========================
    // ✅ SUCCESS
    // ==========================
    next();

  } catch (error) {
    console.error("AUTH MIDDLEWARE ERROR:", error);

    return next(
      new AppError('Authentication failed', StatusCodes.UNAUTHORIZED)
    );
  }
}

export default authMiddleware;