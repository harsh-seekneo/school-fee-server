import { body, param, query } from 'express-validator';
import {
  discountTargetTypes,
  discountScopeTypes,
  discountTypes,
  discountStatuses
} from '../../../common/constants/enum.constants.js';

export const createDiscountValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('name is required')
    .isLength({ max: 150 }).withMessage('name must be at most 150 characters'),

  body('code')
    .trim()
    .notEmpty().withMessage('code is required')
    .isLength({ max: 50 }).withMessage('code must be at most 50 characters'),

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

  body('scopeType')
    .notEmpty().withMessage('scopeType is required')
    .isIn(Object.values(discountScopeTypes)).withMessage('invalid scopeType'),

  body('feeComponentId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid feeComponentId'),

  body('discountType')
    .notEmpty().withMessage('discountType is required')
    .isIn(Object.values(discountTypes)).withMessage('invalid discountType'),

  body('value')
    .notEmpty().withMessage('value is required')
    .isFloat({ min: 0 }).withMessage('value must be >= 0'),

  body('maxDiscountAmount')
    .optional({ nullable: true })
    .isFloat({ min: 0 }).withMessage('maxDiscountAmount must be >= 0'),

  body('priority')
    .optional()
    .isInt({ min: 1 }).withMessage('priority must be >= 1'),

  body('startDate')
    .notEmpty().withMessage('startDate is required')
    .isISO8601().withMessage('startDate must be a valid ISO date'),

  body('endDate')
    .notEmpty().withMessage('endDate is required')
    .isISO8601().withMessage('endDate must be a valid ISO date'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean'),

  body('status')
    .optional()
    .isIn(Object.values(discountStatuses)).withMessage('invalid status')
];

export const updateDiscountValidator = [
  param('discountId')
    .isMongoId().withMessage('invalid discountId'),

  body('name')
    .optional()
    .trim()
    .isLength({ max: 150 }).withMessage('name must be at most 150 characters'),

  body('code')
    .optional()
    .trim()
    .isLength({ max: 50 }).withMessage('code must be at most 50 characters'),

  body('academicSessionId')
    .optional()
    .isMongoId().withMessage('invalid academicSessionId'),

  body('targetType')
    .optional()
    .isIn(Object.values(discountTargetTypes)).withMessage('invalid targetType'),

  body('classId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid classId'),

  body('studentId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid studentId'),

  body('scopeType')
    .optional()
    .isIn(Object.values(discountScopeTypes)).withMessage('invalid scopeType'),

  body('feeComponentId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid feeComponentId'),

  body('discountType')
    .optional()
    .isIn(Object.values(discountTypes)).withMessage('invalid discountType'),

  body('value')
    .optional()
    .isFloat({ min: 0 }).withMessage('value must be >= 0'),

  body('maxDiscountAmount')
    .optional({ nullable: true })
    .isFloat({ min: 0 }).withMessage('maxDiscountAmount must be >= 0'),

  body('priority')
    .optional()
    .isInt({ min: 1 }).withMessage('priority must be >= 1'),

  body('startDate')
    .optional()
    .isISO8601().withMessage('startDate must be a valid ISO date'),

  body('endDate')
    .optional()
    .isISO8601().withMessage('endDate must be a valid ISO date'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean'),

  body('status')
    .optional()
    .isIn(Object.values(discountStatuses)).withMessage('invalid status')
];

export const discountIdParamValidator = [
  param('discountId')
    .isMongoId().withMessage('invalid discountId')
];

export const listDiscountsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
  query('academicSessionId').optional().isMongoId().withMessage('invalid academicSessionId'),
  query('classId').optional().isMongoId().withMessage('invalid classId'),
  query('studentId').optional().isMongoId().withMessage('invalid studentId'),
  query('feeComponentId').optional().isMongoId().withMessage('invalid feeComponentId'),
  query('targetType').optional().isIn(Object.values(discountTargetTypes)).withMessage('invalid targetType'),
  query('scopeType').optional().isIn(Object.values(discountScopeTypes)).withMessage('invalid scopeType'),
  query('discountType').optional().isIn(Object.values(discountTypes)).withMessage('invalid discountType'),
  query('status').optional().isIn(Object.values(discountStatuses)).withMessage('invalid status'),
  query('isActive').optional().isBoolean().withMessage('isActive must be boolean')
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
    .isString().withMessage('remarks must be string')
];