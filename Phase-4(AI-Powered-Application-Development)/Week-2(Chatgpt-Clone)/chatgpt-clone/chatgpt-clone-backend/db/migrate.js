// Migration runner.   Usage:  npm run migrate
//
// * Migrations are separate from server start-up: the server only CHECKS for pending
//   migrations and refuses to start (with instructions) if any are pending.
// * An advisory lock stops two runners from migrating at once.
// * DDL in MySQL auto-commits, so each migration is written to be safely re-runnable.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadConfigFromProcess } from "../config/env.js";
import { createConnection } from "./db.config.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.join(here, "migrations");
export const SCHEMA_FILE = path.join(here, "schema.sql");
export const BACKUP_DIR = path.join(here, "..", "backups");

const consoleLogger = {
  info: (message) => console.log(message),
  warn: (message) => console.warn(message),
};

/** Split schema.sql into executable statements (comments removed). */
export async function readSchemaStatements(file = SCHEMA_FILE) {
  const sql = await fs.readFile(file, "utf8");
  return sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

export async function loadMigrations(dir = MIGRATIONS_DIR) {
  const files = (await fs.readdir(dir)).filter((f) => /^\d+_.+\.js$/.test(f)).sort();
  const migrations = [];
  for (const file of files) {
    const mod = await import(pathToFileURL(path.join(dir, file)).href);
    migrations.push({ name: mod.name, up: mod.up });
  }
  return migrations;
}

export async function getAppliedNames(conn, database) {
  const [tables] = await conn.query(
    "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'schema_migrations' LIMIT 1",
    [database],
  );
  if (tables.length === 0) return new Set();
  const [rows] = await conn.query("SELECT name FROM schema_migrations");
  return new Set(rows.map((r) => r.name));
}

/** Names of migrations that have not been applied yet (read-only; used at server start-up). */
export async function getPendingMigrationNames(conn, database, migrations) {
  const applied = await getAppliedNames(conn, database);
  return migrations.map((m) => m.name).filter((n) => !applied.has(n));
}

export async function runMigrations(conn, { database, logger = consoleLogger, backupDir = BACKUP_DIR } = {}) {
  const [[lock]] = await conn.query("SELECT GET_LOCK('chatgpt_clone_migrate', 15) AS got");
  if (Number(lock.got) !== 1) throw new Error("Another migration is running (could not get the lock). Try again shortly.");

  try {
    const schemaStatements = await readSchemaStatements();
    // The bookkeeping table is created first, using the first statement of schema.sql.
    await conn.query(schemaStatements[0]);

    const migrations = await loadMigrations();
    const applied = await getAppliedNames(conn, database);
    const pending = migrations.filter((m) => !applied.has(m.name));

    if (pending.length === 0) {
      logger.info("Database is up to date - no migrations to run.");
      return [];
    }
    for (const migration of pending) {
      logger.info(`Applying ${migration.name} ...`);
      await migration.up({ conn, logger, backupDir, database, schemaStatements });
      await conn.query("INSERT IGNORE INTO schema_migrations (name) VALUES (?)", [migration.name]);
      logger.info(`Applied ${migration.name}.`);
    }
    return pending.map((m) => m.name);
  } finally {
    await conn.query("SELECT RELEASE_LOCK('chatgpt_clone_migrate')");
  }
}

async function main() {
  const config = loadConfigFromProcess({ requireAiKey: false });
  const conn = await createConnection(config.db);
  try {
    await runMigrations(conn, { database: config.db.database });
  } finally {
    await conn.end();
  }
}

const invokedDirectly = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) {
  main().then(
    () => process.exit(0),
    (error) => {
      // Print the message only (it never contains the password); then fail loudly.
      console.error(`Migration failed: ${error.message}`);
      process.exit(1);
    },
  );
}
