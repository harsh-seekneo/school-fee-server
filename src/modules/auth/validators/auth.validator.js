import { body } from 'express-validator';

export const loginValidator = [
  body('email')
    .trim()
    .notEmpty().withMessage('email is required')
    .isEmail().withMessage('invalid email')
    .normalizeEmail(),

  body('password')
    .trim()
    .notEmpty().withMessage('password is required')
    .isLength({ min: 8, max: 64 }).withMessage('password must be 8 to 64 characters')
];

