import { StatusCodes } from 'http-status-codes';
import AppError from '../errors/app.error.js';
import { verifyAccessToken } from '../utils/jwt.js';
import User from '../../modules/users/models/user.model.js';

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return next(new AppError('Authentication required', StatusCodes.UNAUTHORIZED));
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    const userId = decoded.sub || decoded.id || decoded._id;

    if (!userId) {
      return next(new AppError('Invalid token payload', StatusCodes.UNAUTHORIZED));
    }

    const user = await User.findById(userId)
      .populate('roleId')
      .lean();

    if (!user || !user.isActive) {
      return next(new AppError('User not found or inactive', StatusCodes.UNAUTHORIZED));
    }

    req.auth = {
      userId: user._id.toString(),
      email: user.email,
      roleId: user.roleId?._id?.toString() || null,
      roleName: user.roleId?.name || null,
      permissions: user.roleId?.permissions || []
    };

    next();
  } catch (error) {
    console.error("AUTH ERROR:", error);
    return next(new AppError('Invalid or expired token', StatusCodes.UNAUTHORIZED));
  }
}

export default authMiddleware;