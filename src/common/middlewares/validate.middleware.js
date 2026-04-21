import { validationResult } from 'express-validator';
import { StatusCodes } from 'http-status-codes';
import AppError from '../errors/app.error.js';

function validateMiddleware(req, res, next) {
  const errors = validationResult(req);

  if (errors.isEmpty()) {
    return next();
  }

  return next(
    new AppError('Validation failed', StatusCodes.BAD_REQUEST, errors.array())
  );
}

export default validateMiddleware;