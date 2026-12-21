// REAL MySQL integration tests (opt-in):   RUN_DB_TESTS=1 npm run test:db
//
// Safety rules for these tests (they may run against your development database):
//   * every chat they create has a title starting with "[itest]"
//   * they remember the ids they created and, at the end, delete ONLY those ids
//     (never a WHERE-pattern, never anything that existed before) - messages go with them via ON DELETE CASCADE
//   * they never call Gemini (a fake AI is injected)
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadConfigFromProcess } from "../../config/env.js";
import { createPool } from "../../db/db.config.js";
import { createChatRepository } from "../../src/api/chat/repository/chat.repository.js";
import { createChatService } from "../../src/api/chat/services/chat.services.js";
import { createFakeAi, testConfig } from "../../test-support/fakes.js";

const enabled = process.env.RUN_DB_TESTS === "1";

describe("MySQL repository + service (real database)", { skip: enabled ? false : "set RUN_DB_TESTS=1 to run against MySQL" }, () => {
  let pool;
  let repo;
  const createdIds = [];

  const newChat = async (suffix, model = null) => {
    const c = await repo.createConversation({ title: `[itest] ${suffix}`, model });
    createdIds.push(c.id);
    return c;
  };
  const serviceWith = (script = []) => {
    const ai = createFakeAi(script);
    const base = testConfig();
    const service = createChatService({ repository: repo, ai, config: base });
    return { ai, service };
  };
  /** the service may create chats itself - remember them so cleanup covers them */
  const track = (result) => {
    createdIds.push(result.conversation.id);
    return result;
  };

  before(() => {
    const config = loadConfigFromProcess({ requireAiKey: false });
    pool = createPool(config.db);
    repo = createChatRepository(pool);
  });

  after(async () => {
    if (createdIds.length > 0) {
      await pool.query("DELETE FROM conversations WHERE id IN (?)", [[...new Set(createdIds)]]);
    }
    await pool.end();
  });

  it("connects, and the schema is the migrated one (utf8mb4, FK cascade)", async () => {
    await repo.ping();
    const [cols] = await pool.query(
      "SELECT TABLE_NAME, TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('conversations','messages')",
    );
    for (const row of cols) assert.match(row.TABLE_COLLATION, /^utf8mb4/, `${row.TABLE_NAME} must be utf8mb4`);
    assert.equal(cols.length, 2);
  });

  it("BE-01: emoji and 4-byte characters round-trip through the real database exactly", async () => {
    const chat = await newChat("emoji");
    const user = "Hi 😀 rocket 🚀 family 👨‍👩‍👧 math 𝔘𝔫𝔦𝔠𝔬𝔡𝔢 flag 🇪🇹 café ü";
    const reply = "Done 🚀🎉\n\n```js\nconsole.log('✓ ok 😀');\n```";
    const saved = await repo.saveExchange({ conversationId: chat.id, userContent: user, assistantContent: reply });
    assert.equal(saved.userMessage.content, user);
    assert.equal(saved.assistantMessage.content, reply);
    const reloaded = await repo.listMessages(chat.id, { limit: 10 });
    assert.deepEqual(reloaded.map((m) => m.content), [user, reply]);
  });

  it("BE-01: a very long message with emoji (>64 KB) is stored whole (MEDIUMTEXT)", async () => {
    const chat = await newChat("long");
    const long = "😀 long line of text. ".repeat(4_000); // ~ 100 KB in utf8mb4
    await repo.saveExchange({ conversationId: chat.id, userContent: long, assistantContent: "ok" });
    const [first] = await repo.listMessages(chat.id, { limit: 10 });
    assert.equal(first.content.length, long.length);
    assert.equal(first.content, long);
  });

  it("BE-02: saveExchange is atomic - a failure on the SECOND insert rolls the first one back", async () => {
    // this test provokes the failure with an out-of-range value, which only errors in STRICT mode
    const [[mode]] = await pool.query("SELECT @@sql_mode AS m");
    assert.match(mode.m, /STRICT_(TRANS|ALL)_TABLES/, "the test database must run with a strict sql_mode");
    const chat = await newChat("atomic");
    const marker = `atomic-marker-${Date.now()}`;
    await assert.rejects(
      // negative value violates INT UNSIGNED in strict mode -> the assistant INSERT fails after the user INSERT succeeded
      repo.saveExchange({ conversationId: chat.id, userContent: marker, assistantContent: "x", promptTokens: -1 }),
    );
    const [[row]] = await pool.query("SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ?", [chat.id]);
    assert.equal(Number(row.n), 0, "no orphan user message may remain");
  });

  it("BE-02: saving into a chat that no longer exists fails with a foreign-key error and stores nothing", async () => {
    const [[before]] = await pool.query("SELECT COUNT(*) AS n FROM messages");
    await assert.rejects(repo.saveExchange({ conversationId: 2_000_000_000, userContent: "ghost", assistantContent: "x" }), (e) => e.code === "ER_NO_REFERENCED_ROW_2");
    const [[after]] = await pool.query("SELECT COUNT(*) AS n FROM messages");
    assert.equal(Number(after.n), Number(before.n));
  });

  it("service end-to-end on real MySQL: new chat, memory, failure leaves no rows, emoji reply saved", async () => {
    const { service, ai } = serviceWith(["Nice to meet you 😀", new Error("provider exploded"), "Your name is Zed 🚀"]);
    const first = track(await service.sendMessage({ content: "My name is Zed" }));
    assert.equal(first.conversation.title, "My name is Zed");

    await assert.rejects(service.sendMessage({ conversationId: first.conversation.id, content: "this one fails" }));
    const afterFailure = await repo.listMessages(first.conversation.id, { limit: 50 });
    assert.equal(afterFailure.length, 2, "failed send must not leave an orphan user message");

    const third = await service.sendMessage({ conversationId: first.conversation.id, content: "What is my name?" });
    assert.equal(third.assistantMessage.content, "Your name is Zed 🚀");
    assert.deepEqual(ai.calls[2].history.map((t) => t.parts[0].text), ["My name is Zed", "Nice to meet you 😀"]);
    const stored = await repo.listMessages(first.conversation.id, { limit: 50 });
    assert.deepEqual(stored.map((m) => m.role), ["user", "assistant", "user", "assistant"]);
  });

  it("idempotent retry on real MySQL: same clientId -> same stored exchange, no duplicate rows, no second AI call", async () => {
    const { service, ai } = serviceWith();
    const clientId = `itest-${Date.now()}-retry`;
    const a = track(await service.sendMessage({ content: "retry me", clientId }));
    const b = await service.sendMessage({ content: "retry me", clientId });
    assert.equal(b.replayed, true);
    assert.equal(b.assistantMessage.id, a.assistantMessage.id);
    assert.equal(ai.calls.length, 1);
    const stored = await repo.listMessages(a.conversation.id, { limit: 50 });
    assert.equal(stored.length, 2);
  });

  it("two simultaneous sends in one chat are serialised and stay alternating", async () => {
    const chat = await newChat("race");
    const { service } = serviceWith();
    await Promise.all([service.sendMessage({ conversationId: chat.id, content: "one" }), service.sendMessage({ conversationId: chat.id, content: "two" })]);
    const stored = await repo.listMessages(chat.id, { limit: 50 });
    assert.deepEqual(stored.map((m) => m.role), ["user", "assistant", "user", "assistant"]);
  });

  it("deleting a chat removes its messages (cascade) and nothing else", async () => {
    const chat = await newChat("cascade");
    await repo.saveExchange({ conversationId: chat.id, userContent: "a", assistantContent: "b" });
    const other = await newChat("survivor");
    await repo.saveExchange({ conversationId: other.id, userContent: "keep", assistantContent: "me" });

    assert.equal(await repo.deleteConversation(chat.id), true);
    const [[gone]] = await pool.query("SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ?", [chat.id]);
    assert.equal(Number(gone.n), 0);
    assert.equal((await repo.listMessages(other.id, { limit: 10 })).length, 2);
    assert.equal(await repo.deleteConversation(chat.id), false);
  });

  it("search matches titles and message text, case-insensitively, with wildcards treated literally", async () => {
    const tag = `qz${Date.now()}`;
    const a = await newChat(`${tag} alpha`);
    const b = await newChat(`${tag} beta`);
    await repo.saveExchange({ conversationId: a.id, userContent: `progress is 100% done ${tag}`, assistantContent: "great" });
    await repo.saveExchange({ conversationId: b.id, userContent: `progress is 1000 done ${tag}`, assistantContent: "ok" });

    const byTitle = await repo.listConversations({ q: `${tag.toUpperCase()} ALPHA`, limit: 10, offset: 0 });
    assert.deepEqual(byTitle.conversations.map((c) => c.id), [a.id]);

    const percent = await repo.listConversations({ q: "100% done", limit: 10, offset: 0 });
    assert.ok(percent.conversations.some((c) => c.id === a.id));
    assert.ok(!percent.conversations.some((c) => c.id === b.id), "'%' must be literal, not a wildcard");

    const underscore = await repo.listConversations({ q: `${tag}_`, limit: 10, offset: 0 });
    assert.equal(underscore.conversations.length, 0, "'_' must be literal, not 'any one character'");

    const emojiSearch = await repo.listConversations({ q: "😀 not present anywhere xyz", limit: 10, offset: 0 });
    assert.equal(emojiSearch.conversations.length, 0);
  });

  it("lists newest-activity first with working pagination (hasMore)", async () => {
    const tag = `pg${Date.now()}`;
    const first = await newChat(`${tag} first`);
    const second = await newChat(`${tag} second`);
    const third = await newChat(`${tag} third`);
    await repo.saveExchange({ conversationId: first.id, userContent: "bump", assistantContent: "x" }); // most recent activity

    const page1 = await repo.listConversations({ q: tag, limit: 2, offset: 0 });
    assert.deepEqual(page1.conversations.map((c) => c.id), [first.id, third.id]);
    assert.equal(page1.hasMore, true);
    const page2 = await repo.listConversations({ q: tag, limit: 2, offset: 2 });
    assert.deepEqual(page2.conversations.map((c) => c.id), [second.id]);
    assert.equal(page2.hasMore, false);
  });

  it("rename and model update persist; unknown ids return null", async () => {
    const chat = await newChat("rename");
    const renamed = await repo.updateConversation(chat.id, { title: "[itest] renamed 🚀", model: "some-model" });
    assert.equal(renamed.title, "[itest] renamed 🚀");
    assert.equal(renamed.model, "some-model");
    assert.equal(await repo.updateConversation(2_000_000_000, { title: "x" }), null);
  });

  it("timestamps come back as real dates", async () => {
    const chat = await newChat("dates");
    assert.ok(chat.createdAt instanceof Date && !Number.isNaN(chat.createdAt.getTime()));
  });
});
