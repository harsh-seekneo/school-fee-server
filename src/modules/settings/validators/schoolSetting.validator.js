import { body } from 'express-validator';

export const upsertSchoolSettingValidator = [
  body('schoolName')
    .trim()
    .notEmpty().withMessage('schoolName is required')
    .isLength({ max: 200 }).withMessage('schoolName must be at most 200 characters'),

  body('schoolCode')
    .trim()
    .notEmpty().withMessage('schoolCode is required')
    .isLength({ max: 50 }).withMessage('schoolCode must be at most 50 characters'),

  body('logoUrl')
    .optional()
    .isString().withMessage('logoUrl must be string'),

  body('contactEmail')
    .optional()
    .isEmail().withMessage('contactEmail must be valid email'),

  body('contactPhone')
    .optional()
    .isString().withMessage('contactPhone must be string'),

  body('address')
    .optional()
    .isString().withMessage('address must be string'),

  body('currency')
    .optional()
    .isString().withMessage('currency must be string'),

  body('timezone')
    .optional()
    .isString().withMessage('timezone must be string'),

  body('receiptPrefix')
    .optional()
    .isString().withMessage('receiptPrefix must be string')
];