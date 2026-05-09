import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';

export const SCHOOL_LOGO_UPLOAD_DIR = path.join(
  process.cwd(),
  'public',
  'uploads',
  'school-logo'
);

const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

fs.mkdirSync(SCHOOL_LOGO_UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, SCHOOL_LOGO_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase() || '.png';
    cb(null, `school-logo-${Date.now()}${extension}`);
  }
});

export const schoolLogoUpload = multer({
  storage,
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      cb(
        new AppError(
          'Only JPG, PNG, WEBP, and GIF images are allowed',
          StatusCodes.BAD_REQUEST
        )
      );
      return;
    }

    cb(null, true);
  }
});
