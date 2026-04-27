import SchoolSetting from '../../modules/settings/models/schoolSetting.model.js';
import AppError from '../errors/app.error.js';
import { StatusCodes } from 'http-status-codes';

const permissionMiddleware = (moduleKey, required = 'full') => {
  return async (req, res, next) => {
    try {
      // ✅ Get role from logged-in user
      const role = req.user?.role;

      if (!role) {
        throw new AppError('Unauthorized', StatusCodes.UNAUTHORIZED);
      }

      // ✅ Get permissions from DB
      const setting = await SchoolSetting.findOne();

      if (!setting || !setting.permissions) {
        throw new AppError(
          'Permissions not configured',
          StatusCodes.INTERNAL_SERVER_ERROR
        );
      }

      const roleData = setting.permissions.find(
        (p) => p.role === role
      );

      if (!roleData) {
        throw new AppError(
          'Role not found',
          StatusCodes.FORBIDDEN
        );
      }

      const access = roleData.access?.[moduleKey];

      // ✅ Check access
      const allowed =
        access === 'full' ||
        (required === 'view' && access === 'view');

      if (!allowed) {
        throw new AppError(
          'You do not have permission to access this resource',
          StatusCodes.FORBIDDEN
        );
      }

      next();
    } catch (err) {
      next(err);
    }
  };
};

export default permissionMiddleware;