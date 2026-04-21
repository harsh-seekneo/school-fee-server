import express from 'express';

import authController from '../controllers/auth.controller.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import { loginValidator } from '../validators/auth.validator.js';

const router = express.Router();

router.post('/login', loginValidator, validateMiddleware, authController.login);
router.post('/refresh-token', authController.refreshToken);
router.post('/logout', authController.logout);
router.get('/me', authMiddleware, authController.me);

export default router;