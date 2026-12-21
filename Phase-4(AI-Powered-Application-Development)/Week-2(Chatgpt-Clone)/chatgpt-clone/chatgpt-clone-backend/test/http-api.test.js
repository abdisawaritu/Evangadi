// Exercises the REAL Express stack over a real HTTP socket (middleware, routing, validation,
// error envelope, CORS, rate limiting) with the repository and the AI replaced by fakes.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createChatService } from "../src/api/chat/services/chat.services.js";
import { AppError } from "../src/utils/app-error.js";
import { createFakeAi, createFakeRepository, testConfig } from "../test-support/fakes.js";

async function startServer({ script = [], config = testConfig(), repository = createFakeRepository(), healthCheck } = {}) {
  const ai = createFakeAi(script);
  const chatService = createChatService({ repository, ai, config });
  const errors = [];
  const logger = { info() {}, warn() {}, error: (...a) => errors.push(a) };
  const app = createApp({ config, chatService, healthCheck: healthCheck ?? (async () => {}), logger });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, { method = "GET", body, headers = {}, raw } = {}) => {
    const init = { method, headers: { ...headers } };
    if (raw !== undefined) init.body = raw;
    else if (body !== undefined) {
      init.body = JSON.stringify(body);
      init.headers["Content-Type"] = "application/json";
    }
    const res = await fetch(base + path, init);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, headers: res.headers, json, text };
  };
  return { call, repository, ai, errors, close: () => new Promise((r) => server.close(r)) };
}

describe("HTTP API - happy path and response envelope", () => {
  let s;
  before(async () => { s = await startServer(); });
  after(() => s.close());

  it("GET /api/health", async () => {
    const r = await s.call("/api/health");
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, data: { status: "ok", database: "up" } });
  });

  it("GET /api/chat/config exposes models, limits and the request budget", async () => {
    const r = await s.call("/api/chat/config");
    assert.equal(r.status, 200);
    assert.equal(r.json.success, true);
    assert.deepEqual(r.json.data.models.map((m) => m.id), ["model-a", "model-b"]);
    assert.ok(r.json.data.requestBudgetMs > 0);
  });

  it("POST /api/chat/messages creates a chat + exchange (201, success envelope, booleans not strings)", async () => {
    const r = await s.call("/api/chat/messages", { method: "POST", body: { content: "hello world", clientId: "http-test-0001" } });
    assert.equal(r.status, 201);
    assert.strictEqual(r.json.success, true);
    assert.equal(r.json.data.conversation.title, "hello world");
    assert.equal(r.json.data.userMessage.content, "hello world");
    assert.equal(r.json.data.assistantMessage.content, "echo: hello world");
    assert.strictEqual(r.json.data.replayed, false);
    assert.ok(!("Message" in r.json) && !("status" in r.json));
  });

  it("emoji survive the full HTTP round trip: send, response, and reload (BE-01)", async () => {
    const send = await s.call("/api/chat/messages", { method: "POST", body: { content: "Reply with a rocket 😀" } });
    assert.equal(send.status, 201);
    assert.equal(send.json.data.userMessage.content, "Reply with a rocket 😀");
    assert.equal(send.json.data.assistantMessage.content, "echo: Reply with a rocket 😀");
    const reload = await s.call(`/api/chat/conversations/${send.json.data.conversation.id}`);
    assert.deepEqual(reload.json.data.messages.map((m) => m.content), ["Reply with a rocket 😀", "echo: Reply with a rocket 😀"]);
  });

  it("a retry with the same clientId is idempotent: 200 + replayed, no duplicate rows", async () => {
    const body = { content: "retry me", clientId: "http-retry-0001" };
    const first = await s.call("/api/chat/messages", { method: "POST", body });
    const again = await s.call("/api/chat/messages", { method: "POST", body });
    assert.equal(first.status, 201);
    assert.equal(again.status, 200);
    assert.strictEqual(again.json.data.replayed, true);
    assert.equal(again.json.data.assistantMessage.id, first.json.data.assistantMessage.id);
  });

  it("list / search / get / rename / delete a conversation", async () => {
    const created = await s.call("/api/chat/messages", { method: "POST", body: { content: "searchable zebra topic" } });
    const id = created.json.data.conversation.id;

    const listed = await s.call("/api/chat/conversations?q=zebra");
    assert.equal(listed.status, 200);
    assert.deepEqual(listed.json.data.conversations.map((c) => c.id), [id]);
    assert.strictEqual(listed.json.data.hasMore, false);

    const noMatch = await s.call("/api/chat/conversations?q=no-such-text-anywhere");
    assert.deepEqual(noMatch.json.data.conversations, []);

    const renamed = await s.call(`/api/chat/conversations/${id}`, { method: "PATCH", body: { title: "Zebras" } });
    assert.equal(renamed.json.data.conversation.title, "Zebras");

    const del = await s.call(`/api/chat/conversations/${id}`, { method: "DELETE" });
    assert.equal(del.status, 200);
    assert.deepEqual(del.json.data, { id });
    assert.equal((await s.call(`/api/chat/conversations/${id}`)).status, 404);
  });

  it("POST /api/chat/conversations creates an empty chat with an optional allowed model", async () => {
    const r = await s.call("/api/chat/conversations", { method: "POST", body: { model: "model-b" } });
    assert.equal(r.status, 201);
    assert.equal(r.json.data.conversation.title, "New chat");
    assert.equal(r.json.data.conversation.model, "model-b");
  });
});

describe("HTTP API - validation and error handling (BE-03, BE-04)", () => {
  let s;
  before(async () => { s = await startServer(); });
  after(() => s.close());

  const post = (body, extra) => s.call("/api/chat/messages", { method: "POST", body, ...extra });
  const assertEnvelope = (r, status, code) => {
    assert.equal(r.status, status, r.text);
    assert.strictEqual(r.json.success, false);
    assert.equal(r.json.code, code);
    assert.equal(typeof r.json.message, "string");
    assert.ok(!("Message" in r.json), "the old capital-M field must be gone");
  };

  it("missing / null / numeric / blank content -> 400 with a readable message, never 500", async () => {
    for (const body of [{}, { content: null }, { content: 123 }, { content: "   " }]) {
      const r = await post(body);
      assertEnvelope(r, 400, "VALIDATION_ERROR");
      assert.ok(!/trim|undefined|TypeError|destructure/i.test(r.json.message), `leaks JS internals: ${r.json.message}`);
    }
  });

  it("no body and no content-type -> 400 (was a 500 'Cannot destructure property')", async () => {
    assertEnvelope(await s.call("/api/chat/messages", { method: "POST" }), 400, "VALIDATION_ERROR");
  });

  it("malformed JSON -> 400 INVALID_JSON", async () => {
    assertEnvelope(await s.call("/api/chat/messages", { method: "POST", raw: '{"content": ', headers: { "Content-Type": "application/json" } }), 400, "INVALID_JSON");
  });

  it("oversized body -> 413", async () => {
    assertEnvelope(await post({ content: "a".repeat(400_000) }), 413, "PAYLOAD_TOO_LARGE");
  });

  it("over-long message (below the body limit) -> 400 with the limit in the message", async () => {
    const r = await post({ content: "a".repeat(32_001) });
    assertEnvelope(r, 400, "VALIDATION_ERROR");
    assert.match(r.json.message, /32,000/);
  });

  it("bad ids and unknown models -> 400", async () => {
    assertEnvelope(await s.call("/api/chat/conversations/abc"), 400, "VALIDATION_ERROR");
    assertEnvelope(await s.call("/api/chat/conversations/0"), 400, "VALIDATION_ERROR");
    assertEnvelope(await post({ content: "x", model: "gpt-nope" }), 400, "VALIDATION_ERROR");
    assertEnvelope(await s.call("/api/chat/conversations/1", { method: "PATCH", body: {} }), 400, "VALIDATION_ERROR");
  });

  it("unknown chat -> 404 JSON; unknown route -> JSON 404 (was an HTML page)", async () => {
    assertEnvelope(await s.call("/api/chat/conversations/99999"), 404, "NOT_FOUND");
    const r = await s.call("/api/nope");
    assertEnvelope(r, 404, "NOT_FOUND");
    assert.match(r.headers.get("content-type"), /application\/json/);
    assertEnvelope(await s.call("/"), 404, "NOT_FOUND");
  });
});

describe("HTTP API - provider and server failures never leak internals", () => {
  it("AI 503: friendly 503 envelope, raw provider text hidden, NOTHING stored", async () => {
    const providerError = new AppError(503, "AI_UNAVAILABLE", "The AI service is busy right now. Please try again in a moment.", {
      cause: new Error('{"error":{"code":503,"message":"RAW GOOGLE TEXT"}}'),
    });
    const s = await startServer({ script: [providerError] });
    try {
      const r = await s.call("/api/chat/messages", { method: "POST", body: { content: "hi" } });
      assert.equal(r.status, 503);
      assert.equal(r.json.code, "AI_UNAVAILABLE");
      assert.ok(!r.text.includes("RAW GOOGLE TEXT"));
      assert.equal(s.repository.state.messages.length, 0);
      assert.equal(s.repository.state.conversations.length, 0);
    } finally { await s.close(); }
  });

  it("unexpected exception -> generic 500, details only in the server log", async () => {
    const repo = createFakeRepository();
    repo.listConversations = async () => { throw new Error("ER_BAD_FIELD_ERROR: Unknown column 'secret_col' in 'field list'"); };
    const s = await startServer({ repository: repo });
    try {
      const r = await s.call("/api/chat/conversations");
      assert.equal(r.status, 500);
      assert.equal(r.json.code, "INTERNAL_ERROR");
      assert.ok(!/secret_col|ER_BAD_FIELD/.test(r.text));
      assert.ok(s.errors.length > 0, "the real error must still be logged server-side");
    } finally { await s.close(); }
  });

  it("health check reports 503 when the database is down", async () => {
    const s = await startServer({ healthCheck: async () => { throw new Error("ECONNREFUSED"); } });
    try {
      const r = await s.call("/api/health");
      assert.equal(r.status, 503);
      assert.equal(r.json.code, "DB_DOWN");
    } finally { await s.close(); }
  });
});

describe("HTTP API - security (BE-07, BE-12)", () => {
  let s;
  before(async () => { s = await startServer({ config: testConfig({ corsOrigins: ["http://localhost:5173"] }) }); });
  after(() => s.close());

  it("sends security headers and does not advertise Express", async () => {
    const r = await s.call("/api/health");
    assert.equal(r.headers.get("x-powered-by"), null);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.ok(r.headers.get("content-security-policy") || r.headers.get("x-frame-options"));
  });

  it("CORS: allowed origin is echoed, others get no Access-Control-Allow-Origin", async () => {
    const allowed = await s.call("/api/health", { headers: { Origin: "http://localhost:5173" } });
    assert.equal(allowed.headers.get("access-control-allow-origin"), "http://localhost:5173");
    for (const origin of ["http://localhost:5174", "http://evil.example", "http://127.0.0.1:5173"]) {
      const denied = await s.call("/api/health", { headers: { Origin: origin } });
      assert.equal(denied.headers.get("access-control-allow-origin"), null, origin);
    }
  });

  it("CORS preflight for POST / PATCH / DELETE from the allowed origin", async () => {
    const r = await s.call("/api/chat/messages", {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
    });
    assert.equal(r.status, 204);
    assert.match(r.headers.get("access-control-allow-methods"), /PATCH/);
    assert.match(r.headers.get("access-control-allow-methods"), /DELETE/);
  });
});

describe("HTTP API - rate limiting (BE-07)", () => {
  it("the chat endpoint is limited per minute with a JSON 429; other endpoints keep working", async () => {
    const s = await startServer({ config: testConfig({ limits: { chatPerMinute: 3 } }) });
    try {
      const statuses = [];
      for (let i = 0; i < 5; i += 1) statuses.push((await s.call("/api/chat/messages", { method: "POST", body: { content: `m${i}` } })).status);
      assert.deepEqual(statuses, [201, 201, 201, 429, 429]);
      const limited = await s.call("/api/chat/messages", { method: "POST", body: { content: "again" } });
      assert.equal(limited.json.code, "RATE_LIMITED");
      assert.strictEqual(limited.json.success, false);
      assert.equal((await s.call("/api/chat/conversations")).status, 200);
    } finally { await s.close(); }
  });
});
