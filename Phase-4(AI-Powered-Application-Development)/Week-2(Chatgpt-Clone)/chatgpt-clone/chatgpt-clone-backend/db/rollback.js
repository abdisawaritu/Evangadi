// Rollback of migration 001.   Usage:  npm run migrate:rollback
//
// Restores the OLD single-table layout WITHOUT deleting anything:
//     legacy_messages  -> conversations      (the original table, as it was before migrating)
//     conversations    -> conversations_v2   (the new chats table, kept)
//     messages         -> messages_v2        (the new messages table, kept - includes chats
//                                             created after the migration)
// and removes the bookkeeping row so `npm run migrate` can be run again later
// (it refuses to run again while *_v2 tables exist, to avoid overwriting them).
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfigFromProcess } from "../config/env.js";
import { createConnection } from "./db.config.js";

async function exists(conn, database, table) {
  const [rows] = await conn.query(
    "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? LIMIT 1",
    [database, table],
  );
  return rows.length > 0;
}

export async function rollback(conn, database, logger = console) {
  const name = "001_conversations_and_messages";
  const [[applied]] = await conn.query("SELECT COUNT(*) AS n FROM schema_migrations WHERE name = ?", [name]);
  if (Number(applied.n) === 0) throw new Error(`${name} is not recorded as applied; nothing to roll back.`);
  if (!(await exists(conn, database, "legacy_messages"))) {
    throw new Error("`legacy_messages` does not exist, so there is no old layout to restore.");
  }
  for (const t of ["conversations_v2", "messages_v2"]) {
    if (await exists(conn, database, t)) throw new Error(`\`${t}\` already exists; refusing to overwrite it.`);
  }

  // One atomic statement. InnoDB keeps the messages -> conversations foreign key valid across renames.
  await conn.query(
    "RENAME TABLE messages TO messages_v2, conversations TO conversations_v2, legacy_messages TO conversations",
  );
  await conn.query("DELETE FROM schema_migrations WHERE name = ?", [name]);
  logger.log("Rolled back. Old layout restored as `conversations`; new tables kept as `conversations_v2` / `messages_v2`.");
}

async function main() {
  const config = loadConfigFromProcess({ requireAiKey: false });
  const conn = await createConnection(config.db);
  try {
    await rollback(conn, config.db.database);
  } finally {
    await conn.end();
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().then(
    () => process.exit(0),
    (error) => {
      console.error(`Rollback failed: ${error.message}`);
      process.exit(1);
    },
  );
}
