import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import path from "path";

import env from "./config/env.js";
import routes from "./routes/index.js";

import { apiLimiter, authLimiter } from "./common/middlewares/rateLimit.middleware.js";
import requestContextMiddleware from "./common/middlewares/requestContext.middleware.js";
import notFoundMiddleware from "./common/middlewares/notFound.middleware.js";
import errorMiddleware from "./common/middlewares/error.middleware.js";

const app = express();

app.disable("x-powered-by");

// ==========================
// SECURITY / CORE MIDDLEWARE (FIRST)
// ==========================
app.use(
  cors({
    origin: (origin, callback) => {
      const allowedOrigins = ["http://localhost:5173"];

      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);

app.use(helmet());
app.use(compression());
app.use(morgan(env.nodeEnv === "production" ? "combined" : "dev"));
app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// ==========================
// REQUEST CONTEXT (MUST BE BEFORE ROUTES)
// ==========================
app.use(requestContextMiddleware);

// ==========================
// RATE LIMITING (BEFORE ROUTES)
// ==========================
app.use(apiLimiter);
app.use(`${env.apiPrefix}/auth`, authLimiter);

// ==========================
// ROUTES (MUST BE AFTER ALL MIDDLEWARE)
// ==========================
app.use(env.apiPrefix, routes);

// ==========================
// HEALTH CHECK
// ==========================
app.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "Server is healthy",
    timestamp: new Date().toISOString(),
  });
});

// ==========================
// STATIC FILES
// ==========================
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// ==========================
// ERROR HANDLING (LAST)
// ==========================
app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;