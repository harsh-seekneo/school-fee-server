import { body, param, query } from 'express-validator';
import {
  feeStructureApplicabilityTypes,
  feeStructureFrequencies,
  feeStructureStatuses
} from '../../../common/constants/enum.constants.js';

export const createFeeStructureValidator = [
  body('applicabilityType')
    .notEmpty().withMessage('applicabilityType is required')
    .isIn(Object.values(feeStructureApplicabilityTypes))
    .withMessage('invalid applicabilityType'),

  // ✅ CLASS BASED
  body('classId')
    .if(body('applicabilityType').equals('CLASS'))
    .notEmpty().withMessage('classId is required for CLASS applicability')
    .isMongoId().withMessage('invalid classId'),

  // optional otherwise
  body('classId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid classId'),

  // ✅ STUDENT BASED (NEW FIELD)
  body('studentIds')
    .if(body('applicabilityType').equals('STUDENT'))
    .notEmpty().withMessage('studentIds is required for STUDENT applicability')
    .isArray({ min: 1 }).withMessage('studentIds must be a non-empty array'),

  body('studentIds.*')
    .if(body('applicabilityType').equals('STUDENT'))
    .isMongoId().withMessage('invalid studentId in studentIds'),

  // optional otherwise
  body('studentIds')
    .optional({ nullable: true })
    .isArray().withMessage('studentIds must be array'),

  // ❌ REMOVE OLD FIELD COMPLETELY
  // body('studentId') ❌

  body('frequency')
    .notEmpty().withMessage('frequency is required')
    .isIn(Object.values(feeStructureFrequencies))
    .withMessage('invalid frequency'),

  body('installmentAllowed')
    .optional()
    .isBoolean().withMessage('installmentAllowed must be boolean'),

  body('installmentCount')
    .optional()
    .isInt({ min: 1 }).withMessage('installmentCount must be >= 1'),

  body('dueDate')
    .optional({ nullable: true })
    .isISO8601().withMessage('dueDate must be a valid ISO date'),

  body('status')
    .optional()
    .isIn(Object.values(feeStructureStatuses))
    .withMessage('invalid status'),

  body('notes')
    .optional()
    .isString().withMessage('notes must be string'),

  body('components')
    .isArray({ min: 1 }).withMessage('components must be a non-empty array'),

  body('components.*.feeComponentId')
    .notEmpty().withMessage('feeComponentId is required')
    .isMongoId().withMessage('invalid feeComponentId'),

  body('components.*.amount')
    .notEmpty().withMessage('amount is required')
    .isFloat({ min: 0 }).withMessage('amount must be >= 0'),

  body('components.*.displayOrder')
    .optional()
    .isInt({ min: 0 }).withMessage('displayOrder must be >= 0'),

  body('components.*.isOptional')
    .optional()
    .isBoolean().withMessage('isOptional must be boolean')
];

export const updateFeeStructureValidator = [
  param('feeStructureId')
    .isMongoId().withMessage('invalid feeStructureId'),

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

  body('applicabilityType')
    .optional()
    .isIn(Object.values(feeStructureApplicabilityTypes)).withMessage('invalid applicabilityType'),

  body('classId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid classId'),

  body('studentIds')
    .optional({ nullable: true })
    .isArray().withMessage('studentIds must be array'),

  body('frequency')
    .optional()
    .isIn(Object.values(feeStructureFrequencies)).withMessage('invalid frequency'),

  body('installmentAllowed')
    .optional()
    .isBoolean().withMessage('installmentAllowed must be boolean'),

  body('installmentCount')
    .optional()
    .isInt({ min: 1 }).withMessage('installmentCount must be >= 1'),

  body('dueDate')
    .optional({ nullable: true })
    .isISO8601().withMessage('dueDate must be a valid ISO date'),

  body('status')
    .optional()
    .isIn(Object.values(feeStructureStatuses)).withMessage('invalid status'),

  body('notes')
    .optional()
    .isString().withMessage('notes must be string'),

  body('components')
    .optional()
    .isArray({ min: 1 }).withMessage('components must be a non-empty array'),

  body('components.*.feeComponentId')
    .optional()
    .isMongoId().withMessage('invalid feeComponentId'),

  body('components.*.amount')
    .optional()
    .isFloat({ min: 0 }).withMessage('amount must be >= 0'),

  body('components.*.displayOrder')
    .optional()
    .isInt({ min: 0 }).withMessage('displayOrder must be >= 0'),

  body('components.*.isOptional')
    .optional()
    .isBoolean().withMessage('isOptional must be boolean')
];

export const feeStructureIdParamValidator = [
  param('feeStructureId')
    .isMongoId().withMessage('invalid feeStructureId')
];

export const listFeeStructuresValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
  query('academicSessionId').optional().isMongoId().withMessage('invalid academicSessionId'),
  query('classId').optional().isMongoId().withMessage('invalid classId'),
  query('studentId').optional().isMongoId().withMessage('invalid studentId'),
  query('applicabilityType')
    .optional()
    .isIn(Object.values(feeStructureApplicabilityTypes)).withMessage('invalid applicabilityType'),
  query('frequency')
    .optional()
    .isIn(Object.values(feeStructureFrequencies)).withMessage('invalid frequency'),
  query('status')
    .optional()
    .isIn(Object.values(feeStructureStatuses)).withMessage('invalid status')
];