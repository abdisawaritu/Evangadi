// Preloaded by `npm test`. The unit tests replace the database and Gemini with
// stubs; these settings make sure a missing stub cannot reach a real database
// or call Gemini. dotenv never overrides variables that are already set, so
// backend/.env cannot undo them.
process.env.DB_HOST = "127.0.0.1";
process.env.DB_PORT = "1";
process.env.DB_NAME = "unit_tests_have_no_database_test";
process.env.GEMINI_API_KEY = "";
