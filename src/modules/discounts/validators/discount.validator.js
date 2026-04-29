import { body, param, query } from 'express-validator';
import {
  discountTargetTypes,
  discountTypes,
  discountStatuses
} from '../../../common/constants/enum.constants.js';

export const createDiscountValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('name is required')
    .isLength({ max: 150 }).withMessage('name must be at most 150 characters'),

  body('academicSessionId')
    .notEmpty().withMessage('academicSessionId is required')
    .isMongoId().withMessage('invalid academicSessionId'),

  body('targetType')
    .notEmpty().withMessage('targetType is required')
    .isIn(Object.values(discountTargetTypes)).withMessage('invalid targetType'),

  body('classId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid classId'),

  body('studentId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid studentId'),

  body('discountType')
    .notEmpty().withMessage('discountType is required')
    .isIn(Object.values(discountTypes)).withMessage('invalid discountType'),

  body('value')
    .notEmpty().withMessage('value is required')
    .isFloat({ min: 0 }).withMessage('value must be >= 0'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean'),

  body('status')
    .optional()
    .isIn(Object.values(discountStatuses)).withMessage('invalid status'),

  body('remark')
    .optional()
    .trim()
    .isString().withMessage('remark must be a string')
    .isLength({ max: 500 }).withMessage('remark must be at most 500 characters'),
];

export const updateDiscountValidator = [
  param('discountId')
    .isMongoId().withMessage('invalid discountId'),

  body('name')
    .optional()
    .trim()
    .isLength({ max: 150 }).withMessage('name must be at most 150 characters'),

  body('discountType')
    .optional()
    .isIn(Object.values(discountTypes)).withMessage('invalid discountType'),

  body('value')
    .optional()
    .isFloat({ min: 0 }).withMessage('value must be >= 0'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean'),

  body('status')
    .optional()
    .isIn(Object.values(discountStatuses)).withMessage('invalid status'),

  body('remark')
    .optional()
    .trim()
    .isString().withMessage('remark must be a string')
    .isLength({ max: 500 }).withMessage('remark must be at most 500 characters'),
];

export const discountIdParamValidator = [
  param('discountId')
    .isMongoId().withMessage('invalid discountId'),
];

export const listDiscountsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
  query('academicSessionId').optional().isMongoId().withMessage('invalid academicSessionId'),
  query('classId').optional().isMongoId().withMessage('invalid classId'),
  query('studentId').optional().isMongoId().withMessage('invalid studentId'),
  query('targetType').optional().isIn(Object.values(discountTargetTypes)).withMessage('invalid targetType'),
  query('discountType').optional().isIn(Object.values(discountTypes)).withMessage('invalid discountType'),
  query('status').optional().isIn(Object.values(discountStatuses)).withMessage('invalid status'),
  query('isActive').optional().isBoolean().withMessage('isActive must be boolean'),
];

export const applyDiscountValidator = [
  body('assignmentId')
    .notEmpty().withMessage('assignmentId is required')
    .isMongoId().withMessage('invalid assignmentId'),

  body('discountId')
    .notEmpty().withMessage('discountId is required')
    .isMongoId().withMessage('invalid discountId'),

  body('remarks')
    .optional()
    .isString().withMessage('remarks must be string'),
];
