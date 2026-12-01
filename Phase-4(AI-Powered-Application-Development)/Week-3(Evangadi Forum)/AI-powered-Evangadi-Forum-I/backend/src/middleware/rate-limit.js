// Request rate limits. Counts are kept in this process's memory, so they reset
// on restart and are not shared between several servers.
//
// Every limit applies per window (RATE_LIMIT_WINDOW_MINUTES, default 15) and
// can be changed with the environment variable named beside it.
import crypto from "node:crypto";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { canonicalEmail, legacyEmailForm } from "../api/auth/email.js";
import { TooManyRequestsError } from "../utils/errors/index.js";

const positiveInteger = (name, fallback) => {
  const value = Number(process.env[name]?.trim());
  return Number.isInteger(value) && value >= 1 ? value : fallback;
};

const windowMs = positiveInteger("RATE_LIMIT_WINDOW_MINUTES", 15) * 60_000;

const ipKey = (req) => ipKeyGenerator(req.ip);

// Variants that reach the same account (case, spaces, the old normalised forms)
// share one counter. Hashed so that a very long value costs no memory.
const emailKey = (req) => {
  const email = req.body?.email;
  const value =
    typeof email === "string" ? legacyEmailForm(canonicalEmail(email)) : "";
  return crypto.createHash("sha256").update(value).digest("hex");
};

const createLimiter = ({ variable, fallback, keyGenerator, message, ...options }) =>
  rateLimit({
    windowMs,
    limit: positiveInteger(variable, fallback),
    keyGenerator,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // The shared error handler answers 429 with { msg }; Retry-After is set.
    handler: (req, res, next) => next(new TooManyRequestsError(message)),
    ...options,
  });

const LOGIN_MESSAGE = "Too many sign-in attempts. Please try again later.";
const REGISTER_MESSAGE = "Too many registration attempts. Please try again later.";
const AI_MESSAGE = "You have reached the limit for AI requests. Please try again later.";

// Sign-in counts failed attempts only. Order matters: once the address + email
// limit blocks a client, its further attempts no longer count against the
// email, so one address alone cannot lock the owner out.
const loginLimit = (variable, fallback, keyGenerator) =>
  createLimiter({
    variable,
    fallback,
    keyGenerator,
    message: LOGIN_MESSAGE,
    skipSuccessfulRequests: true,
  });

export const loginRateLimits = [
  loginLimit("RATE_LIMIT_LOGIN_PER_IP", 100, ipKey),
  loginLimit(
    "RATE_LIMIT_LOGIN_PER_IP_EMAIL",
    10,
    (req) => `${ipKey(req)}|${emailKey(req)}`,
  ),
  loginLimit("RATE_LIMIT_LOGIN_PER_EMAIL", 50, emailKey),
];

// Registration counts every attempt. The address limit is generous because a
// whole classroom may share one address.
export const registerRateLimits = [
  createLimiter({
    variable: "RATE_LIMIT_REGISTER_PER_IP",
    fallback: 50,
    keyGenerator: ipKey,
    message: REGISTER_MESSAGE,
  }),
  createLimiter({
    variable: "RATE_LIMIT_REGISTER_PER_EMAIL",
    fallback: 5,
    keyGenerator: emailKey,
    message: REGISTER_MESSAGE,
  }),
];

// Gemini-powered routes, counted per signed-in user. Use after authentication.
const aiLimit = (variable, fallback) =>
  createLimiter({
    variable,
    fallback,
    keyGenerator: (req) => `user:${req.user.id}`,
    message: AI_MESSAGE,
  });

export const aiRateLimits = Object.freeze({
  /** Draft coach, answer fit and document questions. */
  answers: aiLimit("RATE_LIMIT_AI_ANSWERS", 30),
  /** Question search and document search. */
  search: aiLimit("RATE_LIMIT_AI_SEARCH", 60),
  /** Posting a question (creates an embedding). */
  questions: aiLimit("RATE_LIMIT_AI_QUESTIONS", 20),
  /** Uploading a PDF (creates many embeddings). */
  uploads: aiLimit("RATE_LIMIT_AI_UPLOADS", 20),
});
