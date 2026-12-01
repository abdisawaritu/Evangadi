// Database migration runner.
//
//   npm run db:status  [-- --database=<name>]
//   npm run db:migrate [-- --database=<name>] [--confirm-database=<name>]
//
// Migrations are the numbered .sql files in db/migrations, each holding exactly
// one statement. MySQL commits table changes immediately, so a failed migration
// cannot be rolled back: keep every file small and safe to run again.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import mysql from "mysql2/promise";
import { isTestDatabaseName } from "./assert-test-database.js";
import { connectionConfig } from "./config.js";

export const MIGRATIONS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "migrations",
);

const FILE_NAME = /^(\d{3})_[a-z0-9_]+\.sql$/;
const LOCK_TIMEOUT_SECONDS = 10;

const CREATE_HISTORY_TABLE = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(190) NOT NULL PRIMARY KEY,
    checksum CHAR(64) NOT NULL,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

/** SHA-256 of a migration, identical for CRLF (Windows) and LF checkouts. */
export const checksum = (sql) =>
  crypto.createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");

/** All migration files in order. Rejects badly named or duplicate numbers. */
export async function loadMigrations(directory = MIGRATIONS_DIR) {
  const names = (await fs.readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const numbers = new Set();
  for (const name of names) {
    const match = FILE_NAME.exec(name);
    if (!match) {
      throw new Error(
        `Invalid migration file name "${name}" (expected 001_description.sql).`,
      );
    }
    if (numbers.has(match[1])) {
      throw new Error(`Two migrations use the number ${match[1]}.`);
    }
    numbers.add(match[1]);
  }
  return Promise.all(
    names.map(async (name) => {
      const sql = await fs.readFile(path.join(directory, name), "utf8");
      return { name, sql, checksum: checksum(sql) };
    }),
  );
}

/**
 * Compare the files with the database history. Read-only: it does not create
 * the history table.
 */
export async function getStatus(connection, migrations) {
  const [tables] = await connection.query(
    "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'schema_migrations'",
  );
  let rows = [];
  if (tables.length > 0) {
    [rows] = await connection.query(
      "SELECT name, checksum FROM schema_migrations ORDER BY name",
    );
  }
  const recorded = new Map(rows.map((row) => [row.name, row.checksum]));
  const known = new Set(migrations.map((migration) => migration.name));

  const applied = [];
  const pending = [];
  const problems = [];
  for (const migration of migrations) {
    if (!recorded.has(migration.name)) {
      pending.push(migration);
    } else if (recorded.get(migration.name) !== migration.checksum) {
      problems.push(`${migration.name} was changed after it was applied.`);
    } else {
      applied.push(migration);
    }
  }
  for (const name of recorded.keys()) {
    if (!known.has(name)) {
      problems.push(`${name} is recorded in the database but its file is missing.`);
    }
  }
  return { applied, pending, problems };
}

/**
 * Apply pending migrations in order, recording each one only after it succeeds.
 * Stops at the first failure.
 * @returns {Promise<string[]>} names applied by this run
 */
export async function runMigrations(connection, migrations, log = () => {}) {
  const [[{ database }]] = await connection.query("SELECT DATABASE() AS `database`");
  // Lock names are limited to 64 characters.
  const lockName = `migrate:${crypto.createHash("sha1").update(String(database)).digest("hex")}`;
  const [[{ locked }]] = await connection.query("SELECT GET_LOCK(?, ?) AS locked", [
    lockName,
    LOCK_TIMEOUT_SECONDS,
  ]);
  if (Number(locked) !== 1) {
    throw new Error("Another migration is already running on this database.");
  }

  try {
    const { pending, problems } = await getStatus(connection, migrations);
    if (problems.length > 0) {
      throw new Error(`Migration history does not match the files:\n- ${problems.join("\n- ")}`);
    }
    await connection.query(CREATE_HISTORY_TABLE);

    const done = [];
    for (const migration of pending) {
      try {
        // The connection does not allow multiple statements, so a file with
        // more than one statement fails here.
        await connection.query(migration.sql);
        await connection.query(
          "INSERT INTO schema_migrations (name, checksum) VALUES (?, ?)",
          [migration.name, migration.checksum],
        );
      } catch (error) {
        throw new Error(
          `Migration ${migration.name} failed: ${error.message} (earlier migrations stay applied).`,
          { cause: error },
        );
      }
      done.push(migration.name);
      log(`applied ${migration.name}`);
    }
    return done;
  } finally {
    await connection.query("SELECT RELEASE_LOCK(?)", [lockName]);
  }
}

/**
 * Databases that are not "*_test" may only be migrated when their exact name is
 * typed as confirmation.
 */
export function assertMigrationAllowed(database, confirmedDatabase) {
  if (isTestDatabaseName(database) || confirmedDatabase === database) return;
  throw new Error(
    `Refusing to migrate "${database}": its name does not end in "_test". ` +
      `Back it up first, then add --confirm-database=${database}`,
  );
}

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      database: { type: "string" },
      "confirm-database": { type: "string" },
    },
  });
  const [command, ...extra] = positionals;
  if (!["status", "up"].includes(command) || extra.length > 0) {
    throw new Error(
      "Usage: node db/migrate.js <status|up> [--database=<name>] [--confirm-database=<name>]",
    );
  }

  const database = values.database ?? connectionConfig.database;
  if (command === "up") {
    assertMigrationAllowed(database, values["confirm-database"]);
  }

  const migrations = await loadMigrations();
  const connection = await mysql.createConnection({ ...connectionConfig, database });
  try {
    const [[server]] = await connection.query("SELECT VERSION() AS version");
    console.log(
      `Database "${database}" on port ${connectionConfig.port} (MySQL ${server.version})`,
    );

    if (command === "up") {
      const done = await runMigrations(connection, migrations, (line) => console.log(line));
      console.log(done.length === 0 ? "Nothing to apply." : `Applied ${done.length} migration(s).`);
      return;
    }

    const { applied, pending, problems } = await getStatus(connection, migrations);
    for (const migration of applied) console.log(`applied  ${migration.name}`);
    for (const migration of pending) console.log(`pending  ${migration.name}`);
    console.log(`${applied.length} applied, ${pending.length} pending.`);
    if (problems.length > 0) {
      throw new Error(`Migration history does not match the files:\n- ${problems.join("\n- ")}`);
    }
  } finally {
    await connection.end();
  }
}

const runAsScript =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (runAsScript) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
