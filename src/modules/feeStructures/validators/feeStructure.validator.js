import { body, param, query } from 'express-validator';
import {
  feeStructureApplicabilityTypes,
  feeStructureFrequencies,
  feeStructureStatuses
} from '../../../common/constants/enum.constants.js';


export const createFeeStructureValidator = [
  // ── applicabilityType ────────────────────────────────────────────────────
  body('applicabilityType')
    .notEmpty().withMessage('applicabilityType is required')
    .isIn(Object.values(feeStructureApplicabilityTypes))
    .withMessage('invalid applicabilityType'),

  // ── CLASS based ──────────────────────────────────────────────────────────
  body('classId')
    .if(body('applicabilityType').equals('CLASS'))
    .notEmpty().withMessage('classId is required for CLASS applicability')
    .isMongoId().withMessage('invalid classId'),

  body('classId')
    .optional({ nullable: true })
    .isMongoId().withMessage('invalid classId'),

  // ── STUDENT based — studentSelection object ──────────────────────────────

  // studentSelection required hai jab applicabilityType === STUDENT
  body('studentSelection')
    .if(body('applicabilityType').equals('STUDENT'))
    .notEmpty().withMessage('studentSelection is required for STUDENT applicability')
    .isObject().withMessage('studentSelection must be an object'),

  // mode — IDS ya FILTER
  body('studentSelection.mode')
    .if(body('applicabilityType').equals('STUDENT'))
    .notEmpty().withMessage('studentSelection.mode is required')
    .isIn(['IDS', 'FILTER']).withMessage('studentSelection.mode must be IDS or FILTER'),

  // IDS mode — studentIds array required
  body('studentSelection.studentIds')
    .if((value, { req }) =>
      req.body.applicabilityType === 'STUDENT' &&
      req.body.studentSelection?.mode === 'IDS'
    )
    .notEmpty().withMessage('studentSelection.studentIds is required for IDS mode')
    .isArray({ min: 1 }).withMessage('studentSelection.studentIds must be a non-empty array'),

  body('studentSelection.studentIds.*')
    .if((value, { req }) =>
      req.body.applicabilityType === 'STUDENT' &&
      req.body.studentSelection?.mode === 'IDS'
    )
    .isMongoId().withMessage('invalid studentId in studentSelection.studentIds'),

  // FILTER mode — filters object required
  body('studentSelection.filters')
    .if((value, { req }) =>
      req.body.applicabilityType === 'STUDENT' &&
      req.body.studentSelection?.mode === 'FILTER'
    )
    .notEmpty().withMessage('studentSelection.filters is required for FILTER mode')
    .isObject().withMessage('studentSelection.filters must be an object'),

  // filters fields — sab optional strings
  body('studentSelection.filters.search')
    .optional({ nullable: true })
    .isString().withMessage('filters.search must be a string'),

  body('studentSelection.filters.classId')
    .optional({ nullable: true })
    .isString().withMessage('filters.classId must be a string'),

  body('studentSelection.filters.transport')
    .optional({ nullable: true })
    .isString().withMessage('filters.transport must be a string'),

  body('studentSelection.filters.gender')
    .optional({ nullable: true })
    .isString().withMessage('filters.gender must be a string'),

  body('studentSelection.filters.batch')
    .optional({ nullable: true })
    .isString().withMessage('filters.batch must be a string'),

  body('studentSelection.filters.admissionYear')
    .optional({ nullable: true })
    .isString().withMessage('filters.admissionYear must be a string'),

  // excludedStudentIds — optional array of MongoIds
  body('studentSelection.excludedStudentIds')
    .optional({ nullable: true })
    .isArray().withMessage('studentSelection.excludedStudentIds must be an array'),

  body('studentSelection.excludedStudentIds.*')
    .optional()
    .isMongoId().withMessage('invalid id in studentSelection.excludedStudentIds'),

  // selectedCount — optional info field (just for logging/reference)
  body('studentSelection.selectedCount')
    .optional({ nullable: true })
    .isInt({ min: 1 }).withMessage('studentSelection.selectedCount must be >= 1'),

  // ── frequency ────────────────────────────────────────────────────────────
  body('frequency')
    .notEmpty().withMessage('frequency is required')
    .isIn(Object.values(feeStructureFrequencies))
    .withMessage('invalid frequency'),

  // ── installment ──────────────────────────────────────────────────────────
  body('installmentAllowed')
    .optional()
    .isBoolean().withMessage('installmentAllowed must be boolean'),

  body('installmentCount')
    .optional()
    .isInt({ min: 1 }).withMessage('installmentCount must be >= 1'),

  // ── dueDate ──────────────────────────────────────────────────────────────
  body('dueDate')
    .optional({ nullable: true })
    .isISO8601().withMessage('dueDate must be a valid ISO date'),

  // ── status ───────────────────────────────────────────────────────────────
  body('status')
    .optional()
    .isIn(Object.values(feeStructureStatuses))
    .withMessage('invalid status'),

  // ── notes ────────────────────────────────────────────────────────────────
  body('notes')
    .optional()
    .isString().withMessage('notes must be string'),

  // ── components ───────────────────────────────────────────────────────────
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
    .isBoolean().withMessage('isOptional must be boolean'),
];


// ── updateFeeStructureValidator — UNTOUCHED ──────────────────────────────────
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

  body('studentSelection')
    .optional({ nullable: true })
    .isObject().withMessage('studentSelection must be an object'),

  body('studentSelection.mode')
    .optional()
    .isIn(['IDS', 'FILTER']).withMessage('studentSelection.mode must be IDS or FILTER'),

  body('studentSelection.studentIds')
    .if((value, { req }) => req.body.studentSelection?.mode === 'IDS')
    .notEmpty().withMessage('studentSelection.studentIds is required for IDS mode')
    .isArray({ min: 1 }).withMessage('studentSelection.studentIds must be a non-empty array'),

  body('studentSelection.studentIds.*')
    .if((value, { req }) => req.body.studentSelection?.mode === 'IDS')
    .isMongoId().withMessage('invalid studentId in studentSelection.studentIds'),

  body('studentSelection.filters')
    .if((value, { req }) => req.body.studentSelection?.mode === 'FILTER')
    .notEmpty().withMessage('studentSelection.filters is required for FILTER mode')
    .isObject().withMessage('studentSelection.filters must be an object'),

  body('studentSelection.filters.search')
    .optional({ nullable: true })
    .isString().withMessage('filters.search must be a string'),

  body('studentSelection.filters.classId')
    .optional({ nullable: true })
    .isString().withMessage('filters.classId must be a string'),

  body('studentSelection.filters.transport')
    .optional({ nullable: true })
    .isString().withMessage('filters.transport must be a string'),

  body('studentSelection.filters.gender')
    .optional({ nullable: true })
    .isString().withMessage('filters.gender must be a string'),

  body('studentSelection.filters.batch')
    .optional({ nullable: true })
    .isString().withMessage('filters.batch must be a string'),

  body('studentSelection.filters.admissionYear')
    .optional({ nullable: true })
    .isString().withMessage('filters.admissionYear must be a string'),

  body('studentSelection.excludedStudentIds')
    .optional({ nullable: true })
    .isArray().withMessage('studentSelection.excludedStudentIds must be an array'),

  body('studentSelection.excludedStudentIds.*')
    .optional()
    .isMongoId().withMessage('invalid id in studentSelection.excludedStudentIds'),

  body('studentSelection.selectedCount')
    .optional({ nullable: true })
    .isInt({ min: 1 }).withMessage('studentSelection.selectedCount must be >= 1'),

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
    .isBoolean().withMessage('isOptional must be boolean'),
];


// ── feeStructureIdParamValidator — UNTOUCHED ─────────────────────────────────
export const feeStructureIdParamValidator = [
  param('feeStructureId')
    .isMongoId().withMessage('invalid feeStructureId'),
];


// ── listFeeStructuresValidator — UNTOUCHED ───────────────────────────────────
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
    .isIn(Object.values(feeStructureStatuses)).withMessage('invalid status'),
];
