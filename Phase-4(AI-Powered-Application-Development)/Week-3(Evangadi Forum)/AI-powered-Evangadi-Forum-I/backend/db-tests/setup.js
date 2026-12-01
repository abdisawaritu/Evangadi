// Prepares the environment for the database tests. Import this first: it must
// run before any application module reads the environment.
//
// Database: TEST_DB_NAME, otherwise "<DB_NAME>_test" (DB_NAME itself when it
// already ends in "_test"). Any other name is refused.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";
import {
  assertTestDatabaseName,
  isTestDatabaseName,
} from "../db/assert-test-database.js";

dotenv.config();

const configured = process.env.DB_NAME || "evangadi_forum";
export const testDatabase = assertTestDatabaseName(
  process.env.TEST_DB_NAME ||
    (isTestDatabaseName(configured) ? configured : `${configured}_test`),
);
export const uploadDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "forum-db-tests-"));

process.env.DB_NAME = testDatabase;
process.env.RAG_UPLOAD_DIR = uploadDirectory;
// No test may call Gemini: embeddings are supplied by the tests themselves.
process.env.GEMINI_API_KEY = "";
process.env.JWT_SECRET ||= "database-test-secret";
