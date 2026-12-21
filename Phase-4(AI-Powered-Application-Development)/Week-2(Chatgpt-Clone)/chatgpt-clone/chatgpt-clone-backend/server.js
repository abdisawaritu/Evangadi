// Entry point:  npm start   (or  npm run dev  for auto-restart)
//
// Pre-flight checks, each failing with a clear message and a NON-ZERO exit code:
//   1. configuration (.env)         2. MySQL reachable        3. no pending migrations
import { loadConfigFromProcess } from "./config/env.js";
import { createPool } from "./db/db.config.js";
import { getPendingMigrationNames, loadMigrations } from "./db/migrate.js";
import { createApp } from "./src/app.js";
import { createGeminiClient } from "./src/api/chat/ai/gemini.client.js";
import { createChatRepository } from "./src/api/chat/repository/chat.repository.js";
import { createChatService } from "./src/api/chat/services/chat.services.js";

const stamp = () => new Date().toISOString();
const logger = {
  info: (...args) => console.log(stamp(), ...args),
  warn: (...args) => console.warn(stamp(), ...args),
  error: (...args) => console.error(stamp(), ...args),
};

function fatal(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

async function main() {
  let config;
  try {
    config = loadConfigFromProcess();
  } catch (error) {
    return fatal(error.message);
  }

  const pool = createPool(config.db);

  let conn;
  try {
    conn = await pool.getConnection();
  } catch (error) {
    return fatal(
      `Cannot connect to MySQL at ${config.db.host}:${config.db.port} as "${config.db.user}" (${error.code ?? error.message}).\n` +
        "Check DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME in chatgpt-clone-backend/.env and that MySQL is running.",
    );
  }

  try {
    const pending = await getPendingMigrationNames(conn, config.db.database, await loadMigrations());
    if (pending.length > 0) {
      conn.release();
      await pool.end();
      return fatal(`The database schema is out of date (pending: ${pending.join(", ")}).\nRun:  npm run migrate`);
    }
  } finally {
    conn.release?.();
  }

  const repository = createChatRepository(pool);
  const ai = createGeminiClient({ aiConfig: config.ai, logger });
  const chatService = createChatService({ repository, ai, config });
  const app = createApp({ config, chatService, healthCheck: () => repository.ping(), logger, requestLog: true });

  const server = app.listen(config.port);
  server.once("listening", () => {
    logger.info(`API ready on http://localhost:${server.address().port}  (model: ${config.ai.defaultModel}, db: ${config.db.database})`);
  });
  server.once("error", (error) => {
    if (error.code === "EADDRINUSE") {
      return fatal(`Port ${config.port} is already in use. Stop the other process or set PORT in .env.`);
    }
    return fatal(`Server error: ${error.message}`);
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received - shutting down`);
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("unhandledRejection", (reason) => logger.error("Unhandled rejection:", reason));
}

main().catch((error) => fatal(`Unexpected start-up failure: ${error.message}`));
