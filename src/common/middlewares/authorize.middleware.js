import { StatusCodes } from 'http-status-codes';
import AppError from '../errors/app.error.js';
import { roleNames } from '../constants/role.constants.js';
import { normalizePermission, normalizePermissionList } from '../constants/permission.constants.js';

function authorizeMiddleware(requiredPermissions = []) {
  const normalizedRequiredPermissions = (Array.isArray(requiredPermissions)
    ? requiredPermissions
    : [requiredPermissions]).map(normalizePermission);

  return function authorize(req, res, next) {
    if (!req.auth) {
      return next(new AppError('Authentication required', StatusCodes.UNAUTHORIZED));
    }

    if (req.auth.roleName === roleNames.ADMIN) {
      return next();
    }

    const userPermissions = normalizePermissionList(req.auth.permissions);
    const hasPermission =
      userPermissions.includes('*') ||
      normalizedRequiredPermissions.every((permission) =>
        userPermissions.includes(permission)
    );

    if (!hasPermission) {
      return next(new AppError('Forbidden', StatusCodes.FORBIDDEN));
    }

    return next();
  };
}

export default authorizeMiddleware;
