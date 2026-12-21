// One error envelope for the whole API:  { success: false, message, code }
// `message` is always safe for end users. Internals (SQL text, provider JSON, stack
// traces) are logged on the server and never sent to the client.
import { AppError } from "../utils/app-error.js";

export const notFoundHandler = (req, res) => {
  res.status(404).json({ success: false, message: "That API route does not exist.", code: "NOT_FOUND" });
};

export function createErrorHandler(logger = console) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (res.headersSent) return next(err);

    // body-parser errors (malformed / too large JSON) carry an `type` and a 4xx status
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({ success: false, message: "The request body is not valid JSON.", code: "INVALID_JSON" });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ success: false, message: "The request is too large.", code: "PAYLOAD_TOO_LARGE" });
    }

    if (err instanceof AppError) {
      if (err.status >= 500) logger.error?.(`[error] ${err.code}: ${err.message}`, err.cause ?? "");
      else if (err.cause) logger.warn?.(`[warn] ${err.code}: ${err.cause?.message ?? err.cause}`);
      const body = { success: false, message: err.message, code: err.code };
      if (err.details && err.status < 500) body.details = err.details;
      return res.status(err.status).json(body);
    }

    logger.error?.("[error] unexpected:", err);
    return res.status(500).json({
      success: false,
      message: "Something went wrong on our side. Please try again.",
      code: "INTERNAL_ERROR",
    });
  };
}
