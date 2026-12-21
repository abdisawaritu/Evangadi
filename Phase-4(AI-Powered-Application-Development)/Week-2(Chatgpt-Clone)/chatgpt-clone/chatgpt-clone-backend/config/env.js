// Central configuration. Everything that varies between machines/environments
// comes from environment variables (see .env.example). Nothing in here is ever
// logged, because it contains secrets (DB password, API key).
import dotenv from "dotenv";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

/**
 * Integer settings. Unset or blank -> the default. Set but malformed / out of range -> a reported
 * problem (startup fails with a clear message) instead of silently using the default, which would
 * hide typos such as PORT=30OO. The offending VALUE is never echoed (it could be a secret pasted
 * into the wrong line).
 */
const makeToInt = (problems) => (name, value, fallback, { min = -Infinity, max = Infinity } = {}) => {
  if (value === undefined || value === null || String(value).trim() === "") {
    return fallback;
  }
  const text = String(value).trim();
  const n = Number(text);
  if (!/^-?\d+$/.test(text) || !Number.isSafeInteger(n) || n < min || n > max) {
    const range = [Number.isFinite(min) ? `>= ${min}` : "", Number.isFinite(max) ? `<= ${max}` : ""]
      .filter(Boolean)
      .join(" and ");
    problems.push(`${name} must be a whole number${range ? " " + range : ""}.`);
    return fallback;
  }
  return n;
};

const toList = (value, fallback = []) => {
  if (!value || !String(value).trim()) return fallback;
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

/**
 * Build the configuration object from an env-like object.
 * Pure function (no process access) so it can be unit tested.
 */
export function loadConfig(env = process.env, { requireAiKey = true } = {}) {
  const problems = [];
  const toInt = makeToInt(problems);

  const apiKey = (env.GEMINI_API_KEY || "").trim();
  if (requireAiKey && !apiKey) {
    problems.push("GEMINI_API_KEY is required (get one at https://aistudio.google.com/apikey).");
  }

  const defaultModel = (env.GEMINI_MODEL || "").trim() || DEFAULT_MODEL;
  // The default model is always allowed; extra models are opt-in via GEMINI_MODELS.
  const allowedModels = [...new Set([defaultModel, ...toList(env.GEMINI_MODELS)])];

  const attemptTimeoutMs = toInt("GEMINI_TIMEOUT_MS", env.GEMINI_TIMEOUT_MS, 25_000, { min: 1_000, max: 120_000 });
  const requestBudgetMs = toInt("GEMINI_REQUEST_BUDGET_MS", env.GEMINI_REQUEST_BUDGET_MS, 60_000, {
    min: attemptTimeoutMs,
    max: 300_000,
  });

  const config = {
    nodeEnv: (env.NODE_ENV || "development").trim(),
    port: toInt("PORT", env.PORT, 3000, { min: 0, max: 65_535 }),
    corsOrigins: toList(env.CORS_ORIGIN, [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:4173",
      "http://127.0.0.1:4173",
    ]),
    trustProxy: (env.TRUST_PROXY || "").trim() || null,
    db: {
      host: (env.DB_HOST || "localhost").trim(),
      port: toInt("DB_PORT", env.DB_PORT, 3306, { min: 1, max: 65_535 }),
      user: (env.DB_USER || "root").trim(),
      password: env.DB_PASSWORD ?? "",
      database: (env.DB_NAME || "chatgpt-clone").trim(),
      connectionLimit: toInt("DB_CONNECTION_LIMIT", env.DB_CONNECTION_LIMIT, 10, { min: 1, max: 100 }),
    },
    ai: {
      apiKey,
      defaultModel,
      allowedModels,
      temperature: 0.4,
      maxOutputTokens: toInt("GEMINI_MAX_OUTPUT_TOKENS", env.GEMINI_MAX_OUTPUT_TOKENS, 8192, { min: 256, max: 65_536 }),
      attemptTimeoutMs,
      // Total time the server may spend on ONE chat request (all attempts + back-off).
      // The browser's request timeout must be longer than this (it is exposed to the
      // frontend through GET /api/chat/config) so the client never gives up while the
      // server is still working - which would make a "Retry" create a duplicate.
      requestBudgetMs,
      maxRetries: toInt("GEMINI_MAX_RETRIES", env.GEMINI_MAX_RETRIES, 2, { min: 0, max: 5 }),
    },
    limits: {
      maxMessageChars: toInt("MAX_MESSAGE_CHARS", env.MAX_MESSAGE_CHARS, 32_000, { min: 100, max: 200_000 }),
      historyMessages: toInt("CHAT_HISTORY_MESSAGES", env.CHAT_HISTORY_MESSAGES, 24, { min: 2, max: 200 }),
      jsonBodyLimit: (env.JSON_BODY_LIMIT || "").trim() || "256kb",
      chatPerMinute: toInt("RATE_LIMIT_CHAT_PER_MINUTE", env.RATE_LIMIT_CHAT_PER_MINUTE, 20, { min: 1 }),
      apiPerMinute: toInt("RATE_LIMIT_API_PER_MINUTE", env.RATE_LIMIT_API_PER_MINUTE, 300, { min: 1 }),
    },
  };

  if (problems.length > 0) {
    const error = new Error(`Invalid configuration:\n - ${problems.join("\n - ")}`);
    error.code = "INVALID_CONFIG";
    throw error;
  }

  return Object.freeze(config);
}

/** Load .env (if present) and build the real configuration. */
export function loadConfigFromProcess(options) {
  dotenv.config({ quiet: true });
  return loadConfig(process.env, options);
}
