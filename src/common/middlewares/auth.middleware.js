import { StatusCodes } from 'http-status-codes';
import AppError from '../errors/app.error.js';
import { verifyAccessToken } from '../utils/jwt.js';
import User from '../../modules/users/models/user.model.js';
import SchoolSetting from '../../modules/settings/models/schoolSetting.model.js';
import {
  accessToPermissions,
  normalizePermissionList,
  normalizeRoleName
} from '../constants/permission.constants.js';

async function resolveEffectivePermissions(role) {
  const roleName = normalizeRoleName(role?.name);

  if (roleName === 'ADMIN') {
    return ['*'];
  }

  const setting = await SchoolSetting.findOne().lean();
  const rolePermission = setting?.permissions?.find(
    (item) => normalizeRoleName(item.role) === roleName
  );

  if (rolePermission) {
    return accessToPermissions(roleName, rolePermission.access || {});
  }

  return normalizePermissionList(role?.permissions);
}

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

    const effectivePermissions = await resolveEffectivePermissions(user.roleId);

    req.auth = {
      userId: user._id.toString(),
      email: user.email,
      roleId: user.roleId?._id?.toString() || null,
      roleName: normalizeRoleName(user.roleId?.name) || null,
      permissions: effectivePermissions
    };

    next();
  } catch (error) {
    console.error("AUTH ERROR:", error);
    return next(new AppError('Invalid or expired token', StatusCodes.UNAUTHORIZED));
  }
}

export default authMiddleware;
