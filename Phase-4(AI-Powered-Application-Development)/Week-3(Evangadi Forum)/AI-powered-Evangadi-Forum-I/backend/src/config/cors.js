import cors from "cors";
import { ForbiddenError } from "../utils/errors/index.js";

/**
 * Origins from CORS_ORIGINS (comma-separated). In production the list is
 * required and may not contain "*".
 * @param {Record<string, string | undefined>} env
 * @returns {string[]} empty means "any origin" (development only)
 */
export function resolveAllowedOrigins(env = process.env) {
  const origins = (env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (
    env.NODE_ENV === "production" &&
    (origins.length === 0 || origins.includes("*"))
  ) {
    throw new Error(
      "CORS_ORIGINS must list the allowed frontend origins when NODE_ENV=production.",
    );
  }
  return origins;
}

/**
 * Refuse requests from browser origins that are not listed (403), then send the
 * CORS headers. Requests without an Origin header (Postman, curl, same-origin
 * page loads) are not affected.
 */
export function corsMiddleware(env = process.env) {
  const origins = resolveAllowedOrigins(env);
  const anyOrigin = origins.length === 0 || origins.includes("*");

  const originGuard = (req, res, next) => {
    const { origin } = req.headers;
    if (!anyOrigin && origin && !origins.includes(origin)) {
      next(new ForbiddenError("This origin is not allowed to use the API."));
      return;
    }
    next();
  };

  // Content-Disposition lets the frontend read the PDF filename from
  // GET /api/rag/documents/:id/file.
  return [
    originGuard,
    cors({
      origin: anyOrigin ? "*" : origins,
      exposedHeaders: ["Content-Disposition", "Retry-After"],
    }),
  ];
}
