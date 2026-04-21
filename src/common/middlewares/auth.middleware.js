import { StatusCodes } from 'http-status-codes';
import AppError from '../errors/app.error.js';
import { verifyAccessToken } from '../utils/jwt.js';
import User from '../../modules/users/models/user.model.js';

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentication required', StatusCodes.UNAUTHORIZED));
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    const user = await User.findById(decoded.sub)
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

    return next();
  } catch (error) {
    return next(new AppError('Invalid or expired token', StatusCodes.UNAUTHORIZED));
  }
}

export default authMiddleware;