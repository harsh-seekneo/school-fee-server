import { body, param, query } from 'express-validator';
import { academicSessionStatuses } from '../../../common/constants/enum.constants.js';

export const createAcademicSessionValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('name is required')
    .isLength({ max: 120 }).withMessage('name must be at most 120 characters'),

  body('code')
    .trim()
    .notEmpty().withMessage('code is required')
    .isLength({ max: 30 }).withMessage('code must be at most 30 characters'),

  body('startDate')
    .notEmpty().withMessage('startDate is required')
    .isISO8601().withMessage('startDate must be a valid ISO date'),

  body('endDate')
    .notEmpty().withMessage('endDate is required')
    .isISO8601().withMessage('endDate must be a valid ISO date'),

  body('isCurrent')
    .optional()
    .isBoolean().withMessage('isCurrent must be boolean'),

  body('status')
    .optional()
    .isIn(Object.values(academicSessionStatuses)).withMessage('invalid status')
];

export const updateAcademicSessionValidator = [
  param('academicSessionId')
    .isMongoId().withMessage('invalid academicSessionId'),

  body('name')
    .optional()
    .trim()
    .isLength({ max: 120 }).withMessage('name must be at most 120 characters'),

  body('code')
    .optional()
    .trim()
    .isLength({ max: 30 }).withMessage('code must be at most 30 characters'),

  body('startDate')
    .optional()
    .isISO8601().withMessage('startDate must be a valid ISO date'),

  body('endDate')
    .optional()
    .isISO8601().withMessage('endDate must be a valid ISO date'),

  body('isCurrent')
    .optional()
    .isBoolean().withMessage('isCurrent must be boolean'),

  body('status')
    .optional()
    .isIn(Object.values(academicSessionStatuses)).withMessage('invalid status')
];

export const academicSessionIdParamValidator = [
  param('academicSessionId')
    .isMongoId().withMessage('invalid academicSessionId')
];

export const listAcademicSessionsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
  query('isCurrent').optional().isBoolean().withMessage('isCurrent must be boolean'),
  query('status').optional().isIn(Object.values(academicSessionStatuses)).withMessage('invalid status')
];