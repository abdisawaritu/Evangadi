// One error type for everything the API reports to clients.
// `message` is ALWAYS safe to show to an end user (never raw SQL / provider text);
// the original error (if any) is kept in `cause` for server-side logging only.
export class AppError extends Error {
  constructor(status, code, message, { cause, details } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) =>
  new AppError(400, "VALIDATION_ERROR", message, { details });

export const notFound = (message = "Not found.") => new AppError(404, "NOT_FOUND", message);

export const tooLarge = (message = "The request is too large.") =>
  new AppError(413, "PAYLOAD_TOO_LARGE", message);
