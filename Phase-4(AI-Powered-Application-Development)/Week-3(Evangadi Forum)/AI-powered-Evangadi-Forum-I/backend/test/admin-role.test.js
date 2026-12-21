import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";

process.env.JWT_SECRET ||= "admin-role-test-secret";

const { db } = await import("../db/config.js");
const { createApp } = await import("../src/app.js");
const { setSessionLoader } = await import("../src/middleware/session-loader.js");
const { testSessionLoader, createTestToken } = await import("../db/unit-test-session.js");
const { changeUserRole } = await import("../src/api/admin/service/user-role.service.js");

const originalGetConnection = db.getConnection;
const originalExecute = db.execute;

const server = createApp({}).listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;

// User 1 is an admin, 2 an instructor, 3 a moderator; everyone else a member.
const ROLE_OF = { 1: "admin", 2: "instructor", 3: "moderator" };
const loader = async (sessionId) => {
  const found = await testSessionLoader(sessionId);
  return found && { ...found, role: ROLE_OF[found.userId] ?? "member" };
};
setSessionLoader(loader);

afterEach(() => {
  db.getConnection = originalGetConnection;
  db.execute = originalExecute;
  setSessionLoader(loader);
});
after(() => {
  setSessionLoader(testSessionLoader);
  server.close();
});

const patchRole = async (actorId, userId, body, { token } = {}) => {
  const response = await fetch(`${base}/admin/users/${userId}/role`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(actorId === null ? {} : { Authorization: `Bearer ${token ?? createTestToken(actorId)}` }),
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
};

/** The database must not be reached by a request that is refused early. */
const forbidDatabase = () => {
  const calls = [];
  db.getConnection = async () => {
    calls.push("getConnection");
    throw new Error("the database must not be used");
  };
  db.execute = async () => {
    calls.push("execute");
    throw new Error("the database must not be used");
  };
  return calls;
};

test("only an administrator may change roles: everyone else is refused before the database", async () => {
  const calls = forbidDatabase();
  assert.equal((await patchRole(null, 9, { role: "instructor" })).status, 401);
  for (const actor of [2, 3, 4]) {
    const result = await patchRole(actor, 9, { role: "instructor" });
    assert.equal(result.status, 403, `user ${actor}`);
    assert.equal(result.body.msg, "You do not have permission to do that.");
  }
  assert.deepEqual(calls, []);
});

test("nobody can change their own role, not even an administrator", async () => {
  const calls = forbidDatabase();
  for (const role of ["member", "admin", "moderator"]) {
    const result = await patchRole(1, 1, { role });
    assert.equal(result.status, 403, role);
    assert.equal(result.body.msg, "You cannot change your own role.");
  }
  // A member who tries to promote themselves is stopped by the permission check.
  assert.equal((await patchRole(5, 5, { role: "admin" })).status, 403);
  assert.deepEqual(calls, []);
});

test("an invalid user id or role is a 400 and never reaches the database", async () => {
  const calls = forbidDatabase();
  for (const [userId, body] of [
    [9, {}],
    [9, { role: "" }],
    [9, { role: "Admin" }],
    [9, { role: " admin" }],
    [9, { role: "owner" }],
    [9, { role: "superuser" }],
    [9, { role: ["admin"] }],
    [9, { role: { name: "admin" } }],
    [9, { role: null }],
    [9, { role: 1 }],
    ["abc", { role: "member" }],
    [0, { role: "member" }],
    [-3, { role: "member" }],
    ["1.5", { role: "member" }],
    ["99999999999", { role: "member" }],
  ]) {
    const result = await patchRole(1, userId, body);
    assert.equal(result.status, 400, `${userId} ${JSON.stringify(body)}`);
  }
  assert.deepEqual(calls, []);
});

// ---- the service, with a stand-in connection -------------------------------

const fakeConnection = ({ target, otherAdmins = 1, lockAcquired = 1, failOn } = {}) => {
  const log = [];
  const connection = {
    log,
    released: false,
    query: async (sql, params) => {
      log.push(["query", sql.trim().split(/\s+/).slice(0, 2).join(" "), params]);
      if (sql.includes("GET_LOCK")) return [[{ acquired: lockAcquired }]];
      return [[]];
    },
    execute: async (sql, params) => {
      const text = sql.replace(/\s+/g, " ").trim();
      log.push(["execute", text.split(" ").slice(0, 2).join(" "), params]);
      if (failOn && text.startsWith(failOn)) throw new Error("database failed");
      if (text.startsWith("SELECT user_id, role, status")) return [target ? [target] : []];
      if (text.startsWith("SELECT COUNT(*)")) return [[{ n: otherAdmins }]];
      return [{ affectedRows: 1 }];
    },
    beginTransaction: async () => log.push(["begin"]),
    commit: async () => log.push(["commit"]),
    rollback: async () => log.push(["rollback"]),
    release: () => {
      connection.released = true;
    },
  };
  return connection;
};
const useConnection = (connection) => {
  db.getConnection = async () => connection;
  return connection;
};
const steps = (connection) => connection.log.map(([kind, what]) => (kind === "execute" || kind === "query" ? `${kind} ${what}` : kind));

test("a role change updates the user, writes one audit row and commits", async () => {
  const connection = useConnection(fakeConnection({ target: { user_id: 9, role: "member", status: "active" } }));
  const result = await changeUserRole({ actorUserId: 1, targetUserId: 9, newRole: "instructor" });
  assert.deepEqual(result, { id: 9, role: "instructor", previousRole: "member", changed: true });

  const update = connection.log.find(([, what]) => what === "UPDATE users");
  assert.deepEqual(update[2], ["instructor", 9]);
  const audit = connection.log.find(([, what]) => what === "INSERT INTO");
  assert.deepEqual(audit[2], [1, "api", 9, "member", "instructor"]);
  assert.deepEqual(steps(connection).filter((s) => ["begin", "commit", "rollback"].includes(s)), ["begin", "commit"]);
  assert.equal(connection.released, true);
  // The role-change lock is taken first and let go last.
  assert.match(steps(connection)[0], /query SELECT/);
  assert.equal(connection.log.at(-1)[1], "SELECT RELEASE_LOCK(?)");
});

test("asking for the role someone already has changes nothing and records nothing", async () => {
  const connection = useConnection(fakeConnection({ target: { user_id: 9, role: "moderator", status: "active" } }));
  const result = await changeUserRole({ actorUserId: 1, targetUserId: 9, newRole: "moderator" });
  assert.deepEqual(result, { id: 9, role: "moderator", previousRole: "moderator", changed: false });
  assert.equal(connection.log.some(([, what]) => what === "UPDATE users" || what === "INSERT INTO"), false);
  assert.equal(connection.released, true);
});

test("an unknown user is a 404 and the transaction is rolled back", async () => {
  const connection = useConnection(fakeConnection({ target: undefined }));
  await assert.rejects(
    changeUserRole({ actorUserId: 1, targetUserId: 404, newRole: "member" }),
    (error) => error.statusCode === 404,
  );
  assert.equal(steps(connection).includes("rollback"), true);
  assert.equal(connection.released, true);
});

test("the last active administrator cannot be demoted, by anyone", async () => {
  for (const actorUserId of [1, null]) {
    const connection = useConnection(
      fakeConnection({ target: { user_id: 9, role: "admin", status: "active" }, otherAdmins: 0 }),
    );
    await assert.rejects(
      changeUserRole({ actorUserId, targetUserId: 9, newRole: "member", source: actorUserId ? "api" : "script" }),
      (error) => error.statusCode === 409 && /last administrator/i.test(error.message),
    );
    assert.equal(connection.log.some(([, what]) => what === "UPDATE users" || what === "INSERT INTO"), false);
    assert.equal(steps(connection).includes("rollback"), true);
  }
});

test("an administrator may be demoted while another active one remains", async () => {
  useConnection(fakeConnection({ target: { user_id: 9, role: "admin", status: "active" }, otherAdmins: 1 }));
  const result = await changeUserRole({ actorUserId: 1, targetUserId: 9, newRole: "member" });
  assert.equal(result.changed, true);
});

test("a suspended administrator does not count as the last one", async () => {
  useConnection(fakeConnection({ target: { user_id: 9, role: "admin", status: "suspended" }, otherAdmins: 0 }));
  assert.equal((await changeUserRole({ actorUserId: 1, targetUserId: 9, newRole: "member" })).changed, true);
});

test("the script records no acting user and its own source", async () => {
  const connection = useConnection(fakeConnection({ target: { user_id: 9, role: "member", status: "active" } }));
  await changeUserRole({ actorUserId: null, targetUserId: 9, newRole: "admin", source: "script" });
  assert.deepEqual(connection.log.find(([, what]) => what === "INSERT INTO")[2], [null, "script", 9, "member", "admin"]);
});

test("a busy lock is a 503, and a failure rolls back and still lets go of the lock", async () => {
  const busy = useConnection(fakeConnection({ lockAcquired: 0 }));
  await assert.rejects(
    changeUserRole({ actorUserId: 1, targetUserId: 9, newRole: "member" }),
    (error) => error.statusCode === 503,
  );
  assert.equal(busy.released, true);
  assert.equal(busy.log.some(([kind]) => kind === "begin"), false);

  const failing = useConnection(
    fakeConnection({ target: { user_id: 9, role: "member", status: "active" }, failOn: "INSERT INTO audit_log" }),
  );
  await assert.rejects(changeUserRole({ actorUserId: 1, targetUserId: 9, newRole: "admin" }), /database failed/);
  assert.equal(steps(failing).includes("commit"), false, "the role change is not kept without its audit row");
  assert.equal(steps(failing).includes("rollback"), true);
  assert.equal(failing.log.at(-1)[1], "SELECT RELEASE_LOCK(?)");
  assert.equal(failing.released, true);
});

test("the service refuses an invalid role and a self change itself", async () => {
  const calls = forbidDatabase();
  await assert.rejects(changeUserRole({ actorUserId: 1, targetUserId: 9, newRole: "owner" }), (e) => e.statusCode === 400);
  await assert.rejects(changeUserRole({ actorUserId: 1, targetUserId: "1", newRole: "member" }), (e) => e.statusCode === 403);
  assert.deepEqual(calls, []);
});
