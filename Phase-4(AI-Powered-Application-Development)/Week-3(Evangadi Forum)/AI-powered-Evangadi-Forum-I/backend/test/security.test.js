import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, test } from "node:test";

process.env.JWT_SECRET ||= "security-test-secret";
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "security-"));
process.env.RAG_UPLOAD_DIR = uploadDir;

const { default: bcrypt } = await import("bcryptjs");
const { default: jwt } = await import("jsonwebtoken");
const { createTestToken } = await import("../db/unit-test-session.js");
const { body } = await import("express-validator");
const { db } = await import("../db/config.js");
const { assertDatabaseReady } = await import("../db/assert-database-ready.js");
const { createApp } = await import("../src/app.js");
const { resolveAllowedOrigins } = await import("../src/config/cors.js");
const { canonicalEmail, legacyEmailForm } = await import("../src/api/auth/email.js");
const { errorHandler } = await import("../src/middleware/error-handler.js");
const { normalizeQuestionText } = await import("../src/api/question/service/vector.service.js");
const { countCharacters, LIMITS } = await import("../src/utils/limits.js");

const FRONTEND = "http://localhost:5173";
const originalExecute = db.execute;
const originalGetConnection = db.getConnection;
const originalConsoleError = console.error;

const app = createApp({ CORS_ORIGINS: FRONTEND });
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

afterEach(() => {
  db.execute = originalExecute;
  db.getConnection = originalGetConnection;
  console.error = originalConsoleError;
});
after(() => {
  server.close();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

const token = createTestToken(7);

const call = async (method, url, { json, raw, headers = {}, auth = true } = {}) => {
  const response = await fetch(`${origin}${url}`, {
    method,
    headers: {
      ...(auth ? { Authorization: `Bearer ${token}` } : {}),
      ...(json || raw ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: raw ?? (json ? JSON.stringify(json) : undefined),
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  const isJson = response.headers.get("content-type")?.includes("json");
  return {
    status: response.status,
    headers: response.headers,
    body: isJson ? JSON.parse(bytes) : bytes,
  };
};

/** Records every database call; `reply` supplies the result. */
const watchDatabase = (reply = () => [[]]) => {
  const calls = [];
  db.execute = async (sql, params) => {
    calls.push({ sql, params });
    return reply(sql, params);
  };
  db.getConnection = async () => {
    calls.push({ sql: "getConnection" });
    throw new Error("no connection in this test");
  };
  return calls;
};

const account = {
  firstName: "Abel",
  lastName: "Tester",
  email: "abel@example.com",
  password: "a-long-new-password",
};
const question = { title: "A valid title", content: "A long enough body." };
const over = (length, character = "a") => character.repeat(length + 1);
// 255 characters, otherwise well formed.
const LONG_EMAIL = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(58)}.com`;
const HASH = "0123456789abcdef";

const REJECTED = [
  ["register: first name over 50", "POST", "/api/auth/register", { ...account, firstName: over(50) }],
  ["register: last name over 50", "POST", "/api/auth/register", { ...account, lastName: over(50) }],
  ["register: email over 254", "POST", "/api/auth/register", { ...account, email: LONG_EMAIL }],
  ["register: password over 72 bytes", "POST", "/api/auth/register", { ...account, password: over(72) }],
  ["register: 37 two-byte letters (74 bytes)", "POST", "/api/auth/register", { ...account, password: "é".repeat(37) }],
  ["register: first name as a list", "POST", "/api/auth/register", { ...account, firstName: ["Abel"] }],
  ["register: email as a list", "POST", "/api/auth/register", { ...account, email: ["a@example.com"] }],
  ["register: password as a number", "POST", "/api/auth/register", { ...account, password: 123456789012 }],
  ["login: email over 254", "POST", "/api/auth/login", { email: LONG_EMAIL, password: "whatever-password" }],
  ["login: email as a list", "POST", "/api/auth/login", { email: ["a@example.com"], password: "whatever-password" }],
  ["login: password as an object", "POST", "/api/auth/login", { email: account.email, password: { a: 1 } }],
  ["login: password over 1024", "POST", "/api/auth/login", { email: account.email, password: over(1024) }],
  ["question: title over 255", "POST", "/api/questions", { ...question, title: over(255) }],
  ["question: content over 16,000", "POST", "/api/questions", { ...question, content: over(16_000) }],
  ["question: title as a list", "POST", "/api/questions", { ...question, title: ["A valid title"] }],
  ["answer: content over 16,000", "POST", "/api/answers", { questionId: 1, content: over(16_000) }],
  ["answer: question id as a list", "POST", "/api/answers", { questionId: ["1"], content: "A long enough answer text." }],
  ["draft coach: title over 255", "POST", "/api/questions/draft-coach", { ...question, title: over(255) }],
  ["draft coach: content over 16,000", "POST", "/api/questions/draft-coach", { ...question, content: over(16_000) }],
  ["answer fit: text over 16,000", "POST", `/api/questions/${HASH}/answer-fit`, { answerText: over(16_000) }],
  ["keyword search over 255", "GET", `/api/questions?search=${over(255)}`],
  ["semantic search over 2,000", "GET", `/api/questions/search?query=${over(2000)}`],
  ["document search over 2,000", "GET", `/api/rag/documents/1/search?query=${over(2000)}`],
  ["document question over 2,000", "POST", "/api/rag/documents/1/query", { query: over(2000) }],
];

for (const [name, method, url, json] of REJECTED) {
  test(`400 before any database work — ${name}`, async () => {
    const calls = watchDatabase();
    const response = await call(method, url, { json });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    assert.equal(typeof response.body.msg, "string");
    assert.deepEqual(calls, []);
  });
}

test("an oversized or malformed body is 400, not 500", async () => {
  const calls = watchDatabase();
  const huge = await call("POST", "/api/questions", { json: { ...question, content: "a".repeat(200_000) } });
  assert.equal(huge.status, 400);
  assert.match(huge.body.msg, /too large/i);
  assert.equal((await call("POST", "/api/auth/login", { raw: "{not json" })).status, 400);
  assert.deepEqual(calls, []);
});

test("input exactly at the limits is accepted", async () => {
  watchDatabase((sql) => (sql.startsWith("INSERT") ? [{ insertId: 3 }] : [[]]));
  const registered = await call("POST", "/api/auth/register", {
    json: {
      firstName: "🙂".repeat(50),
      lastName: "a".repeat(50),
      email: LONG_EMAIL.replace("d".repeat(58), "d".repeat(57)),
      password: "é".repeat(36),
    },
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.body));
  // 404 means validation passed and the (absent) question was looked up.
  const answer = await call("POST", "/api/answers", {
    json: { questionId: 1, content: "🙂".repeat(16_000) },
  });
  assert.equal(answer.status, 404, JSON.stringify(answer.body));
});

test("a value too long for its column is reported as 400", () => {
  const sent = {};
  const res = {
    status(code) { sent.status = code; return this; },
    json(value) { sent.body = value; return this; },
  };
  errorHandler(Object.assign(new Error("Data too long"), { code: "ER_DATA_TOO_LONG" }), {}, res, () => {});
  assert.deepEqual(sent, { status: 400, body: { msg: "Input is too long" } });
});

test("common passwords are refused for new accounts, in any case", async () => {
  for (const password of ["password", "PassWord123", "12345678", "Evangadi123"]) {
    const calls = watchDatabase();
    const response = await call("POST", "/api/auth/register", { json: { ...account, password } });
    assert.equal(response.status, 400, password);
    assert.match(response.body.msg, /too common/i);
    assert.deepEqual(calls, []);
  }
});

test("existing accounts still sign in with a blocked or very long password", async () => {
  for (const password of ["password123", "x".repeat(200)]) {
    const password_hash = await bcrypt.hash(password, 4);
    watchDatabase(() => [[{ user_id: 7, first_name: "Old", last_name: "User", email: "old@example.com", password_hash, role: "member", status: "active" }]]);
    const response = await call("POST", "/api/auth/login", { json: { email: "old@example.com", password } });
    assert.equal(response.status, 200, JSON.stringify(response.body));
  }
});

test("new emails are stored trimmed and lowercased, with nothing removed", async () => {
  for (const [typed, stored] of [
    ["  Base-Keyword@Yahoo.com ", "base-keyword@yahoo.com"],
    ["Jane.Doe+Forum@GMail.com", "jane.doe+forum@gmail.com"],
  ]) {
    const calls = watchDatabase((sql) => (sql.startsWith("INSERT") ? [{ insertId: 3 }] : [[]]));
    const response = await call("POST", "/api/auth/register", { json: { ...account, email: typed } });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    assert.equal(response.body.user.email, stored);
    const insert = calls.find((c) => c.sql.startsWith("INSERT"));
    assert.equal(insert.params[2], stored);
    assert.match(insert.sql, /email_legacy_normalized\) VALUES \(\?, \?, \?, \?, 0\)/);
  }
});

test("older accounts are looked up by the old form only when flagged", async () => {
  const calls = watchDatabase();
  await call("POST", "/api/auth/login", { json: { email: "J.Doe+x@gmail.com", password: "whatever-password" } });
  assert.match(calls[0].sql, /email = \? OR \(email_legacy_normalized = 1 AND email = \?\)/);
  assert.deepEqual(calls[0].params, ["j.doe+x@gmail.com", "jdoe@gmail.com", "j.doe+x@gmail.com"]);
});

test("the old form equals what earlier versions stored", async () => {
  const addresses = [
    "J.Doe+forum@gmail.com", "someone@googlemail.com", "base-keyword@yahoo.com", "a-b-c@ymail.com",
    "jane+x@outlook.com", "jane+x@hotmail.com", "jane+x@icloud.com", "someone@ya.ru",
    "First.Last@Example.com", "first-last+tag@example.org",
  ];
  for (const address of addresses) {
    // The previous validator chain: express-validator's normalizeEmail().
    const req = { body: { email: address } };
    await body("email").normalizeEmail().run(req);
    assert.equal(legacyEmailForm(canonicalEmail(address)), req.body.email.trim().toLowerCase(), address);
  }
});

test("security headers are set", async () => {
  const response = await call("GET", "/health", { auth: false });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("cross-origin-resource-policy"), "cross-origin");
  assert.ok(response.headers.get("content-security-policy"));
  assert.ok(response.headers.get("strict-transport-security"));
  assert.equal(response.headers.get("x-powered-by"), null);
});

test("CORS allows listed origins and refuses others with 403", async () => {
  const allowed = await call("GET", "/health", { auth: false, headers: { Origin: FRONTEND } });
  assert.equal(allowed.headers.get("access-control-allow-origin"), FRONTEND);

  const preflight = await call("OPTIONS", "/api/questions", {
    auth: false,
    headers: { Origin: FRONTEND, "Access-Control-Request-Method": "POST" },
  });
  assert.equal(preflight.status, 204);

  const calls = watchDatabase();
  const refused = await call("GET", "/api/questions", { headers: { Origin: "https://evil.example" } });
  assert.equal(refused.status, 403);
  assert.match(refused.body.msg, /origin is not allowed/i);
  assert.equal(refused.headers.get("access-control-allow-origin"), null);
  assert.deepEqual(calls, []);

  // No Origin header (Postman, curl): unaffected.
  assert.equal((await call("GET", "/health", { auth: false })).status, 401);
});

test("production requires an explicit origin list", () => {
  assert.throws(() => resolveAllowedOrigins({ NODE_ENV: "production" }), /CORS_ORIGINS/);
  assert.throws(() => resolveAllowedOrigins({ NODE_ENV: "production", CORS_ORIGINS: "*" }), /CORS_ORIGINS/);
  assert.throws(() => createApp({ NODE_ENV: "production" }), /CORS_ORIGINS/);
  assert.deepEqual(
    resolveAllowedOrigins({ NODE_ENV: "production", CORS_ORIGINS: "https://forum.example/, https://b.example" }),
    ["https://forum.example", "https://b.example"],
  );
  assert.deepEqual(resolveAllowedOrigins({}), []);
});

test("a PDF can still be read by the frontend through the security headers", async () => {
  const bytes = Buffer.from("%PDF-1.4\nsecurity header test\n%%EOF\n");
  fs.mkdirSync(path.join(uploadDir, "7"), { recursive: true });
  fs.writeFileSync(path.join(uploadDir, "7", "notes.pdf"), bytes);
  watchDatabase(() => [[{
    document_id: 4, user_id: 7, title: "Study notes.pdf", mime_type: "application/pdf",
    storage_path: "7/notes.pdf", byte_size: bytes.length, status: "ready",
  }]]);

  const response = await call("GET", "/api/rag/documents/4/file", { headers: { Origin: FRONTEND } });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.match(response.headers.get("content-disposition"), /^inline; filename="Study notes\.pdf"/);
  assert.equal(response.headers.get("access-control-allow-origin"), FRONTEND);
  assert.match(response.headers.get("access-control-expose-headers"), /Content-Disposition/);
  assert.equal(response.headers.get("cross-origin-resource-policy"), "cross-origin");
  assert.deepEqual(response.body, bytes);
});

test("only the AI input is capped, even when normalising expands the text", () => {
  // U+FDFA becomes 18 characters under NFKC.
  const expanded = normalizeQuestionText({ title: "t", content: "ﷺ".repeat(16_000) });
  assert.equal(countCharacters(expanded), LIMITS.embeddingCharacters);
  assert.ok(Buffer.byteLength(expanded) <= 65_535, "fits question_vectors.source_text");
  const emoji = normalizeQuestionText({ title: "t", content: "🙂".repeat(16_000) });
  assert.equal(countCharacters(emoji), LIMITS.embeddingCharacters);
  assert.ok(emoji.isWellFormed());
  assert.equal(normalizeQuestionText({ title: "Short", content: "Body" }), "short body");
});

test("the server refuses a database without the new column", async () => {
  await assert.rejects(
    assertDatabaseReady({ query: async () => [[]] }),
    /migrations 008 and 009/,
  );
  // The check asks for the columns of users, then for the table names.
  const columns = ["email_legacy_normalized", "role", "status"].map((columnName) => ({
    tableName: "users",
    columnName,
  }));
  const tables = ["sessions", "audit_log"].map((tableName) => ({ tableName }));
  const ready = async (sql) => [sql.includes("COLUMNS") ? columns : tables];
  await assert.doesNotReject(assertDatabaseReady({ query: ready }));
});
