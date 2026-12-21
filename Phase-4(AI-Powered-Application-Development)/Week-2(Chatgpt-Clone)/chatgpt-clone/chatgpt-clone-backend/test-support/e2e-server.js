// TEST-ONLY server for the browser end-to-end tests (chatgpt-clone-frontend/e2e).
//
//   * the REAL Express app, routes, validation, service and MySQL repository
//   * a scripted FAKE AI instead of Gemini  -> no API key, no quota, deterministic replies
//   * a small control API under /__e2e (failure injection, delay, call log) that exists ONLY here
//
// It never reads .env: the database must be passed explicitly through DB_* environment variables,
// and it refuses to run against the development MAMP port unless E2E_ALLOW_REAL_DB=1.
import express from "express";
import { loadConfig } from "../config/env.js";
import { createPool } from "../db/db.config.js";
import { createApp } from "../src/app.js";
import { createChatRepository } from "../src/api/chat/repository/chat.repository.js";
import { createChatService } from "../src/api/chat/services/chat.services.js";
import { AppError } from "../src/utils/app-error.js";

for (const name of ["DB_HOST", "DB_PORT", "DB_USER", "DB_NAME"]) {
  if (!process.env[name]) {
    console.error(`e2e-server: ${name} must be set explicitly (this server never reads .env).`);
    process.exit(1);
  }
}
if (process.env.DB_PORT === "8889" && process.env.E2E_ALLOW_REAL_DB !== "1") {
  console.error("e2e-server: refusing to run against port 8889 (the development MySQL). Use a disposable database.");
  process.exit(1);
}

const config = loadConfig(
  {
    ...process.env,
    GEMINI_MODEL: "e2e-model-a",
    GEMINI_MODELS: "e2e-model-b",
    RATE_LIMIT_CHAT_PER_MINUTE: process.env.RATE_LIMIT_CHAT_PER_MINUTE ?? "1000",
    RATE_LIMIT_API_PER_MINUTE: process.env.RATE_LIMIT_API_PER_MINUTE ?? "10000",
    CORS_ORIGIN: process.env.CORS_ORIGIN ?? "http://127.0.0.1:4173,http://localhost:4173",
  },
  { requireAiKey: false },
);

const script = { failNext: 0, failMessage: "The AI service is busy right now. Please try again in a moment.", delayMs: 0 };
const calls = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const TABLE = "Here is a table:\n\n| Fruit | Qty | Colour |\n|---|---|---|\n| Apple | 3 | red |\n| Pear | 5 | green |\n\nDone.";
const CODE = "Here is code:\n\n```js\nconst greet = (name) => `Hello, ${name}!`;\nconsole.log(greet('world 😀'));\n```\n\nRun it with `node app.js`.";
const WIDE =
  "Wide content:\n\n" +
  "https://example.com/" + "a-very-long-path-segment-without-any-spaces-".repeat(8) + "end\n\n" +
  "```js\n" + "const aVeryLongLine = " + "'x'.repeat(10) + ".repeat(30) + "'end';\n```\n\n" +
  "A_REALLY_LONG_UNBROKEN_TOKEN_" + "0123456789".repeat(15) + "\n\n" +
  "| c1 | c2 | c3 | c4 | c5 | c6 | c7 | c8 | c9 | c10 |\n|---|---|---|---|---|---|---|---|---|---|\n| " + Array.from({ length: 10 }, (_, i) => `value-number-${i}-is-long`).join(" | ") + " |";
const XSS = 'Click [here](javascript:window.__pwned=1) <img src=x onerror="window.__pwned=1"> <script>window.__pwned=1</script> and [safe](https://example.com).';

const fakeAi = {
  async generateReply({ history, message, model }) {
    calls.push({ model, historyTurns: history.length, message: message.slice(0, 80) });
    if (script.delayMs > 0) await sleep(script.delayMs);
    if (script.failNext > 0) {
      script.failNext -= 1;
      throw new AppError(503, "AI_UNAVAILABLE", script.failMessage);
    }
    const lower = message.toLowerCase();
    let text;
    if (lower.includes("kind:table")) text = TABLE;
    else if (lower.includes("kind:code")) text = CODE;
    else if (lower.includes("kind:wide")) text = WIDE;
    else if (lower.includes("kind:xss")) text = XSS;
    else if (lower.includes("kind:long")) text = Array.from({ length: 40 }, (_, i) => `Paragraph ${i + 1}: lorem ipsum dolor sit amet, consectetur adipiscing elit.`).join("\n\n");
    else text = `You said: "${message.slice(0, 200)}" - turn ${history.length / 2 + 1} on ${model} 😀`;
    return { text, promptTokens: 10, completionTokens: 20, truncated: false };
  },
};

const pool = createPool(config.db);
const repository = createChatRepository(pool);
const chatService = createChatService({ repository, ai: fakeAi, config });
const logger = { info() {}, warn() {}, error: (...args) => console.error("[e2e-server]", ...args) };
const api = createApp({ config, chatService, healthCheck: () => repository.ping(), logger, requestLog: false });

const control = express.Router();
control.use(express.json());
control.post("/script", (req, res) => {
  const { failNext, delayMs, failMessage } = req.body ?? {};
  if (Number.isInteger(failNext)) script.failNext = failNext;
  if (Number.isInteger(delayMs)) script.delayMs = delayMs;
  if (typeof failMessage === "string") script.failMessage = failMessage;
  res.json({ ok: true, script });
});
control.get("/state", (req, res) => res.json({ script, calls }));
control.post("/reset", (req, res) => {
  script.failNext = 0;
  script.delayMs = 0;
  calls.length = 0;
  res.json({ ok: true });
});

const outer = express();
outer.use("/__e2e", control);
outer.use(api);

const server = outer.listen(config.port, "127.0.0.1", () => {
  console.log(`e2e-server ready on http://127.0.0.1:${server.address().port} (db ${config.db.host}:${config.db.port}/${config.db.database}, fake AI)`);
});
server.on("error", (error) => {
  console.error("e2e-server:", error.message);
  process.exit(1);
});
const stop = () => server.close(() => pool.end().finally(() => process.exit(0)));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
