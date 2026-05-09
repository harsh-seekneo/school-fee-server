import { query } from 'express-validator';
import { assignmentStatuses } from '../../../common/constants/enum.constants.js';

export const reportFilterValidator = [
  query('academicSessionId').optional().isMongoId().withMessage('invalid academicSessionId'),
  query('classId').optional().isMongoId().withMessage('invalid classId'),
  query('studentId').optional().isMongoId().withMessage('invalid studentId'),
  query('fromDate').optional().isISO8601().withMessage('fromDate must be valid ISO date'),
  query('toDate').optional().isISO8601().withMessage('toDate must be valid ISO date'),
  query('status').optional().isIn(Object.values(assignmentStatuses)).withMessage('invalid status'),
  query('studentName')
  .optional()
  .isString()
  .trim()
  .isLength({ max: 100 })
  .withMessage('studentName must be a string under 100 characters'),
  query('period')
    .optional()
    .isIn(['today', 'thisMonth', 'custom'])
    .withMessage('period must be today, thisMonth or custom'),
  query('chartView')
    .optional()
    .isIn(['monthly', 'weekly'])
    .withMessage('chartView must be monthly or weekly'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
  query('reminderDays')
    .optional()
    .isInt({ min: 1, max: 365 })
    .withMessage('reminderDays must be between 1 and 365')
];
