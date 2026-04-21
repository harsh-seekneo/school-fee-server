import { body, param } from 'express-validator';

export const createUserValidator = [
  body('fullName')
    .trim()
    .notEmpty().withMessage('fullName is required')
    .isLength({ max: 120 }).withMessage('fullName must be at most 120 characters'),

  body('email')
    .trim()
    .notEmpty().withMessage('email is required')
    .isEmail().withMessage('invalid email')
    .normalizeEmail(),

  body('password')
    .trim()
    .notEmpty().withMessage('password is required')
    .isLength({ min: 8, max: 64 }).withMessage('password must be 8 to 64 characters'),

  body('roleId')
    .notEmpty().withMessage('roleId is required')
    .isMongoId().withMessage('invalid roleId'),

  body('phone')
    .optional()
    .isString().withMessage('phone must be string'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const updateUserValidator = [
  param('userId')
    .isMongoId().withMessage('invalid userId'),

  body('fullName')
    .optional()
    .trim()
    .isLength({ max: 120 }).withMessage('fullName must be at most 120 characters'),

  body('roleId')
    .optional()
    .isMongoId().withMessage('invalid roleId'),

  body('phone')
    .optional()
    .isString().withMessage('phone must be string'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const userIdParamValidator = [
  param('userId')
    .isMongoId().withMessage('invalid userId')
];

