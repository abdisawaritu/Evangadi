import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { TRUNCATION_NOTICE, classifyProviderError, createGeminiClient } from "../src/api/chat/ai/gemini.client.js";
import { AppError } from "../src/utils/app-error.js";

const aiConfig = { temperature: 0.4, maxOutputTokens: 100, attemptTimeoutMs: 1000, requestBudgetMs: 10_000, maxRetries: 2 };
const quiet = { warn() {}, info() {}, error() {} };
const ok = (text, extra = {}) => ({ text, candidates: [{ finishReason: "STOP" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 3, thoughtsTokenCount: 2 }, ...extra });
const apiError = (status, message = "RAW PROVIDER TEXT: secret internals") => Object.assign(new Error(message), { name: "ApiError", status });

/** SDK fake: `script` entries are result objects or Errors, consumed in order. */
function fakeSdk(script) {
  const queue = [...script];
  const calls = [];
  return { calls, models: { async generateContent(params) { calls.push(params); const next = queue.shift(); if (next instanceof Error) throw next; return next; } } };
}
function makeClient(script, overrides = {}) {
  const sdk = fakeSdk(script);
  const sleeps = [];
  const client = createGeminiClient({ aiConfig: { ...aiConfig, ...overrides }, sdk, sleep: async (ms) => { sleeps.push(ms); }, random: () => 0, logger: quiet });
  return { client, sdk, sleeps };
}
const input = { history: [{ role: "user", parts: [{ text: "hi" }] }, { role: "model", parts: [{ text: "hello" }] }], message: "next", model: "model-a" };

describe("gemini client - success path", () => {
  it("returns text and token usage (prompt vs completion, BE-10)", async () => {
    const { client } = makeClient([ok("answer 🚀")]);
    const r = await client.generateReply(input);
    assert.equal(r.text, "answer 🚀");
    assert.equal(r.promptTokens, 7);
    assert.equal(r.completionTokens, 5); // candidates 3 + thoughts 2
    assert.equal(r.truncated, false);
  });

  it("sends history + new message, the model, system prompt, timeout and abort signal", async () => {
    const { client, sdk } = makeClient([ok("x")]);
    await client.generateReply(input);
    const call = sdk.calls[0];
    assert.equal(call.model, "model-a");
    assert.deepEqual(call.contents.map((c) => c.role), ["user", "model", "user"]);
    assert.equal(call.contents[2].parts[0].text, "next");
    assert.ok(call.config.systemInstruction.length > 50);
    assert.equal(call.config.httpOptions.timeout, 1000);
    assert.ok(call.config.abortSignal instanceof AbortSignal);
    assert.equal(call.config.maxOutputTokens, 100);
  });

  it("appends a notice when the reply was cut off by the token limit", async () => {
    const { client } = makeClient([ok("partial", { candidates: [{ finishReason: "MAX_TOKENS" }] })]);
    const r = await client.generateReply(input);
    assert.ok(r.text.endsWith(TRUNCATION_NOTICE));
    assert.equal(r.truncated, true);
  });
});

describe("gemini client - blocked / empty replies are reported, not retried", () => {
  it("promptFeedback.blockReason -> 422 AI_BLOCKED", async () => {
    const { client, sdk } = makeClient([{ text: "", candidates: [], promptFeedback: { blockReason: "SAFETY" } }]);
    await assert.rejects(client.generateReply(input), (e) => e.status === 422 && e.code === "AI_BLOCKED");
    assert.equal(sdk.calls.length, 1);
  });
  it("finishReason SAFETY with no text -> 422 AI_BLOCKED", async () => {
    const { client } = makeClient([{ text: "", candidates: [{ finishReason: "SAFETY" }] }]);
    await assert.rejects(client.generateReply(input), (e) => e.code === "AI_BLOCKED");
  });
  it("empty text without a reason -> 502 AI_EMPTY_RESPONSE", async () => {
    const { client } = makeClient([{ text: "  ", candidates: [{ finishReason: "STOP" }] }]);
    await assert.rejects(client.generateReply(input), (e) => e.status === 502 && e.code === "AI_EMPTY_RESPONSE");
  });
});

describe("gemini client - retry policy (BE-05)", () => {
  it("retries a 503 and then succeeds", async () => {
    const { client, sdk, sleeps } = makeClient([apiError(503), apiError(503), ok("finally")]);
    assert.equal((await client.generateReply(input)).text, "finally");
    assert.equal(sdk.calls.length, 3);
    assert.equal(sleeps.length, 2);
    assert.ok(sleeps[1] > sleeps[0], "exponential back-off");
  });
  it("gives up after maxRetries and reports a friendly 503 without provider text", async () => {
    const { client, sdk } = makeClient([apiError(503), apiError(503), apiError(503), ok("never")]);
    await assert.rejects(client.generateReply(input), (e) => {
      assert.equal(e.status, 503);
      assert.equal(e.code, "AI_UNAVAILABLE");
      assert.ok(!/RAW PROVIDER TEXT|secret/.test(e.message), "raw provider text must not reach the user");
      return true;
    });
    assert.equal(sdk.calls.length, 3); // 1 + maxRetries(2)
  });
  it("retries 429 and network failures", async () => {
    const net = new TypeError("fetch failed");
    const { client, sdk } = makeClient([apiError(429), net, ok("ok")]);
    assert.equal((await client.generateReply(input)).text, "ok");
    assert.equal(sdk.calls.length, 3);
  });
  it("does NOT retry 400 / 401 / 403 / 404 / other 5xx", async () => {
    for (const [status, code, http] of [[400, "AI_REQUEST_REJECTED", 422], [401, "AI_MISCONFIGURED", 502], [403, "AI_MISCONFIGURED", 502], [404, "AI_MISCONFIGURED", 502], [500, "AI_UNAVAILABLE", 503]]) {
      const { client, sdk } = makeClient([apiError(status), ok("never")]);
      await assert.rejects(client.generateReply(input), (e) => e.code === code && e.status === http, `status ${status}`);
      assert.equal(sdk.calls.length, 1, `status ${status} must not be retried`);
    }
  });
  it("maps a timeout (AbortError) to 504 and retries it within budget", async () => {
    const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
    const { client, sdk } = makeClient([abort, ok("recovered")]);
    assert.equal((await client.generateReply(input)).text, "recovered");
    assert.equal(sdk.calls.length, 2);
    const { client: c2 } = makeClient([abort, abort, abort]);
    await assert.rejects(c2.generateReply(input), (e) => e.status === 504 && e.code === "AI_TIMEOUT");
  });
  it("never exceeds the total time budget: no further attempt when the budget is spent", async () => {
    let t = 0;
    const sdk = fakeSdk([apiError(503), apiError(503), ok("too late")]);
    const client = createGeminiClient({
      aiConfig: { ...aiConfig, requestBudgetMs: 3_000 },
      sdk,
      now: () => t,
      sleep: async (ms) => { t += ms + 1_500; }, // each back-off + attempt eats the budget
      random: () => 0,
      logger: quiet,
    });
    await assert.rejects(client.generateReply(input), (e) => e instanceof AppError);
    assert.ok(sdk.calls.length < 3, `made ${sdk.calls.length} attempts, expected the budget to stop it earlier`);
  });
});

describe("classifyProviderError", () => {
  it("keeps the original error as `cause` for server-side logs only", () => {
    const original = apiError(503, "internal detail");
    const { error } = classifyProviderError(original);
    assert.equal(error.cause, original);
    assert.ok(!error.message.includes("internal detail"));
  });
  it("unknown errors become a generic 502", () => {
    const { retryable, error } = classifyProviderError(new Error("weird"));
    assert.equal(retryable, false);
    assert.equal(error.status, 502);
  });
});
