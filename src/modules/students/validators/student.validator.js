import { body, param, query } from 'express-validator';
import {
  studentGenders,
  studentProfileStatuses
} from '../../../common/constants/enum.constants.js';

export const createStudentValidator = [
  body('studentId')
    .optional()
    .trim()
    .isString().withMessage('studentId must be string'),

 

  body('fullName')
    .trim()
    .notEmpty().withMessage('fullName is required')
    .isLength({ max: 150 }).withMessage('fullName must be at most 150 characters'),

  body('gender')
    .optional()
    .isIn(Object.values(studentGenders)).withMessage('invalid gender'),

  body('dateOfBirth')
    .optional({ nullable: true })
    .isISO8601().withMessage('dateOfBirth must be a valid ISO date'),

  body('admissionDate')
    .notEmpty().withMessage('admissionDate is required')
    .isISO8601().withMessage('admissionDate must be a valid ISO date'),

  body('academicSessionId')
    .notEmpty().withMessage('academicSessionId is required')
    .isMongoId().withMessage('invalid academicSessionId'),

  body('classId')
    .notEmpty().withMessage('classId is required')
    .isMongoId().withMessage('invalid classId'),



  body('transportOpted')
    .optional()
    .isBoolean().withMessage('transportOpted must be boolean'),

  body('lastYearBalance')
    .optional()
    .isFloat({ min: 0 }).withMessage('lastYearBalance must be >= 0'),

  body('profileStatus')
    .optional()
    .isIn(Object.values(studentProfileStatuses)).withMessage('invalid profileStatus'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const updateStudentValidator = [
  param('studentId')
    .isMongoId().withMessage('invalid studentId'),

  body('fullName')
    .optional()
    .trim()
    .isLength({ max: 150 }).withMessage('fullName must be at most 150 characters'),

  body('gender')
    .optional()
    .isIn(Object.values(studentGenders)).withMessage('invalid gender'),

  body('dateOfBirth')
    .optional({ nullable: true })
    .isISO8601().withMessage('dateOfBirth must be a valid ISO date'),

  body('admissionDate')
    .optional()
    .isISO8601().withMessage('admissionDate must be a valid ISO date'),

  body('academicSessionId')
    .optional()
    .isMongoId().withMessage('invalid academicSessionId'),

  body('classId')
    .optional()
    .isMongoId().withMessage('invalid classId'),

 

  body('transportOpted')
    .optional()
    .isBoolean().withMessage('transportOpted must be boolean'),

  body('lastYearBalance')
    .optional()
    .isFloat({ min: 0 }).withMessage('lastYearBalance must be >= 0'),

  body('profileStatus')
    .optional()
    .isIn(Object.values(studentProfileStatuses)).withMessage('invalid profileStatus'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const studentIdParamValidator = [
  param('studentId')
    .isMongoId().withMessage('invalid studentId')
];

export const listStudentsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
  query('academicSessionId').optional().isMongoId().withMessage('invalid academicSessionId'),
  query('classId').optional().isMongoId().withMessage('invalid classId'),
  query('feeComponentId')
  .optional()
  .isMongoId()
  .withMessage('Invalid feeComponentId'),
  query('transportOpted').optional().isBoolean().withMessage('transportOpted must be boolean'),
  query('isActive').optional().isBoolean().withMessage('isActive must be boolean'),
  query('profileStatus').optional().isIn(Object.values(studentProfileStatuses)).withMessage('invalid profileStatus')
];

export function normalizeFeeStatusFilter(value) {
  const allowedStatuses = ['PAID', 'PARTIAL', 'PENDING', 'OVERDUE']
  return allowedStatuses.includes(value) ? value : ''
}
