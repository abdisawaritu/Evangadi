import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_TITLE, buildHistory, createKeyedMutex, deriveTitle, escapeLike } from "../src/utils/chat-utils.js";

const u = (content) => ({ role: "user", content });
const a = (content) => ({ role: "assistant", content });
const texts = (history) => history.map((t) => `${t.role}:${t.parts[0].text}`);

describe("buildHistory (BE-02 / BE-06: orphans never reach the model)", () => {
  it("keeps clean alternating pairs in order", () => {
    assert.deepEqual(texts(buildHistory([u("q1"), a("a1"), u("q2"), a("a2")])), ["user:q1", "model:a1", "user:q2", "model:a2"]);
  });

  it("drops an orphan user message that is followed by another user message", () => {
    // exactly the shape found in the legacy data (ids 58, 59, 60)
    assert.deepEqual(texts(buildHistory([u("what express is ?"), u("what programming language is ?"), a("answer")])), [
      "user:what programming language is ?",
      "model:answer",
    ]);
  });

  it("drops a trailing unanswered user message", () => {
    assert.deepEqual(texts(buildHistory([u("q1"), a("a1"), u("dangling")])), ["user:q1", "model:a1"]);
  });

  it("ignores an assistant message with no user message before it", () => {
    assert.deepEqual(texts(buildHistory([a("stray"), u("q"), a("a")])), ["user:q", "model:a"]);
  });

  it("skips empty/blank content and returns [] for no messages", () => {
    assert.deepEqual(buildHistory([]), []);
    assert.deepEqual(texts(buildHistory([u("  "), u("q"), a("a")])), ["user:q", "model:a"]);
  });

  it("only considers the most recent `limit` messages", () => {
    const many = [u("old1"), a("old2"), u("q3"), a("a3"), u("q4"), a("a4")];
    assert.deepEqual(texts(buildHistory(many, 4)), ["user:q3", "model:a3", "user:q4", "model:a4"]);
  });

  it("always starts with a user turn and strictly alternates", () => {
    const messy = [a("x"), u("1"), u("2"), a("3"), a("4"), u("5"), a("6"), u("7")];
    const roles = buildHistory(messy).map((t) => t.role);
    assert.equal(roles[0], "user");
    roles.forEach((r, i) => assert.equal(r, i % 2 === 0 ? "user" : "model"));
  });
});

describe("deriveTitle", () => {
  it("returns short text unchanged", () => assert.equal(deriveTitle("How do I use Express?"), "How do I use Express?"));
  it("collapses whitespace/newlines", () => assert.equal(deriveTitle("  hello \n\n  world  "), "hello world"));
  it("truncates long text at a word boundary with an ellipsis", () => {
    const t = deriveTitle("Explain how database indexes work in relational databases and when not to use them", 40);
    assert.ok(t.endsWith("…"));
    assert.ok(Array.from(t).length <= 41);
    assert.ok(!/\s…$/.test(t));
  });
  it("never cuts an emoji in half", () => {
    const t = deriveTitle("😀".repeat(60), 10);
    assert.equal(Array.from(t.replace("…", "")).length, 10);
    assert.ok(!t.includes("\ufffd"));
  });
  it("uses the raw text when the message is only a code block", () => assert.ok(deriveTitle("```js\nconsole.log(1)\n```").length > 0));
  it("falls back to the default title for empty input", () => assert.equal(deriveTitle("   "), DEFAULT_TITLE));
});

describe("createKeyedMutex", () => {
  it("runs tasks for the same key one at a time, in order", async () => {
    const run = createKeyedMutex();
    const log = [];
    const task = (name, ms) => async () => {
      log.push(`start ${name}`);
      await new Promise((r) => setTimeout(r, ms));
      log.push(`end ${name}`);
      return name;
    };
    const results = await Promise.all([run("k", task("A", 30)), run("k", task("B", 5)), run("k", task("C", 1))]);
    assert.deepEqual(results, ["A", "B", "C"]);
    assert.deepEqual(log, ["start A", "end A", "start B", "end B", "start C", "end C"]);
  });

  it("does not block different keys and survives a failing task", async () => {
    const run = createKeyedMutex();
    const slow = run("x", () => new Promise((r) => setTimeout(() => r("slow"), 40)));
    assert.equal(await run("y", async () => "fast"), "fast");
    await assert.rejects(run("z", async () => { throw new Error("boom"); }), /boom/);
    assert.equal(await run("z", async () => "ok-after-failure"), "ok-after-failure");
    assert.equal(await slow, "slow");
  });
});

describe("escapeLike", () => {
  it("escapes LIKE wildcards so search text is literal", () => assert.equal(escapeLike("100%_done!"), "100!%!_done!!"));
});
