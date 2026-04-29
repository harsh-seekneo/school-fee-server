import { body, param, query } from 'express-validator';

export const createFeeComponentValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('name is required')
    .isLength({ max: 120 }).withMessage('name must be at most 120 characters'),

  body('defaultAmount')
    .notEmpty().withMessage('defaultAmount is required')
    .isFloat({ min: 0 }).withMessage('defaultAmount must be a non-negative number'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 300 }).withMessage('description must be at most 300 characters'),
];

export const updateFeeComponentValidator = [
  param('feeComponentId')
    .isMongoId().withMessage('invalid feeComponentId'),

  body('name')
    .optional()
    .trim()
    .isLength({ max: 120 }).withMessage('name must be at most 120 characters'),

  body('defaultAmount')
    .optional()
    .isFloat({ min: 0 }).withMessage('defaultAmount must be a non-negative number'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 300 }).withMessage('description must be at most 300 characters'),
];

export const feeComponentIdParamValidator = [
  param('feeComponentId')
    .isMongoId().withMessage('invalid feeComponentId'),
];

export const listFeeComponentsValidator = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
];
