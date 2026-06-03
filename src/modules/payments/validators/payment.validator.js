import { body, param, query } from 'express-validator';
import {
  paymentModes,
  paymentAllocationHeads,
  paymentStatuses
} from '../../../common/constants/enum.constants.js';

export const createPaymentValidator = [
  body('studentId')
    .notEmpty().withMessage('studentId is required')
    .isMongoId().withMessage('invalid studentId'),

  body('paymentDate')
    .notEmpty().withMessage('paymentDate is required')
    .isISO8601().withMessage('paymentDate must be valid ISO date'),

  body('paymentMode')
    .notEmpty().withMessage('paymentMode is required')
    .isIn(Object.values(paymentModes)).withMessage('invalid paymentMode'),

  body('transactionId')
    .optional()
    .isString().withMessage('transactionId must be string'),

  body('referenceNumber')
    .optional()
    .isString().withMessage('referenceNumber must be string'),

  body('amountReceived')
    .exists({ values: 'null' }).withMessage('amountReceived is required')
    .isFloat({ min: 0 }).withMessage('amountReceived must be greater than or equal to 0'),

  body('assignmentId')
    .optional()
    .isMongoId().withMessage('invalid assignmentId'),

  body('discountAmount')
    .optional()
    .isFloat({ min: 0 }).withMessage('discountAmount must be greater than or equal to 0'),

  body('discountType')
    .optional()
    .isIn(['FLAT', 'PERCENTAGE']).withMessage('invalid discountType'),

  body('discountValue')
    .optional()
    .isFloat({ min: 0 }).withMessage('discountValue must be greater than or equal to 0'),

  body('notes')
    .optional()
    .isString().withMessage('notes must be string'),

  body('allocations')
    .optional()
    .isArray({ min: 1 }).withMessage('allocations must be a non-empty array'),

  body('allocations.*.assignmentId')
    .optional()
    .isMongoId().withMessage('invalid assignmentId'),

  body('allocations.*.assignmentComponentId')
    .optional()
    .isMongoId().withMessage('invalid assignmentComponentId'),

  body('allocations.*.allocationHead')
    .optional()
    .isIn(Object.values(paymentAllocationHeads)).withMessage('invalid allocationHead'),

  body('allocations.*.allocatedAmount')
    .optional()
    .isFloat({ min: 0.01 }).withMessage('allocatedAmount must be greater than 0'),
];

export const paymentIdParamValidator = [
  param('paymentTransactionId')
    .isMongoId().withMessage('invalid paymentTransactionId'),
];

export const reversePaymentValidator = [
  param('paymentTransactionId')
    .isMongoId().withMessage('invalid paymentTransactionId'),

  body('reason')
    .trim()
    .notEmpty().withMessage('reason is required to reverse a payment')
    .isLength({ min: 5, max: 500 }).withMessage('reason must be 5 to 500 characters'),
];

export const listPaymentsValidator = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('page must be >= 1'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),

  query('studentId')
    .optional()
    .isMongoId().withMessage('invalid studentId'),

  query('classId')
    .optional()
    .isMongoId().withMessage('invalid classId'),

  query('academicSessionId')
    .optional()
    .isMongoId().withMessage('invalid academicSessionId'),

  query('paymentStatus')
    .optional()
    .isIn(Object.values(paymentStatuses)).withMessage('invalid paymentStatus'),

  // ✅ Added — enables "Collections Today" filter
  query('paymentDate')
    .optional()
    .isISO8601().withMessage('paymentDate must be a valid ISO date (YYYY-MM-DD)'),
];
