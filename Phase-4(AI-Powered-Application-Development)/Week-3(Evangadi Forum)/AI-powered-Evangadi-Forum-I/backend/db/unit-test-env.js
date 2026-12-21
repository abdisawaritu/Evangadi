// Preloaded by `npm test`. The unit tests replace the database and Gemini with
// stubs; these settings make sure a missing stub cannot reach a real database
// or call Gemini. dotenv never overrides variables that are already set, so
// backend/.env cannot undo them.
process.env.DB_HOST = "127.0.0.1";
process.env.DB_PORT = "1";
process.env.DB_NAME = "unit_tests_have_no_database_test";
process.env.GEMINI_API_KEY = "";

// Rate limits are tested in test/rate-limit.test.js with their own values. All
// other tests get limits high enough never to be reached.
for (const name of [
  "LOGIN_PER_IP",
  "LOGIN_PER_IP_EMAIL",
  "LOGIN_PER_EMAIL",
  "REGISTER_PER_IP",
  "REGISTER_PER_EMAIL",
  "AI_ANSWERS",
  "AI_SEARCH",
  "AI_QUESTIONS",
  "AI_UPLOADS",
]) {
  process.env[`RATE_LIMIT_${name}`] = "100000";
}

// Sign-in in unit tests: a stand-in for the sessions table (db/unit-test-session.js).
const { setSessionLoader } = await import("../src/middleware/session-loader.js");
const { testSessionLoader } = await import("./unit-test-session.js");
setSessionLoader(testSessionLoader);
