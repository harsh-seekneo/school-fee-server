import { body, param } from 'express-validator';
import { roleNames } from '../../../common/constants/role.constants.js';

export const createRoleValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('name is required')
    .isIn(Object.values(roleNames)).withMessage('invalid role name'),

  body('permissions')
    .isArray().withMessage('permissions must be an array'),

  body('permissions.*')
    .optional()
    .isString().withMessage('each permission must be a string'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const updateRoleValidator = [
  param('roleId')
    .isMongoId().withMessage('invalid roleId'),

  body('permissions')
    .optional()
    .isArray().withMessage('permissions must be an array'),

  body('permissions.*')
    .optional()
    .isString().withMessage('each permission must be a string'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const roleIdParamValidator = [
  param('roleId')
    .isMongoId().withMessage('invalid roleId')
];

