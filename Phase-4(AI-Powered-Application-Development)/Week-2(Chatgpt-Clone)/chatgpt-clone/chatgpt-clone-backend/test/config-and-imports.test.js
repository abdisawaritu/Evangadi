import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../config/env.js";
import { findImportProblems } from "../test-support/import-check.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("configuration (BE-12, BE-08)", () => {
  it("requires the API key, with a message that does not echo any secret", () => {
    assert.throws(() => loadConfig({ DB_PASSWORD: "super-secret-db-pass" }), (e) => {
      assert.equal(e.code, "INVALID_CONFIG");
      assert.match(e.message, /GEMINI_API_KEY/);
      assert.ok(!e.message.includes("super-secret-db-pass"));
      return true;
    });
    assert.doesNotThrow(() => loadConfig({}, { requireAiKey: false }));
  });

  it("applies sane defaults (CORS list, port, limits, retry budget)", () => {
    const c = loadConfig({ GEMINI_API_KEY: "k" });
    assert.equal(c.port, 3000);
    assert.ok(c.corsOrigins.includes("http://localhost:5173"));
    assert.equal(c.ai.defaultModel, "gemini-3.5-flash-lite");
    assert.deepEqual(c.ai.allowedModels, ["gemini-3.5-flash-lite"]);
    assert.ok(c.ai.requestBudgetMs >= c.ai.attemptTimeoutMs);
    assert.equal(c.limits.maxMessageChars, 32_000);
  });

  it("reads PORT, CORS_ORIGIN, GEMINI_MODELS from the environment; the default model is always allowed", () => {
    const c = loadConfig({ GEMINI_API_KEY: "k", PORT: "4100", CORS_ORIGIN: "https://a.example, https://b.example", GEMINI_MODEL: "m1", GEMINI_MODELS: "m2,m3,m1" });
    assert.equal(c.port, 4100);
    assert.deepEqual(c.corsOrigins, ["https://a.example", "https://b.example"]);
    assert.deepEqual(c.ai.allowedModels, ["m1", "m2", "m3"]);
  });

  it("blank numeric settings use the default; a SET-but-malformed number is a startup error (typos are not hidden)", () => {
    const c = loadConfig({ GEMINI_API_KEY: "k", PORT: "  ", DB_PORT: "" });
    assert.equal(c.port, 3000);
    assert.equal(c.db.port, 3306);

    for (const bad of ["abc", "30OO", "3000.5", "-1", "99999", "1e3"]) {
      assert.throws(() => loadConfig({ GEMINI_API_KEY: "k", PORT: bad }), (e) => {
        assert.equal(e.code, "INVALID_CONFIG");
        assert.match(e.message, /PORT must be a whole number/);
        assert.ok(!e.message.includes(bad), "the offending value must not be echoed");
        return true;
      }, `PORT=${bad}`);
    }
  });

  it("reports every bad number at once", () => {
    assert.throws(() => loadConfig({ GEMINI_API_KEY: "k", GEMINI_MAX_RETRIES: "-4", MAX_MESSAGE_CHARS: "x", DB_PORT: "nope" }), (e) => {
      assert.match(e.message, /GEMINI_MAX_RETRIES/);
      assert.match(e.message, /MAX_MESSAGE_CHARS/);
      assert.match(e.message, /DB_PORT/);
      return true;
    });
  });

  it("a request budget shorter than one attempt is rejected (it could never succeed)", () => {
    assert.throws(
      () => loadConfig({ GEMINI_API_KEY: "k", GEMINI_TIMEOUT_MS: "30000", GEMINI_REQUEST_BUDGET_MS: "5000" }),
      /GEMINI_REQUEST_BUDGET_MS/,
    );
    const ok = loadConfig({ GEMINI_API_KEY: "k", GEMINI_TIMEOUT_MS: "30000", GEMINI_REQUEST_BUDGET_MS: "90000" });
    assert.ok(ok.ai.requestBudgetMs >= ok.ai.attemptTimeoutMs);
  });
});

// ---- static import check (BE-13 / FE-01 class of bug) ----------------------------------------------
describe("static import hygiene (deploy readiness)", () => {
  it("every relative import in the backend resolves with EXACT filename case and no stray whitespace", () => {
    assert.deepEqual(findImportProblems(root, { ignore: ["test-support", "config-and-imports.test.js"] }), []);
  });

  it("the checker really catches the two bugs that used to be in this project", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "import-check-"));
    try {
      fs.mkdirSync(path.join(dir, "controller"));
      fs.writeFileSync(path.join(dir, "controller", "chat.controller.js"), "export const x = 1;\n");
      // 1) trailing space inside the specifier (the old chat.routes.js bug)
      fs.writeFileSync(path.join(dir, "a.js"), 'import { x } from "./controller/chat.controller.js ";\n');
      // 2) wrong letter case (the old App.jsx "Sidebar" vs "SideBar" bug)
      fs.mkdirSync(path.join(dir, "SideBar"));
      fs.writeFileSync(path.join(dir, "SideBar", "SideBar.js"), "export default 1;\n");
      fs.writeFileSync(path.join(dir, "b.js"), 'import S from "./Sidebar/Sidebar";\n');
      // 3) a correct import must NOT be reported
      fs.writeFileSync(path.join(dir, "ok.js"), 'import { x } from "./controller/chat.controller.js";\nimport S from "./SideBar/SideBar";\n');

      const problems = findImportProblems(dir);
      assert.ok(problems.some((p) => p.startsWith("a.js") && /whitespace/.test(p)), problems.join("\n"));
      assert.ok(problems.some((p) => p.startsWith("b.js") && /case|resolve/.test(p)), problems.join("\n"));
      assert.ok(!problems.some((p) => p.startsWith("ok.js")), problems.join("\n"));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
