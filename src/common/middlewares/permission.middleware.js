import SchoolSetting from '../../modules/settings/models/schoolSetting.model.js';
import AppError from '../errors/app.error.js';
import { StatusCodes } from 'http-status-codes';

const permissionMiddleware = (moduleKey, required = 'full') => {
  return async (req, res, next) => {
    try {
      // ✅ Get user role
      const user = req.user;

      console.log('Permission check for user:', user?.email, 'role:', user?.role);

      if (!user || !user.role) {
        throw new AppError('Unauthorized', StatusCodes.UNAUTHORIZED);
      }

      const role = user.role.toUpperCase(); // ✅ FIXED (case safe)

      // ✅ Fetch permissions
      const setting = await SchoolSetting.findOne();

      if (!setting || !setting.permissions) {
        throw new AppError(
          'Permissions not configured',
          StatusCodes.INTERNAL_SERVER_ERROR
        );
      }

      // ✅ Find role permissions
      const roleData = setting.permissions.find(
        (p) => p.role === role
      );

      if (!roleData) {
        throw new AppError(
          `Role '${role}' not found`,
          StatusCodes.FORBIDDEN
        );
      }

      // ✅ Validate module key
      const access = roleData.access?.[moduleKey];

      if (access === undefined) {
        throw new AppError(
          `Invalid module '${moduleKey}'`,
          StatusCodes.BAD_REQUEST
        );
      }

      // ✅ ACCESS LOGIC (FIXED)
      let allowed = false;

      if (required === 'view') {
        allowed = access === 'view' || access === 'full';
      } else if (required === 'full') {
        allowed = access === 'full';
      }

      if (!allowed) {
        throw new AppError(
          `Access denied for ${moduleKey}`,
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