import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

process.env.JWT_SECRET ||= "promote-admin-test-secret";

const { db } = await import("../db/config.js");
const { assertPromotionAllowed, promoteToAdmin } = await import("../db/promote-admin.js");

const originalGetConnection = db.getConnection;
const originalExecute = db.execute;
afterEach(() => {
  db.getConnection = originalGetConnection;
  db.execute = originalExecute;
});

const READY_COLUMNS = ["email_legacy_normalized", "role", "status"].map((columnName) => ({ tableName: "users", columnName }));
const READY_TABLES = ["sessions", "audit_log"].map((tableName) => ({ tableName }));

/** A connection for the readiness check and, when `account` exists, the role change. */
const useDatabase = ({ account, ready = true } = {}) => {
  const calls = [];
  const connection = {
    query: async (sql) => {
      if (sql.includes("information_schema.COLUMNS")) return [ready ? READY_COLUMNS : []];
      if (sql.includes("information_schema.TABLES")) return [ready ? READY_TABLES : []];
      if (sql.includes("GET_LOCK")) return [[{ acquired: 1 }]];
      return [[]];
    },
    execute: async (sql, params) => {
      calls.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
      if (sql.includes("FOR UPDATE")) return [[{ user_id: account.user_id, role: account.role, status: account.status }]];
      if (sql.includes("COUNT(*)")) return [[{ n: 1 }]];
      return [{ affectedRows: 1 }];
    },
    beginTransaction: async () => calls.push({ sql: "begin" }),
    commit: async () => calls.push({ sql: "commit" }),
    rollback: async () => calls.push({ sql: "rollback" }),
    release: () => {},
  };
  db.getConnection = async () => connection;
  db.execute = async (sql, params) => {
    calls.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
    return [account ? [account] : []];
  };
  return calls;
};

const run = (args) => {
  const lines = [];
  return promoteToAdmin(args, { log: (line) => lines.push(line) }).then(
    (result) => ({ result, lines }),
    (error) => ({ error, lines }),
  );
};

test("a database whose name does not end in _test needs its name typed", () => {
  assert.doesNotThrow(() => assertPromotionAllowed("forum_test", undefined));
  assert.throws(() => assertPromotionAllowed("forum", undefined), /--confirm-database=forum/);
  assert.throws(() => assertPromotionAllowed("forum", "other"), /Refusing/);
  assert.doesNotThrow(() => assertPromotionAllowed("forum", "forum"));
});

test("the script needs exactly an email address", async () => {
  useDatabase();
  for (const args of [[], ["--email"], ["someone@example.com"], ["--email", "a@example.com", "extra"]]) {
    const { error } = await run(args);
    assert.ok(error, JSON.stringify(args));
  }
  assert.match((await run([])).error.message, /Usage: npm run admin:promote/);
});

test("it refuses a database that has not been migrated", async () => {
  useDatabase({ ready: false });
  const { error } = await run(["--email", "a@example.com"]);
  assert.match(error.message, /missing: .*users\.role/);
  assert.match(error.message, /migrate/);
});

test("it needs an existing, active account", async () => {
  useDatabase({ account: undefined });
  assert.match((await run(["--email", "nobody@example.com"])).error.message, /Register it first/);

  useDatabase({ account: { user_id: 3, first_name: "Sam", last_name: "Hold", role: "member", status: "suspended" } });
  assert.match((await run(["--email", "sam@example.com"])).error.message, /only an active account/);
});

test("it promotes an account, records it as the script, and never prints the email", async () => {
  const calls = useDatabase({ account: { user_id: 3, first_name: "Sam", last_name: "Hold", role: "member", status: "active" } });
  const { result, lines } = await run(["--email", "Sam@Example.com"]);
  assert.deepEqual(result, { id: 3, alreadyAdmin: false });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /Account 3 \(Sam Hold\) is now an administrator/);
  assert.doesNotMatch(lines[0], /example\.com/);
  const audit = calls.find((call) => call.sql.startsWith("INSERT INTO audit_log"));
  assert.deepEqual(audit.params, [null, "script", 3, "member", "admin"]);
});

test("an account that is already an administrator is left alone", async () => {
  const calls = useDatabase({ account: { user_id: 3, first_name: "Sam", last_name: "Hold", role: "admin", status: "active" } });
  const { result, lines } = await run(["--email", "sam@example.com"]);
  assert.deepEqual(result, { id: 3, alreadyAdmin: true });
  assert.match(lines[0], /already an administrator/);
  assert.equal(calls.some((call) => call.sql.startsWith("INSERT INTO audit_log")), false);
});
