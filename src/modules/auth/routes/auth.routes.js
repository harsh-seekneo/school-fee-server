import express from 'express';

import authController from '../controllers/auth.controller.js';
import validateMiddleware from '../../../common/middlewares/validate.middleware.js';
import authMiddleware from '../../../common/middlewares/auth.middleware.js';
import { loginValidator } from '../validators/auth.validator.js';

const router = express.Router();

// ==========================
// 🔐 AUTH ROUTES
// ==========================

// LOGIN
router.post(
  '/login',
  loginValidator,
  validateMiddleware,
  authController.login
);

// ==========================
// 🔄 REFRESH TOKEN (FIXED)
// ==========================
// ⚠️ IMPORTANT: frontend expects /auth/refresh

router.post("/refresh-token", authController.refreshToken)
// LOGOUT
router.post('/logout', authController.logout);

// CURRENT USER
router.get('/me', authMiddleware, authController.me);

export default router;