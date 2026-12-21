// Builds the Express app. No I/O happens here (no DB, no network): everything is injected,
// which is what lets the test-suite run the real HTTP stack against fakes.
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createApiRouter } from "./api/main.routes.js";
import { createChatController } from "./api/chat/controller/chat.controller.js";
import { createErrorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createLimiters } from "./middleware/rate-limit.js";

const silentLogger = { info() {}, warn() {}, error() {} };

export function createApp({ config, chatService, healthCheck, logger = silentLogger, requestLog = false }) {
  const app = express();

  app.disable("x-powered-by");
  if (config.trustProxy) {
    const asNumber = Number(config.trustProxy);
    app.set("trust proxy", Number.isInteger(asNumber) ? asNumber : config.trustProxy);
  }

  app.use(helmet());
  app.use(
    cors({
      // Same-origin tools (curl, server-to-server) send no Origin header and are allowed;
      // browsers are only allowed from the configured origins (CORS_ORIGIN).
      origin(origin, callback) {
        callback(null, !origin || config.corsOrigins.includes(origin));
      },
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type"],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: config.limits.jsonBodyLimit }));

  if (requestLog) {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on("finish", () => logger.info(`${req.method} ${req.originalUrl.split("?")[0]} ${res.statusCode} ${Date.now() - started}ms`));
      next();
    });
  }

  const { apiLimiter, chatLimiter } = createLimiters(config.limits);
  const chatController = createChatController({ chatService, config });
  app.use("/api", apiLimiter, createApiRouter({ chatController, chatLimiter, healthCheck }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
