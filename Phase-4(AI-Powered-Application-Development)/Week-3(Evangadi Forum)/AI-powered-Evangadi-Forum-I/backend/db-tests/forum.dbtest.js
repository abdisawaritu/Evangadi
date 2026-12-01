// Integration tests against a real MySQL "*_test" database: `npm run test:db`.
// They create their own users and delete them (and everything they own) after.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { testDatabase, uploadDirectory } from "./setup.js";

const { default: bcrypt } = await import("bcryptjs");
const { default: express } = await import("express");
const { default: mysql } = await import("mysql2/promise");
const { connectionConfig, db } = await import("../db/config.js");
const { assertTestDatabaseName } = await import("../db/assert-test-database.js");
const { loadMigrations, runMigrations } = await import("../db/migrate.js");
const { mainRouter } = await import("../src/api/routes.js");
const { errorHandler } = await import("../src/middleware/error-handler.js");
const { createQuestionWithVectorService } = await import(
  "../src/api/question/service/question.service.js"
);
const { createDocumentFromUploadService } = await import(
  "../src/api/rag/service/rag.service.js"
);

const PASSWORD = "database-test-password";
const run = randomBytes(6).toString("hex");
const createdUserIds = [];
const fakeVector = () => Array.from({ length: 768 }, (_, i) => (i % 7) / 10);

let server;
let baseUrl;

before(async () => {
  // Nothing may be written unless the open connection is a test database.
  assert.equal(connectionConfig.database, testDatabase);
  const connection = await mysql.createConnection({ ...connectionConfig });
  try {
    const [[{ name }]] = await connection.query("SELECT DATABASE() AS name");
    assertTestDatabaseName(name);
    await runMigrations(connection, await loadMigrations());
  } finally {
    await connection.end();
  }

  const app = express();
  app.use(express.json());
  app.use("/api", mainRouter);
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  try {
    if (createdUserIds.length > 0) {
      // Questions, answers and documents are removed by ON DELETE CASCADE.
      await db.query("DELETE FROM users WHERE user_id IN (?)", [createdUserIds]);
    }
  } finally {
    server?.close();
    await db.end();
    await fs.rm(uploadDirectory, { recursive: true, force: true });
  }
});

const call = async (method, url, { token, body } = {}) => {
  const response = await fetch(`${baseUrl}${url}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = response.headers.get("content-type") ?? "";
  return {
    status: response.status,
    type,
    body: type.includes("json") ? await response.json() : await response.arrayBuffer(),
  };
};

const rows = async (sql, params) => (await db.query(sql, params))[0];

/** Register through the API, then log in. */
const createUser = async (firstName) => {
  const email = `${firstName.toLowerCase()}-${run}@example.com`;
  const registered = await call("POST", "/auth/register", {
    body: { firstName, lastName: "Tester", email, password: PASSWORD },
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.body));
  createdUserIds.push(registered.body.user.id);
  const login = await call("POST", "/auth/login", { body: { email, password: PASSWORD } });
  assert.equal(login.status, 200);
  return { id: registered.body.user.id, email, token: login.body.token };
};

let asker;
let helper;
let question;

test("registration stores a hashed password and rejects a duplicate email", async () => {
  asker = await createUser("Asker");
  helper = await createUser("Helper");

  const [stored] = await rows(
    "SELECT email, password_hash FROM users WHERE user_id = ?",
    [asker.id],
  );
  assert.equal(stored.email, asker.email);
  assert.notEqual(stored.password_hash, PASSWORD);
  assert.match(stored.password_hash, /^\$2[aby]\$/);

  const duplicate = await call("POST", "/auth/register", {
    body: { firstName: "Other", lastName: "Tester", email: asker.email, password: PASSWORD },
  });
  assert.equal(duplicate.status, 400);

  const wrongPassword = await call("POST", "/auth/login", {
    body: { email: asker.email, password: `${PASSWORD}-wrong` },
  });
  assert.equal(wrongPassword.status, 401);
});

test("asking a question stores it with its vector and lists it", async () => {
  const created = await createQuestionWithVectorService(
    { userId: asker.id, title: `Database test ${run}`, content: "How is this question stored?" },
    async () => ({ embedding: fakeVector() }),
  );
  question = created.question;

  const [vector] = await rows(
    "SELECT status, JSON_LENGTH(embedding) AS size FROM question_vectors WHERE question_id = ?",
    [question.id],
  );
  assert.deepEqual({ ...vector }, { status: "ready", size: 768 });

  const mine = await call("GET", "/questions?mine=true", { token: asker.token });
  assert.equal(mine.status, 200);
  assert.deepEqual(mine.body.data.map((q) => q.questionHash), [question.questionHash]);

  const found = await call("GET", `/questions?search=${run}`, { token: helper.token });
  assert.equal(found.body.data.length, 1);
  assert.equal(Number(found.body.data[0].answerCount), 0);
});

test("another user can answer, and the author cannot", async () => {
  const content = "It is stored in the questions table with a vector.";

  const own = await call("POST", "/answers", {
    token: asker.token,
    body: { questionId: question.id, content },
  });
  assert.equal(own.status, 400);
  assert.match(own.body.msg, /cannot answer your own question/i);

  const posted = await call("POST", "/answers", {
    token: helper.token,
    body: { questionId: question.id, content },
  });
  assert.equal(posted.status, 201);

  const stored = await rows("SELECT user_id FROM answers WHERE question_id = ?", [question.id]);
  assert.deepEqual(stored.map((row) => row.user_id), [helper.id]);

  const detail = await call("GET", `/questions/${question.questionHash}`, { token: asker.token });
  assert.equal(detail.status, 200);
  assert.equal(Number(detail.body.question.answerCount), 1);
  assert.equal(detail.body.answers[0].content, content);
});

/** An account as earlier versions stored it: normalised and flagged. */
const insertLegacyAccount = async (email) => {
  const [result] = await db.query(
    "INSERT INTO users (first_name, last_name, email, password_hash, email_legacy_normalized) VALUES ('Older', 'Account', ?, ?, 1)",
    [email, await bcrypt.hash(PASSWORD, 4)],
  );
  createdUserIds.push(result.insertId);
  return result.insertId;
};

const login = (email, password = PASSWORD) =>
  call("POST", "/auth/login", { body: { email, password } });

const register = async (email, extra = {}) => {
  const response = await call("POST", "/auth/register", {
    body: { firstName: "Newer", lastName: "Account", email, password: PASSWORD, ...extra },
  });
  if (response.status === 201) createdUserIds.push(response.body.user.id);
  return response;
};

test("older accounts still sign in with the address as they typed it", async () => {
  const gmailId = await insertLegacyAccount(`olderuser${run}@gmail.com`);
  const yahooId = await insertLegacyAccount(`base${run}@yahoo.com`);

  for (const [typed, id] of [
    [`older.user${run}+forum@gmail.com`, gmailId],
    [`olderuser${run}@gmail.com`, gmailId],
    [`base${run}-keyword@yahoo.com`, yahooId],
  ]) {
    const response = await login(typed);
    assert.equal(response.status, 200, `${typed}: ${JSON.stringify(response.body)}`);
    assert.equal(response.body.user.id, id);
  }
  assert.equal((await login(`older.user${run}@gmail.com`, "wrong-password")).status, 401);

  // The same mailbox cannot be registered a second time.
  for (const typed of [`o.lderuser${run}@gmail.com`, `base${run}-other@yahoo.com`]) {
    const response = await register(typed);
    assert.equal(response.status, 400, typed);
    assert.match(response.body.msg, /already exists/i);
  }
});

test("new addresses are stored as typed, trimmed and lowercased", async () => {
  const typed = `  New${run}-Keyword@Yahoo.com `;
  const stored = `new${run}-keyword@yahoo.com`;
  const created = await register(typed);
  assert.equal(created.status, 201, JSON.stringify(created.body));

  const [row] = await rows(
    "SELECT email, email_legacy_normalized AS legacy FROM users WHERE user_id = ?",
    [created.body.user.id],
  );
  assert.deepEqual({ ...row }, { email: stored, legacy: 0 });
  assert.equal((await login(typed)).status, 200);
  // A new account is matched exactly: the shortened form is a different one.
  assert.equal((await login(`new${run}@yahoo.com`)).status, 401);
  assert.equal((await register(`new${run}@yahoo.com`)).status, 201);

  const dotted = await register(`jane.${run}@gmail.com`);
  assert.equal(dotted.body.user.email, `jane.${run}@gmail.com`);
  assert.equal((await register(`JANE.${run}@gmail.com`)).status, 400);
});

test("text at the maximum lengths is stored complete", async () => {
  const name = "🙂".repeat(50);
  const created = await register(`limits-${run}@example.com`, { firstName: name });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const [user] = await rows("SELECT first_name FROM users WHERE user_id = ?", [created.body.user.id]);
  assert.equal(user.first_name, name);

  const content = "🚀".repeat(15_999) + "ሀ";
  let embeddingInput;
  const { question: long } = await createQuestionWithVectorService(
    { userId: asker.id, title: `Long ${run}`, content },
    async (sourceText) => {
      embeddingInput = sourceText;
      return { embedding: fakeVector() };
    },
  );
  const [savedQuestion] = await rows("SELECT content FROM questions WHERE question_id = ?", [long.id]);
  assert.equal(savedQuestion.content, content);
  assert.equal([...embeddingInput].length, 10_000, "only the AI input is shortened");

  const answerText = "ሀ".repeat(16_000);
  const answered = await call("POST", "/answers", {
    token: helper.token,
    body: { questionId: long.id, content: answerText },
  });
  assert.equal(answered.status, 201, JSON.stringify(answered.body).slice(0, 200));
  const [savedAnswer] = await rows("SELECT content FROM answers WHERE answer_id = ?", [answered.body.data.id]);
  assert.equal(savedAnswer.content, answerText);

  const tooLong = await call("POST", "/answers", {
    token: helper.token,
    body: { questionId: long.id, content: `${answerText}ሀ` },
  });
  assert.equal(tooLong.status, 400);
});

test("a document can be read and deleted only by its owner", async () => {
  const filename = `${run}.pdf`;
  const filePath = path.join(uploadDirectory, String(asker.id), filename);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, "%PDF-1.4 database test");

  const document = await createDocumentFromUploadService(
    { userId: asker.id, file: { path: filePath, filename, originalname: "notes.pdf", size: 22 } },
    {
      extractPages: async () => [{ num: 1, text: "A page of study notes for the test. ".repeat(80) }],
      embedChunks: async (texts) => texts.map(fakeVector),
    },
  );
  assert.equal(document.status, "ready", document.error_message ?? "");
  const id = document.document_id;

  const countStored = async () => {
    const [counts] = await rows(
      `SELECT COUNT(DISTINCT c.chunk_id) AS chunks, COUNT(DISTINCT v.chunk_vector_id) AS vectors
       FROM document_chunks c LEFT JOIN document_chunk_vectors v ON v.chunk_id = c.chunk_id
       WHERE c.document_id = ?`,
      [id],
    );
    return counts;
  };
  const stored = await countStored();
  assert.ok(stored.chunks > 1);
  assert.equal(stored.vectors, stored.chunks);

  const foreignList = await call("GET", "/rag/documents", { token: helper.token });
  assert.deepEqual(foreignList.body.data, []);
  for (const [method, url, body] of [
    ["GET", `/rag/documents/${id}`],
    ["GET", `/rag/documents/${id}/file`],
    ["GET", `/rag/documents/${id}/search?query=notes`],
    ["POST", `/rag/documents/${id}/query`, { query: "What are the notes about?" }],
    ["DELETE", `/rag/documents/${id}`],
  ]) {
    const response = await call(method, url, { token: helper.token, body });
    assert.equal(response.status, 404, `${method} ${url}`);
  }
  assert.equal((await countStored()).chunks, stored.chunks);

  const list = await call("GET", "/rag/documents", { token: asker.token });
  assert.deepEqual(list.body.data.map((d) => d.document_id), [id]);
  const file = await call("GET", `/rag/documents/${id}/file`, { token: asker.token });
  assert.equal(file.status, 200);
  assert.match(file.type, /application\/pdf/);

  const removed = await call("DELETE", `/rag/documents/${id}`, { token: asker.token });
  assert.equal(removed.status, 200);
  assert.deepEqual({ ...(await countStored()) }, { chunks: 0, vectors: 0 });
  await assert.rejects(fs.stat(filePath), { code: "ENOENT" });
});
