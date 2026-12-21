import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseId,
  validateCreateConversation,
  validateListQuery,
  validateSendMessage,
  validateUpdateConversation,
} from "../src/api/chat/validations/chat.validation.js";
import { AppError } from "../src/utils/app-error.js";

const limits = { maxMessageChars: 50, allowedModels: ["model-a", "model-b"] };
const is400 = (fn) => assert.throws(fn, (e) => e instanceof AppError && e.status === 400 && e.code === "VALIDATION_ERROR");

describe("validateSendMessage (BE-04)", () => {
  it("accepts and trims valid input", () => {
    assert.deepEqual(validateSendMessage({ content: "  hi 😀  " }, limits), { content: "hi 😀" });
  });
  it("accepts optional conversationId, clientId and model", () => {
    const out = validateSendMessage({ content: "x", conversationId: 7, clientId: "abc12345-def", model: "model-b" }, limits);
    assert.deepEqual(out, { content: "x", conversationId: 7, clientId: "abc12345-def", model: "model-b" });
  });
  it("rejects missing, null, numeric, object and blank content with 400 (not 500)", () => {
    for (const body of [{}, { content: null }, { content: 123 }, { content: { a: 1 } }, { content: "   " }, { content: "" }]) {
      is400(() => validateSendMessage(body, limits));
    }
  });
  it("treats a missing body (no JSON content-type) as an empty object -> 400", () => {
    is400(() => validateSendMessage(undefined, limits));
    is400(() => validateSendMessage(null, limits));
  });
  it("rejects a non-object body (array / string)", () => {
    is400(() => validateSendMessage([], limits));
    is400(() => validateSendMessage("hello", limits));
  });
  it("rejects messages over the limit, with a helpful message", () => {
    assert.throws(() => validateSendMessage({ content: "a".repeat(51) }, limits), /too long.*limit is 50/i);
    assert.doesNotThrow(() => validateSendMessage({ content: "a".repeat(50) }, limits));
  });
  it("rejects bad ids, bad clientIds and unknown models", () => {
    is400(() => validateSendMessage({ content: "x", conversationId: 0 }, limits));
    is400(() => validateSendMessage({ content: "x", conversationId: "abc" }, limits));
    is400(() => validateSendMessage({ content: "x", conversationId: -3 }, limits));
    is400(() => validateSendMessage({ content: "x", clientId: "short" }, limits));
    is400(() => validateSendMessage({ content: "x", clientId: "has spaces here!" }, limits));
    is400(() => validateSendMessage({ content: "x", model: "not-allowed" }, limits));
  });
});

describe("conversation validators", () => {
  it("create: optional title/model, validated", () => {
    assert.deepEqual(validateCreateConversation({}, limits), {});
    assert.deepEqual(validateCreateConversation({ title: "  My  chat ", model: "model-a" }, limits), { title: "My chat", model: "model-a" });
    is400(() => validateCreateConversation({ title: "   " }, limits));
    is400(() => validateCreateConversation({ title: "x".repeat(201) }, limits));
    is400(() => validateCreateConversation({ model: "nope" }, limits));
  });
  it("update: needs at least one valid field; model may be reset with null", () => {
    is400(() => validateUpdateConversation({}, limits));
    assert.deepEqual(validateUpdateConversation({ title: "New name" }, limits), { title: "New name" });
    assert.deepEqual(validateUpdateConversation({ model: null }, limits), { model: null });
    is400(() => validateUpdateConversation({ title: 5 }, limits));
  });
  it("parseId accepts digits only", () => {
    assert.equal(parseId("42"), 42);
    for (const bad of ["0", "-1", "1.5", "abc", "", "9999999999999999999", "1; DROP TABLE x"]) is400(() => parseId(bad));
  });
});

describe("validateListQuery", () => {
  it("defaults", () => assert.deepEqual(validateListQuery({}), { q: "", limit: 50, offset: 0 }));
  it("parses and trims", () => assert.deepEqual(validateListQuery({ q: "  node ", limit: "10", offset: "20" }), { q: "node", limit: 10, offset: 20 }));
  it("rejects bad values", () => {
    is400(() => validateListQuery({ limit: "0" }));
    is400(() => validateListQuery({ limit: "101" }));
    is400(() => validateListQuery({ limit: "abc" }));
    is400(() => validateListQuery({ offset: "-1" }));
    is400(() => validateListQuery({ q: "x".repeat(101) }));
    is400(() => validateListQuery({ q: ["a", "b"] }));
  });
});
