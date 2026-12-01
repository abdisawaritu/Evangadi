import express from "express";
import helmet from "helmet";
import { mainRouter } from "./api/routes.js";
import { corsMiddleware } from "./config/cors.js";
import { authenticateUser } from "./middleware/authentication.js";
import { errorHandler } from "./middleware/error-handler.js";

/**
 * The Express application, without a database check or a listening port.
 * @param {Record<string, string | undefined>} env read for the CORS settings
 */
export function createApp(env = process.env) {
  const app = express();

  // Security headers. The frontend is served from another origin and reads API
  // responses (including PDFs), so they must be allowed cross-origin.
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(corsMiddleware(env));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Health check
  app.get("/health", authenticateUser, (req, res) => {
    console.log(req.user);
    res.json({ status: "ok", timestamp: new Date() });
  });
  //  main router
  app.use("/api", mainRouter);

  app.use(errorHandler);

  return app;
}
