import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createChatService } from "../src/api/chat/services/chat.services.js";
import { AppError } from "../src/utils/app-error.js";
import { createFakeAi, createFakeRepository, testConfig } from "../test-support/fakes.js";

function setup(script = [], configOverrides) {
  const repository = createFakeRepository();
  const ai = createFakeAi(script);
  const config = testConfig(configOverrides);
  return { repository, ai, config, service: createChatService({ repository, ai, config }) };
}

describe("sendMessage - new chat", () => {
  it("creates the chat together with the first exchange and titles it from the message", async () => {
    const { service, repository } = setup(["Hello!"]);
    const r = await service.sendMessage({ content: "How do I deploy an Express app?" });
    assert.equal(r.replayed, false);
    assert.equal(r.conversation.title, "How do I deploy an Express app?");
    assert.deepEqual([r.userMessage.role, r.assistantMessage.role], ["user", "assistant"]);
    assert.equal(repository.state.conversations.length, 1);
    assert.equal(repository.state.messages.length, 2);
  });

  it("the model sees NO history for a new chat (context cannot leak between chats - XX-01)", async () => {
    const { service, ai } = setup();
    await service.sendMessage({ content: "My name is Zed" });
    await service.sendMessage({ content: "What is my name?" }); // a different NEW chat
    assert.deepEqual(ai.calls[1].history, []);
  });

  it("stores and returns emoji intact (BE-01 at the service level)", async () => {
    const { service } = setup(["Done 🚀🎉 — ünïcödé ✓"]);
    const r = await service.sendMessage({ content: "Say it with an emoji 😀" });
    assert.equal(r.userMessage.content, "Say it with an emoji 😀");
    assert.equal(r.assistantMessage.content, "Done 🚀🎉 — ünïcödé ✓");
  });
});

describe("sendMessage - existing chat", () => {
  it("sends the chat's earlier turns to the model (memory works)", async () => {
    const { service, ai } = setup(["Nice to meet you, Zed", "Your name is Zed"]);
    const first = await service.sendMessage({ content: "My name is Zed" });
    await service.sendMessage({ conversationId: first.conversation.id, content: "What is my name?" });
    assert.deepEqual(ai.calls[1].history.map((t) => `${t.role}:${t.parts[0].text}`), ["user:My name is Zed", "model:Nice to meet you, Zed"]);
    assert.equal(ai.calls[1].message, "What is my name?");
  });

  it("ignores legacy-style orphan messages already stored in the chat (BE-02)", async () => {
    const { service, repository, ai } = setup();
    const conv = await repository.createConversation({ title: "Imported", model: null });
    const add = (role, content) => repository.state.messages.push({ id: repository.state.nextMessageId++, conversationId: conv.id, role, content, createdAt: "x" });
    add("user", "orphan: reply with a rocket emoji"); // never answered
    add("user", "what is express?");
    add("assistant", "Express is a web framework.");
    add("user", "dangling at the end");
    await service.sendMessage({ conversationId: conv.id, content: "thanks" });
    assert.deepEqual(ai.calls[0].history.map((t) => t.parts[0].text), ["what is express?", "Express is a web framework."]);
  });

  it("keeps a custom title; only the default 'New chat' title is replaced", async () => {
    const { service, repository } = setup();
    const conv = await repository.createConversation({ title: "My custom title", model: null });
    const r = await service.sendMessage({ conversationId: conv.id, content: "hello there" });
    assert.equal(r.conversation.title, "My custom title");
    const fresh = await repository.createConversation({ title: "New chat", model: null });
    const r2 = await service.sendMessage({ conversationId: fresh.id, content: "hello there" });
    assert.equal(r2.conversation.title, "hello there");
  });

  it("404s for a chat that does not exist", async () => {
    const { service } = setup();
    await assert.rejects(service.sendMessage({ conversationId: 999, content: "hi" }), (e) => e.status === 404);
  });

  it("maps 'chat deleted while the AI was replying' to 404 and stores nothing", async () => {
    const { service, repository } = setup();
    const conv = await repository.createConversation({ title: "New chat", model: null });
    const realSave = repository.saveExchange.bind(repository);
    repository.saveExchange = async (args) => {
      await repository.deleteConversation(conv.id); // deleted mid-flight
      return realSave(args);
    };
    await assert.rejects(service.sendMessage({ conversationId: conv.id, content: "hi" }), (e) => e.status === 404);
    assert.equal(repository.state.messages.length, 0);
  });
});

describe("sendMessage - failure leaves NO orphan rows (BE-02, Critical)", () => {
  it("AI failure: nothing is stored at all", async () => {
    const providerDown = new AppError(503, "AI_UNAVAILABLE", "busy");
    const { service, repository } = setup([providerDown]);
    await assert.rejects(service.sendMessage({ content: "will fail" }), (e) => e.code === "AI_UNAVAILABLE");
    assert.equal(repository.state.messages.length, 0);
    assert.equal(repository.state.conversations.length, 0);
  });

  it("AI failure in an existing chat leaves the chat exactly as it was", async () => {
    const { service, repository } = setup(["ok", new AppError(503, "AI_UNAVAILABLE", "busy")]);
    const first = await service.sendMessage({ content: "first" });
    await assert.rejects(service.sendMessage({ conversationId: first.conversation.id, content: "second" }));
    assert.equal(repository.state.messages.length, 2);
    assert.deepEqual(repository.state.messages.map((m) => m.role), ["user", "assistant"]);
  });

  it("database failure while saving: reported as a safe 500, nothing stored", async () => {
    const { service, repository } = setup();
    repository.failNextSave = Object.assign(new Error("Incorrect string value: '\\xF0' SENSITIVE SQL TEXT"), { code: "ER_TRUNCATED_WRONG_VALUE_FOR_FIELD" });
    await assert.rejects(service.sendMessage({ content: "hi" }), (e) => {
      assert.equal(e.status, 500);
      assert.equal(e.code, "SAVE_FAILED");
      assert.ok(!/SENSITIVE|Incorrect string/.test(e.message));
      return true;
    });
    assert.equal(repository.state.messages.length, 0);
  });
});

describe("sendMessage - idempotent retries (client_id)", () => {
  it("a retry with the same clientId returns the stored exchange and does NOT call the AI again", async () => {
    const { service, ai, repository } = setup();
    const a = await service.sendMessage({ content: "once", clientId: "client-abc-123" });
    const b = await service.sendMessage({ content: "once", clientId: "client-abc-123" });
    assert.equal(b.replayed, true);
    assert.equal(b.assistantMessage.id, a.assistantMessage.id);
    assert.equal(ai.calls.length, 1);
    assert.equal(repository.state.messages.length, 2);
  });

  it("two simultaneous sends with the same clientId are serialised into one exchange", async () => {
    const { service, ai, repository } = setup();
    const [a, b] = await Promise.all([
      service.sendMessage({ content: "race", clientId: "client-race-1" }),
      service.sendMessage({ content: "race", clientId: "client-race-1" }),
    ]);
    assert.equal(ai.calls.length, 1);
    assert.equal(repository.state.messages.length, 2);
    assert.equal(a.assistantMessage.id, b.assistantMessage.id);
  });
});

describe("sendMessage - concurrency in one chat", () => {
  it("two simultaneous sends never interleave: the second sees the first's reply in its history", async () => {
    const { service, ai, repository } = setup();
    const conv = await repository.createConversation({ title: "Chat", model: null });
    await Promise.all([
      service.sendMessage({ conversationId: conv.id, content: "first" }),
      service.sendMessage({ conversationId: conv.id, content: "second" }),
    ]);
    assert.deepEqual(repository.state.messages.map((m) => m.role), ["user", "assistant", "user", "assistant"]);
    assert.equal(ai.calls[1].history.length, 2, "second request must see the first exchange");
  });
});

describe("model selection", () => {
  it("uses the default model, a per-chat model, and a per-request model", async () => {
    const { service, ai, repository } = setup();
    await service.sendMessage({ content: "a" });
    assert.equal(ai.calls[0].model, "model-a"); // default
    const conv = await repository.createConversation({ title: "New chat", model: "model-b" });
    await service.sendMessage({ conversationId: conv.id, content: "b" });
    assert.equal(ai.calls[1].model, "model-b"); // stored on the chat
    await service.sendMessage({ conversationId: conv.id, content: "c", model: "model-a" });
    assert.equal(ai.calls[2].model, "model-a"); // explicit
  });

  it("falls back to the default when a stored model is no longer allowed", async () => {
    const { service, ai, repository } = setup();
    const conv = await repository.createConversation({ title: "New chat", model: "retired-model" });
    await service.sendMessage({ conversationId: conv.id, content: "x" });
    assert.equal(ai.calls[0].model, "model-a");
  });

  it("exposes the allowed models and the request budget to the UI", () => {
    const { service } = setup();
    const cfg = service.getClientConfig();
    assert.equal(cfg.defaultModel, "model-a");
    assert.deepEqual(cfg.models.map((m) => m.id), ["model-a", "model-b"]);
    assert.ok(cfg.requestBudgetMs >= 1000);
    assert.ok(cfg.maxMessageChars > 0);
  });
});

describe("conversation management", () => {
  it("lists newest first, searches titles AND message text, renames, deletes", async () => {
    const { service } = setup(["pasta reply", "node reply"]);
    const a = await service.sendMessage({ content: "recipe for pasta" });
    const b = await service.sendMessage({ content: "explain node streams" });
    const all = await service.listConversations({ q: "", limit: 50, offset: 0 });
    assert.deepEqual(all.conversations.map((c) => c.id), [b.conversation.id, a.conversation.id]);

    const byTitle = await service.listConversations({ q: "streams", limit: 50, offset: 0 });
    assert.deepEqual(byTitle.conversations.map((c) => c.id), [b.conversation.id]);
    const byBody = await service.listConversations({ q: "pasta reply", limit: 50, offset: 0 });
    assert.deepEqual(byBody.conversations.map((c) => c.id), [a.conversation.id]);

    const renamed = await service.updateConversation(a.conversation.id, { title: "Dinner ideas" });
    assert.equal(renamed.title, "Dinner ideas");

    await service.deleteConversation(a.conversation.id);
    await assert.rejects(service.getConversation(a.conversation.id), (e) => e.status === 404);
    await assert.rejects(service.deleteConversation(a.conversation.id), (e) => e.status === 404);
    await assert.rejects(service.updateConversation(12345, { title: "x" }), (e) => e.status === 404);
  });

  it("getConversation returns the chat with its messages in order", async () => {
    const { service } = setup();
    const r = await service.sendMessage({ content: "hello" });
    const { conversation, messages } = await service.getConversation(r.conversation.id);
    assert.equal(conversation.id, r.conversation.id);
    assert.deepEqual(messages.map((m) => m.role), ["user", "assistant"]);
  });
});
