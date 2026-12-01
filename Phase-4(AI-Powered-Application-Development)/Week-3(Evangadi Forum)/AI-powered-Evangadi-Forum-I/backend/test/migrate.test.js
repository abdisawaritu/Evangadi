import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const { assertTestDatabaseName, isTestDatabaseName } = await import(
  "../db/assert-test-database.js"
);
const {
  assertMigrationAllowed,
  checksum,
  getStatus,
  loadMigrations,
  runMigrations,
} = await import("../db/migrate.js");

const BASELINE_TABLES = [
  "users",
  "questions",
  "question_vectors",
  "answers",
  "documents",
  "document_chunks",
  "document_chunk_vectors",
];

const migration = (name, sql = `SELECT '${name}'`) => ({
  name,
  sql,
  checksum: checksum(sql),
});

/** In-memory stand-in for a mysql2 connection. */
const fakeConnection = ({ history, failOn, locked = 1 } = {}) => {
  const state = {
    history: history ? new Map(history) : null,
    ran: [],
    released: false,
  };
  state.query = async (sql, params) => {
    if (sql.includes("SELECT DATABASE()")) return [[{ database: "fake_test" }]];
    if (sql.includes("GET_LOCK")) return [[{ locked }]];
    if (sql.includes("RELEASE_LOCK")) {
      state.released = true;
      return [[]];
    }
    if (sql.includes("information_schema")) return [state.history ? [{}] : []];
    if (sql.includes("FROM schema_migrations")) {
      return [[...state.history].map(([name, sum]) => ({ name, checksum: sum }))];
    }
    if (sql.includes("CREATE TABLE IF NOT EXISTS schema_migrations")) {
      state.history ??= new Map();
      return [{}];
    }
    if (sql.startsWith("INSERT INTO schema_migrations")) {
      state.history.set(params[0], params[1]);
      return [{}];
    }
    if (failOn && sql.includes(failOn)) throw new Error("boom");
    state.ran.push(sql);
    return [{}];
  };
  return state;
};

test("npm test cannot reach a real database or Gemini", () => {
  assert.equal(process.env.DB_PORT, "1");
  assert.equal(process.env.DB_NAME, "unit_tests_have_no_database_test");
  assert.equal(process.env.GEMINI_API_KEY, "");
});

test("only names ending in _test count as test databases", () => {
  assert.equal(isTestDatabaseName("forum_test"), true);
  assert.equal(isTestDatabaseName("ai-powered-evangadi-forum_copy_test"), true);
  for (const name of ["forum", "forum_test_old", "forumtest", "_test", "", undefined]) {
    assert.equal(isTestDatabaseName(name), false, String(name));
    assert.throws(() => assertTestDatabaseName(name), /must end in "_test"/);
  }
});

test("a non-test database needs its exact name as confirmation", () => {
  assert.doesNotThrow(() => assertMigrationAllowed("forum_test"));
  assert.throws(() => assertMigrationAllowed("forum"), /Refusing to migrate "forum"/);
  assert.throws(() => assertMigrationAllowed("forum", "forum_copy"), /Refusing/);
  assert.doesNotThrow(() => assertMigrationAllowed("forum", "forum"));
});

test("checksums ignore Windows line endings", () => {
  assert.equal(checksum("CREATE TABLE a (\r\n id INT\r\n);"), checksum("CREATE TABLE a (\n id INT\n);"));
  assert.notEqual(checksum("SELECT 1"), checksum("SELECT 2"));
});

test("baseline creates the seven tables only when absent, in dependency order", async () => {
  const baseline = (await loadMigrations()).slice(0, BASELINE_TABLES.length);
  assert.deepEqual(
    baseline.map((m) => m.name),
    BASELINE_TABLES.map((table, i) => `00${i + 1}_create_${table}.sql`),
  );
  baseline.forEach((m, i) => {
    const statement = m.sql.replace(/^--.*$/gm, "").trim();
    assert.ok(statement.startsWith(`CREATE TABLE IF NOT EXISTS \`${BASELINE_TABLES[i]}\` (`), m.name);
    assert.equal(statement.indexOf(";"), statement.length - 1, `${m.name} must hold one statement`);
    assert.doesNotMatch(statement, /\bDROP\b|\bTRUNCATE\b|AUTO_INCREMENT=/i);
    assert.match(statement, /DEFAULT CHARSET=utf8mb4/);
  });
});

test("badly named and duplicate-numbered migration files are rejected", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "migrations-"));
  try {
    await fs.writeFile(path.join(directory, "add-column.sql"), "SELECT 1");
    await assert.rejects(loadMigrations(directory), /Invalid migration file name/);
    await fs.rm(path.join(directory, "add-column.sql"));
    await fs.writeFile(path.join(directory, "001_a.sql"), "SELECT 1");
    await fs.writeFile(path.join(directory, "001_b.sql"), "SELECT 2");
    await assert.rejects(loadMigrations(directory), /use the number 001/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("status is read-only and lists everything as pending on a new database", async () => {
  const connection = fakeConnection();
  const status = await getStatus(connection, [migration("001_a.sql")]);
  assert.equal(status.pending.length, 1);
  assert.equal(connection.history, null, "the history table must not be created");
});

test("pending migrations run once; a second run changes nothing", async () => {
  const connection = fakeConnection();
  const migrations = [migration("001_a.sql"), migration("002_b.sql")];
  assert.deepEqual(await runMigrations(connection, migrations), ["001_a.sql", "002_b.sql"]);
  assert.deepEqual(await runMigrations(connection, migrations), []);
  assert.equal(connection.ran.length, 2);
  assert.equal(connection.released, true);
});

test("a failed migration is not recorded and later ones do not run", async () => {
  const connection = fakeConnection({ failOn: "002_b" });
  const migrations = ["001_a.sql", "002_b.sql", "003_c.sql"].map((name) => migration(name));
  await assert.rejects(runMigrations(connection, migrations), /002_b\.sql failed: boom/);
  assert.deepEqual([...connection.history.keys()], ["001_a.sql"]);
  assert.equal(connection.ran.length, 1);
  assert.equal(connection.released, true);
});

test("an edited or missing applied migration stops the run before any change", async () => {
  for (const history of [
    [["001_a.sql", checksum("something else")]],
    [["000_gone.sql", checksum("x")]],
  ]) {
    const connection = fakeConnection({ history });
    await assert.rejects(
      runMigrations(connection, [migration("001_a.sql")]),
      /history does not match/,
    );
    assert.equal(connection.ran.length, 0);
    assert.equal(connection.released, true);
  }
});

test("a second runner is refused while the lock is held", async () => {
  const connection = fakeConnection({ locked: 0 });
  await assert.rejects(runMigrations(connection, [migration("001_a.sql")]), /already running/);
  assert.equal(connection.ran.length, 0);
});
