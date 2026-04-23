import { body, param, query } from 'express-validator';
import {
  feeComponentCategories,
  recurrenceTypes
} from '../../../common/constants/enum.constants.js';

export const createFeeComponentValidator = [
  body('code')
    .trim()
    .notEmpty().withMessage('code is required')
    .isLength({ max: 40 }).withMessage('code must be at most 40 characters'),

  body('name')
    .trim()
    .notEmpty().withMessage('name is required')
    .isLength({ max: 120 }).withMessage('name must be at most 120 characters'),

  body('category')
    .notEmpty().withMessage('category is required')
    .isIn(Object.values(feeComponentCategories)).withMessage('invalid category'),

    body('defaultAmount')
    .notEmpty().withMessage('defaultAmount is required')
    .isFloat({ min: 0 }).withMessage('defaultAmount must be a non-negative number'),
  body('recurrenceType')
    .notEmpty().withMessage('recurrenceType is required')
    .isIn(Object.values(recurrenceTypes)).withMessage('invalid recurrenceType'),

  body('isOptional')
    .optional()
    .isBoolean().withMessage('isOptional must be boolean'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const updateFeeComponentValidator = [
  param('feeComponentId')
    .isMongoId().withMessage('invalid feeComponentId'),

  body('code')
    .optional()
    .trim()
    .isLength({ max: 40 }).withMessage('code must be at most 40 characters'),

  body('name')
    .optional()
    .trim()
    .isLength({ max: 120 }).withMessage('name must be at most 120 characters'),

  body('category')
    .optional()
    .isIn(Object.values(feeComponentCategories)).withMessage('invalid category'),

  body('recurrenceType')
    .optional()
    .isIn(Object.values(recurrenceTypes)).withMessage('invalid recurrenceType'),

  body('isOptional')
    .optional()
    .isBoolean().withMessage('isOptional must be boolean'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const feeComponentIdParamValidator = [
  param('feeComponentId')
    .isMongoId().withMessage('invalid feeComponentId')
];

export const listFeeComponentsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
  query('category').optional().isIn(Object.values(feeComponentCategories)).withMessage('invalid category'),
  query('recurrenceType').optional().isIn(Object.values(recurrenceTypes)).withMessage('invalid recurrenceType'),
  query('isOptional').optional().isBoolean().withMessage('isOptional must be boolean'),
  query('isActive').optional().isBoolean().withMessage('isActive must be boolean')
];