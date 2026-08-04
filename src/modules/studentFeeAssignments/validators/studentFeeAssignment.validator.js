import { body, param, query } from 'express-validator';
import {
  assignmentStatuses,
  studentFeeAssignmentSources
} from '../../../common/constants/enum.constants.js';

export const assignFeeStructureToStudentValidator = [
  body('feeStructureId')
    .notEmpty().withMessage('feeStructureId is required')
    .isMongoId().withMessage('invalid feeStructureId'),

  body('studentId')
    .notEmpty().withMessage('studentId is required')
    .isMongoId().withMessage('invalid studentId'),

  body('dueDate')
    .optional({ nullable: true })
    .isISO8601().withMessage('dueDate must be a valid ISO date')
];

export const assignFeeStructureToClassValidator = [
  body('feeStructureId')
    .notEmpty().withMessage('feeStructureId is required')
    .isMongoId().withMessage('invalid feeStructureId'),

  body('classId')
    .notEmpty().withMessage('classId is required')
    .isMongoId().withMessage('invalid classId'),

  body('dueDate')
    .optional({ nullable: true })
    .isISO8601().withMessage('dueDate must be a valid ISO date')
];

export const studentFeeAssignmentIdParamValidator = [
  param('assignmentId')
    .isMongoId().withMessage('invalid assignmentId')
];

export const listStudentFeeAssignmentsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
  query('academicSessionId').optional().isMongoId().withMessage('invalid academicSessionId'),
  query('studentId').optional().isMongoId().withMessage('invalid studentId'),
  query('classId').optional().isMongoId().withMessage('invalid classId'),
  query('feeStructureId').optional().isMongoId().withMessage('invalid feeStructureId'),
  query('status')
    .optional()
    .custom((value) => {
      const statuses = Array.isArray(value) ? value : String(value).split(',');
      return statuses
        .map((status) => status.trim())
        .filter(Boolean)
        .every((status) => Object.values(assignmentStatuses).includes(status));
    })
    .withMessage('invalid status'),
  query('assignmentSource')
    .optional()
    .isIn(Object.values(studentFeeAssignmentSources)).withMessage('invalid assignmentSource')
];
