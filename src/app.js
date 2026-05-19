import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import path from 'path';

import env from './config/env.js';
import routes from './routes/index.js';
import { apiLimiter, authLimiter } from './common/middlewares/rateLimit.middleware.js';
import requestContextMiddleware from './common/middlewares/requestContext.middleware.js';
import notFoundMiddleware from './common/middlewares/notFound.middleware.js';
import errorMiddleware from './common/middlewares/error.middleware.js';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: env.corsOrigin.split(',').map((item) => item.trim()),
    credentials: true
  })
);

console.log('CORS allowed origins:', env.corsOrigin.split(',').map((item) => item.trim()));
app.use(compression());
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(cookieParser());
app.use('/uploads', express.static(path.join(process.cwd(), 'public', 'uploads')));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestContextMiddleware);

app.get('/health', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString()
  });
});

app.use(apiLimiter);
app.use(`${env.apiPrefix}/auth`, authLimiter);

app.use(env.apiPrefix, routes);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
