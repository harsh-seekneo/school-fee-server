import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';

import userRoutes from "./modules/users/routes/user.routes.js";
import env from './config/env.js';
import routes from './routes/index.js';
import { apiLimiter, authLimiter } from './common/middlewares/rateLimit.middleware.js';
import requestContextMiddleware from './common/middlewares/requestContext.middleware.js';
import notFoundMiddleware from './common/middlewares/notFound.middleware.js';
import errorMiddleware from './common/middlewares/error.middleware.js';

const app = express();

app.disable('x-powered-by');

// ==========================
// ✅ CORS (CRITICAL - FIXED)
// ==========================
app.use(
  cors({
    origin: (origin, callback) => {
      const allowed = ["http://localhost:5173"];

      // allow Postman / mobile apps (no origin)
      if (!origin || allowed.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true, // 🔥 REQUIRED for cookies
  })
);

// ==========================
// 🔒 SECURITY + UTIL
// ==========================
app.use(helmet());
app.use(compression());
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(cookieParser());

// ==========================
// 📦 BODY PARSING
// ==========================
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// ==========================
// 🔁 REQUEST CONTEXT
// ==========================
app.use(requestContextMiddleware);

// ==========================
// ❤️ HEALTH CHECK
// ==========================
app.get('/health', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString()
  });
});

// ==========================
// 🚦 RATE LIMITING
// ==========================
app.use(apiLimiter);
app.use(`${env.apiPrefix}/auth`, authLimiter);

// ==========================
// 🚀 ROUTES
// ==========================
app.use(env.apiPrefix, routes);
app.use(`${env.apiPrefix}/users`, userRoutes);

// ==========================
// ❌ ERROR HANDLING
// ==========================
app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app; 