// A Gemini embedding request that never answers must end with a clear 503.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import express from "express";

process.env.JWT_SECRET ||= "embedding-timeout-test-secret";
// A fake key so the clients are created. The network is replaced below.
process.env.GEMINI_API_KEY = "fake-key-for-timeout-test";
process.env.GEMINI_EMBEDDING_TIMEOUT_MS = "150";

const { default: jwt } = await import("jsonwebtoken");
const { createTestToken } = await import("../db/unit-test-session.js");
const { db } = await import("../db/config.js");
const { mainRouter } = await import("../src/api/routes.js");
const { errorHandler } = await import("../src/middleware/error-handler.js");
const { generateQuestionEmbedding } = await import("../src/api/question/service/vector.service.js");
const { createQuestionWithVectorService } = await import(
  "../src/api/question/service/question.service.js"
);
const { embedDocumentChunks, embedSearchQuery } = await import(
  "../src/api/rag/service/ragGemini.service.js"
);

const realFetch = globalThis.fetch;
const originalGetConnection = db.getConnection;
const originalConsoleError = console.error;
const providerRequests = [];
// Requests to Gemini never answer; requests to the local test server pass.
globalThis.fetch = (url, init) => {
  if (String(url).startsWith("http://127.0.0.1")) return realFetch(url, init);
  providerRequests.push(String(url));
  return new Promise(() => {});
};
console.error = () => {};

const app = express();
app.use(express.json());
app.use("/api", mainRouter);
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));

after(() => {
  globalThis.fetch = realFetch;
  db.getConnection = originalGetConnection;
  console.error = originalConsoleError;
  server.close();
});

const endsWithTimeout = async (promise) => {
  const started = Date.now();
  await assert.rejects(promise, (error) => {
    assert.equal(error.statusCode, 503);
    assert.match(error.message, /timed out/i);
    return true;
  });
  assert.ok(Date.now() - started < 3000);
};

test("a hung question embedding ends with a 503", async () => {
  const before = providerRequests.length;
  await endsWithTimeout(generateQuestionEmbedding("a question"));
  assert.ok(providerRequests.length > before, "the Gemini request was made");
});

test("hung document embeddings end with a 503", async () => {
  await endsWithTimeout(embedSearchQuery("a query"));
  await endsWithTimeout(embedDocumentChunks(["a chunk"]));
});

test("posting a question during a hung request fails cleanly and stores nothing", async () => {
  let connections = 0;
  db.getConnection = async () => {
    connections += 1;
    throw new Error("must not be reached");
  };
  await assert.rejects(
    createQuestionWithVectorService({ userId: 7, title: "A title", content: "A long enough body." }),
    { statusCode: 503 },
  );
  assert.equal(connections, 0);
});

test("question search answers 503 instead of hanging", async () => {
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/questions/search?query=database`,
    { headers: { Authorization: `Bearer ${createTestToken(7)}` } },
  );
  assert.equal(response.status, 503);
});
