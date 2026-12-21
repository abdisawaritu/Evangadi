import { rateLimit } from "express-rate-limit";

const limitedResponse = (message) => (req, res) =>
  res.status(429).json({ success: false, message, code: "RATE_LIMITED" });

/** Generous limiter for every API call, plus a stricter one for the endpoint that spends AI quota. */
export function createLimiters({ apiPerMinute, chatPerMinute }) {
  const common = { windowMs: 60_000, standardHeaders: "draft-7", legacyHeaders: false };
  return {
    apiLimiter: rateLimit({
      ...common,
      limit: apiPerMinute,
      handler: limitedResponse("Too many requests. Please slow down and try again in a minute."),
    }),
    chatLimiter: rateLimit({
      ...common,
      limit: chatPerMinute,
      handler: limitedResponse("You are sending messages too quickly. Please wait a moment and try again."),
    }),
  };
}
