import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import express from "express";

// Small limits, set before the limiters are created.
process.env.JWT_SECRET ||= "rate-limit-test-secret";
Object.assign(process.env, {
  RATE_LIMIT_LOGIN_PER_IP: "8",
  RATE_LIMIT_LOGIN_PER_IP_EMAIL: "3",
  RATE_LIMIT_LOGIN_PER_EMAIL: "5",
  RATE_LIMIT_REGISTER_PER_IP: "6",
  RATE_LIMIT_REGISTER_PER_EMAIL: "2",
  RATE_LIMIT_AI_ANSWERS: "2",
  RATE_LIMIT_AI_SEARCH: "2",
  RATE_LIMIT_AI_QUESTIONS: "2",
  RATE_LIMIT_AI_UPLOADS: "2",
});
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "rate-limit-"));
process.env.RAG_UPLOAD_DIR = uploadDir;

const { default: bcrypt } = await import("bcryptjs");
const { default: jwt } = await import("jsonwebtoken");
const { createTestToken } = await import("../db/unit-test-session.js");
const { db } = await import("../db/config.js");
const { mainRouter } = await import("../src/api/routes.js");
const { errorHandler } = await import("../src/middleware/error-handler.js");

const PASSWORD = "correct-horse-battery";
const hash = await bcrypt.hash(PASSWORD, 4);

// Database stub: every account exists with PASSWORD, nothing else does.
const originalExecute = db.execute;
const originalConsoleError = console.error;
console.error = () => {};
db.execute = async (sql, params) => {
  if (sql.includes("FROM users") && sql.includes("password_hash")) {
    return [[{ user_id: 1, first_name: "Test", last_name: "User", email: params[0], password_hash: hash, role: "member", status: "active" }]];
  }
  if (sql.startsWith("INSERT")) return [{ insertId: 5 }];
  return [[]];
};

const app = express();
// Lets the tests act as clients at different addresses.
app.set("trust proxy", "loopback");
app.use(express.json());
app.use("/api", mainRouter);
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;

after(() => {
  db.execute = originalExecute;
  console.error = originalConsoleError;
  server.close();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

const request = async (method, url, { ip = "10.0.0.1", userId, body, form } = {}) => {
  const response = await fetch(`${base}${url}`, {
    method,
    headers: {
      "X-Forwarded-For": ip,
      ...(userId ? { Authorization: `Bearer ${createTestToken(userId)}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
};

const login = (ip, email, password = "wrong-password") =>
  request("POST", "/auth/login", { ip, body: { email, password } });

const statuses = async (count, send) => {
  const result = [];
  for (let i = 0; i < count; i += 1) result.push((await send(i)).status);
  return result;
};

test("failed sign-ins past the limit get 429 with Retry-After and a clear message", async () => {
  const email = "limit@example.com";
  assert.deepEqual(await statuses(3, () => login("10.1.0.1", email)), [401, 401, 401]);

  const blocked = await login("10.1.0.1", email);
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.msg, /try again later/i);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  // Even the right password waits.
  assert.equal((await login("10.1.0.1", email, PASSWORD)).status, 429);
  // Another account from the same address is not affected.
  assert.equal((await login("10.1.0.1", "other@example.com")).status, 401);
});

test("successful sign-ins are not counted", async () => {
  const result = await statuses(12, () => login("10.2.0.1", "busy@example.com", PASSWORD));
  assert.deepEqual(new Set(result), new Set([200]));
});

test("spelling variants of one old Gmail account share a counter", async () => {
  const variants = ["j.doe@gmail.com", "jdoe@gmail.com", "JDoe+x@Gmail.com "];
  assert.deepEqual(await statuses(3, (i) => login("10.3.0.1", variants[i])), [401, 401, 401]);
  assert.equal((await login("10.3.0.1", "j.d.o.e@gmail.com")).status, 429);
});

test("one blocked address cannot lock the owner out", async () => {
  const email = "owner@example.com";
  await statuses(7, () => login("10.4.0.1", email));
  assert.equal((await login("10.4.0.2", email, PASSWORD)).status, 200);
});

test("guessing one account from many addresses is limited by email", async () => {
  const email = "target@example.com";
  await statuses(3, () => login("10.5.0.1", email));
  await statuses(2, () => login("10.5.0.2", email));
  assert.equal((await login("10.5.0.3", email)).status, 429);
});

test("guessing many accounts from one address is limited by address", async () => {
  const result = await statuses(9, (i) => login("10.6.0.1", `spray${i}@example.com`));
  assert.deepEqual(result, [...Array(8).fill(401), 429]);
});

test("registration is limited by email and by address", async () => {
  const register = (ip, email) =>
    request("POST", "/auth/register", {
      ip,
      body: { firstName: "Abel", lastName: "Tester", email, password: "a-long-new-password" },
    });
  const same = await statuses(3, () => register("10.7.0.1", "again@example.com"));
  assert.equal(same[2], 429);
  assert.ok(!same.slice(0, 2).includes(429));

  const many = await statuses(7, (i) => register("10.7.0.2", `new${i}@example.com`));
  assert.deepEqual(many, [...Array(6).fill(201), 429]);
});

const HASH = "0123456789abcdef";
const pdfForm = (name, type) => {
  const form = new FormData();
  form.append("file", new Blob(["%PDF-1.4 test"], { type }), name);
  return form;
};

/** Every route that calls Gemini, each tried by its own user. */
const GEMINI_ROUTES = [
  ["POST", "/questions", { body: { title: "A valid title", content: "A long enough body." } }],
  ["GET", "/questions/search?query=database", {}],
  ["POST", "/questions/draft-coach", { body: { title: "A valid title", content: "A long enough body." } }],
  ["POST", `/questions/${HASH}/answer-fit`, { body: { answerText: "An answer that is long enough." } }],
  ["POST", "/rag/documents", { form: () => pdfForm("notes.txt", "text/plain") }],
  ["GET", "/rag/documents/1/search?query=notes", {}],
  ["POST", "/rag/documents/1/query", { body: { query: "What is this?" } }],
];

GEMINI_ROUTES.forEach(([method, url, options], index) => {
  test(`${method} ${url.split("?")[0]} is limited per user`, async () => {
    const userId = 100 + index;
    const send = (id) =>
      request(method, url, { userId: id, body: options.body, form: options.form?.() });

    const first = await statuses(2, () => send(userId));
    assert.ok(!first.includes(429), `first two requests: ${first}`);
    const blocked = await send(userId);
    assert.equal(blocked.status, 429);
    assert.match(blocked.body.msg, /try again later/i);
    // Same address, different user: not affected.
    assert.notEqual((await send(userId + 500)).status, 429);
  });
});

test("a refused upload writes no file", async () => {
  const send = () => request("POST", "/rag/documents", { userId: 900, form: pdfForm("notes.txt", "text/plain") });
  await statuses(2, send);
  const refused = await request("POST", "/rag/documents", {
    userId: 900,
    form: pdfForm("notes.pdf", "application/pdf"),
  });
  assert.equal(refused.status, 429);
  assert.deepEqual(fs.readdirSync(uploadDir, { recursive: true }), []);
});

test("routes that do not call Gemini are not limited", async () => {
  const result = await statuses(30, () => request("GET", "/questions", { userId: 901 }));
  assert.deepEqual(new Set(result), new Set([200]));
});
