import { body, param, query } from 'express-validator';

export const createClassValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('name is required')
    .isLength({ max: 80 }).withMessage('name must be at most 80 characters'),

  body('section')
    .trim()
    .notEmpty().withMessage('section is required')
    .isLength({ max: 20 }).withMessage('section must be at most 20 characters'),

  body('displayOrder')
    .optional()
    .isInt({ min: 0 }).withMessage('displayOrder must be >= 0'),

  body('academicSessionId')
    .notEmpty().withMessage('academicSessionId is required')
    .isMongoId().withMessage('invalid academicSessionId'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const updateClassValidator = [
  param('classId')
    .isMongoId().withMessage('invalid classId'),

  body('name')
    .optional()
    .trim()
    .isLength({ max: 80 }).withMessage('name must be at most 80 characters'),

  body('section')
    .optional()
    .trim()
    .isLength({ max: 20 }).withMessage('section must be at most 20 characters'),

  body('displayOrder')
    .optional()
    .isInt({ min: 0 }).withMessage('displayOrder must be >= 0'),

  body('academicSessionId')
    .optional()
    .isMongoId().withMessage('invalid academicSessionId'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be boolean')
];

export const classIdParamValidator = [
  param('classId')
    .isMongoId().withMessage('invalid classId')
];

export const listClassesValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1 to 100'),
  query('academicSessionId').optional().isMongoId().withMessage('invalid academicSessionId'),
  query('isActive').optional().isBoolean().withMessage('isActive must be boolean')
];

// params validator (classId + sectionId)
export const sectionParamsValidator = [
  param('classId').isMongoId(),
  param('sectionId').isMongoId()
];

// create section
export const createSectionValidator = [
  body('name').trim().notEmpty().isLength({ max: 20 }),
  body('displayOrder').optional().isInt({ min: 0 }),
  body('isActive').optional().isBoolean()
];

// update section
export const updateSectionValidator = [
  body('name').optional().trim().isLength({ max: 20 }),
  body('displayOrder').optional().isInt({ min: 0 }),
  body('isActive').optional().isBoolean()
];