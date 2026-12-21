// Roles and sessions against a real MySQL "*_test" database: `npm run test:db`.
// Nothing here is stubbed: sign-in, sessions, roles, the audit log and the
// last-administrator rule all run through the real SQL. Every user the tests
// create is removed afterwards, with its audit rows.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import { after, before, test } from "node:test";
import { testDatabase, uploadDirectory } from "./setup.js";

const { default: express } = await import("express");
const { default: jwt } = await import("jsonwebtoken");
const { default: mysql } = await import("mysql2/promise");
const { connectionConfig, db } = await import("../db/config.js");
const { assertTestDatabaseName } = await import("../db/assert-test-database.js");
const { loadMigrations, runMigrations } = await import("../db/migrate.js");
const { promoteToAdmin } = await import("../db/promote-admin.js");
const { mainRouter } = await import("../src/api/routes.js");
const { errorHandler } = await import("../src/middleware/error-handler.js");
const { changeUserRole } = await import("../src/api/admin/service/user-role.service.js");
const { MAX_ACTIVE_SESSIONS } = await import("../src/api/auth/service/session.service.js");

const PASSWORD = "access-control-test-password";
const run = randomBytes(5).toString("hex");
const createdUserIds = [];

let server;
let baseUrl;

before(async () => {
  assert.equal(connectionConfig.database, testDatabase);
  const connection = await mysql.createConnection({ ...connectionConfig });
  try {
    const [[{ name }]] = await connection.query("SELECT DATABASE() AS name");
    assertTestDatabaseName(name);
    await runMigrations(connection, await loadMigrations());
  } finally {
    await connection.end();
  }

  const app = express();
  app.use(express.json());
  app.use("/api", mainRouter);
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  try {
    if (createdUserIds.length > 0) {
      // The audit log keeps its references; sessions go with their user.
      await db.query("DELETE FROM audit_log WHERE actor_user_id IN (?) OR target_user_id IN (?)", [
        createdUserIds,
        createdUserIds,
      ]);
      await db.query("DELETE FROM users WHERE user_id IN (?)", [createdUserIds]);
    }
  } finally {
    server?.close();
    await db.end();
    await fs.rm(uploadDirectory, { recursive: true, force: true });
  }
});

const call = async (method, url, { token, body, headers = {} } = {}) => {
  const response = await fetch(`${baseUrl}${url}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  // An unknown route answers with an HTML page, not JSON.
  const text = await response.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { text };
  }
  return { status: response.status, body: parsed };
};

const rows = async (sql, params) => (await db.query(sql, params))[0];
const one = async (sql, params) => (await rows(sql, params))[0];

const register = async (name, extra = {}) => {
  const email = `${name.toLowerCase()}-${run}@example.com`;
  const response = await call("POST", "/auth/register", {
    body: { firstName: name, lastName: "Tester", email, password: PASSWORD, ...extra },
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  createdUserIds.push(response.body.user.id);
  return { id: response.body.user.id, email, name };
};

const signIn = async (user, headers = {}) => {
  const response = await call("POST", "/auth/login", {
    body: { email: user.email, password: PASSWORD },
    headers,
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return { token: response.body.token, sessionId: jwt.decode(response.body.token).sid, body: response.body };
};

/** A registered, signed-in user, optionally with a role set directly (test setup). */
const createUser = async (name, role) => {
  const user = await register(name);
  if (role) await db.query("UPDATE users SET role = ? WHERE user_id = ?", [role, user.id]);
  return { ...user, ...(await signIn(user)) };
};

const activeSessions = async (userId) =>
  Number((await one(
    "SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()",
    [userId],
  )).n);
const auditRows = (targetId) =>
  rows("SELECT * FROM audit_log WHERE target_user_id = ? ORDER BY audit_id", [targetId]);
const roleOf = async (id) => (await one("SELECT role FROM users WHERE user_id = ?", [id])).role;
const me = (token) => call("GET", "/auth/me", { token });

test("the new columns default to member and active, so existing accounts become members", async () => {
  const defaults = await rows(
    `SELECT COLUMN_NAME AS name, COLUMN_DEFAULT AS value, IS_NULLABLE AS nullable
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME IN ('role', 'status')
     ORDER BY COLUMN_NAME`,
  );
  assert.deepEqual(defaults.map((c) => ({ ...c })), [
    { name: "role", value: "member", nullable: "NO" },
    { name: "status", value: "active", nullable: "NO" },
  ]);

  // A row written the way an account from before Stage 2 was: no role, no status.
  const [inserted] = await db.query(
    "INSERT INTO users (first_name, last_name, email, password_hash, email_legacy_normalized) VALUES ('Older', 'Account', ?, 'x', 1)",
    [`older-${run}@example.com`],
  );
  createdUserIds.push(inserted.insertId);
  const older = await one("SELECT role, status FROM users WHERE user_id = ?", [inserted.insertId]);
  assert.deepEqual({ ...older }, { role: "member", status: "active" });
});

test("a new account is a member, whatever the request asks for", async () => {
  const user = await register("Climber", { role: "admin", status: "suspended" });
  const stored = await one("SELECT role, status FROM users WHERE user_id = ?", [user.id]);
  assert.deepEqual({ ...stored }, { role: "member", status: "active" });
  const session = await signIn(user);
  assert.equal(session.body.user.role, "member");
  assert.deepEqual((await me(session.token)).body.user, {
    id: user.id,
    firstName: "Climber",
    lastName: "Tester",
    email: user.email,
    role: "member",
    status: "active",
  });
});

test("sign-in starts a stored session and the token only works through it", async () => {
  const user = await register("Signer");
  const { token, sessionId } = await signIn(user, { "User-Agent": "Database Test Browser/1.0" });

  const stored = await one(
    "SELECT user_id, revoked_at, user_agent, UNIX_TIMESTAMP(expires_at) AS expires FROM sessions WHERE session_id = ?",
    [sessionId],
  );
  assert.equal(stored.user_id, user.id);
  assert.equal(stored.revoked_at, null);
  assert.equal(stored.user_agent, "Database Test Browser/1.0");
  assert.equal(Number(stored.expires), jwt.decode(token).exp);
  assert.equal((await me(token)).status, 200);

  // Genuine signature, but no such session / no session id / someone else's session.
  const secret = process.env.JWT_SECRET;
  const stranger = await signIn(await register("Stranger"));
  const attempts = {
    "unknown session": jwt.sign({ id: user.id, sid: "0".repeat(32) }, secret),
    "no session id": jwt.sign({ id: user.id, firstName: "Signer", lastName: "Tester" }, secret, { expiresIn: "1d" }),
    "another user's session": jwt.sign({ id: user.id, sid: stranger.sessionId }, secret),
    "algorithm none": jwt.sign({ id: user.id, sid: sessionId }, "", { algorithm: "none" }),
    "another secret": jwt.sign({ id: user.id, sid: sessionId }, "not-the-secret"),
  };
  for (const [name, forged] of Object.entries(attempts)) {
    assert.equal((await me(forged)).status, 401, name);
  }
  assert.equal((await me(stranger.token)).status, 200, "the other user is unaffected");
});

test("each sign-in is a new session, and nothing in the request chooses its id", async () => {
  const user = await register("Fresh");
  const first = await signIn(user);
  const second = await call("POST", "/auth/login", {
    body: { email: user.email, password: PASSWORD, sid: first.sessionId, sessionId: first.sessionId },
    headers: { "X-Session-Id": first.sessionId, Cookie: `sid=${first.sessionId}` },
  });
  assert.equal(second.status, 200);
  const secondId = jwt.decode(second.body.token).sid;
  assert.notEqual(secondId, first.sessionId);
  assert.match(secondId, /^[a-f0-9]{32}$/);
  assert.equal(await activeSessions(user.id), 2);
});

test("logout ends only the session it was made with", async () => {
  const user = await register("Leaver");
  const phone = await signIn(user);
  const laptop = await signIn(user);

  const out = await call("POST", "/auth/logout", { token: phone.token });
  assert.equal(out.status, 200);
  assert.equal((await me(phone.token)).status, 401);
  assert.equal((await me(laptop.token)).status, 200);
  const ended = await one("SELECT revoked_at FROM sessions WHERE session_id = ?", [phone.sessionId]);
  assert.ok(ended.revoked_at, "the session row is marked ended");
  assert.equal((await call("POST", "/auth/logout", { token: phone.token })).status, 401, "an ended session cannot end itself again");
});

test("logout-all ends every session of the user and nobody else's", async () => {
  const user = await register("Everywhere");
  const other = await createUser("Bystander");
  const tokens = [(await signIn(user)).token, (await signIn(user)).token, (await signIn(user)).token];
  assert.equal(await activeSessions(user.id), 3);

  const result = await call("POST", "/auth/logout-all", { token: tokens[0] });
  assert.equal(result.status, 200);
  assert.equal(result.body.sessionsEnded, 3);
  for (const token of tokens) assert.equal((await me(token)).status, 401);
  assert.equal(await activeSessions(user.id), 0);
  assert.equal((await me(other.token)).status, 200);
  assert.equal(await activeSessions(other.id), 1);
  // Signing in again works.
  assert.equal((await me((await signIn(user)).token)).status, 200);
});

test("a user lists and ends their own sessions, and cannot touch anyone else's", async () => {
  const owner = await register("Owner");
  const first = await signIn(owner);
  const second = await signIn(owner);
  const intruder = await createUser("Intruder");

  const listed = await call("GET", "/auth/sessions", { token: second.token });
  assert.equal(listed.status, 200);
  assert.deepEqual(
    listed.body.data.map((s) => [s.id, s.current]).sort(),
    [[first.sessionId, false], [second.sessionId, true]].sort(),
  );
  assert.equal((await call("GET", "/auth/sessions", { token: intruder.token })).body.data.length, 1);

  // Another user's session id: 404, and the session keeps working.
  const refused = await call("DELETE", `/auth/sessions/${first.sessionId}`, { token: intruder.token });
  assert.equal(refused.status, 404);
  assert.equal((await me(first.token)).status, 200);
  assert.equal(await one("SELECT revoked_at FROM sessions WHERE session_id = ?", [first.sessionId]).then((r) => r.revoked_at), null);

  // The owner ends the other session; it stops at once, the current one continues.
  assert.equal((await call("DELETE", `/auth/sessions/${first.sessionId}`, { token: second.token })).status, 200);
  assert.equal((await me(first.token)).status, 401);
  assert.equal((await me(second.token)).status, 200);
  assert.equal((await call("DELETE", `/auth/sessions/${first.sessionId}`, { token: second.token })).status, 404);
  assert.equal((await call("DELETE", "/auth/sessions/not-a-session", { token: second.token })).status, 400);
});

test("an expired session is rejected even though its token has not expired", async () => {
  const user = await register("Timeout");
  const { token, sessionId } = await signIn(user);
  assert.equal((await me(token)).status, 200);

  await db.query("UPDATE sessions SET expires_at = NOW() - INTERVAL 1 MINUTE WHERE session_id = ?", [sessionId]);
  assert.equal((await me(token)).status, 401);
  assert.equal((await call("GET", "/auth/sessions", { token })).status, 401);
  assert.equal(await activeSessions(user.id), 0);
});

test("a user holds at most the allowed number of sessions; the newest always survives", async () => {
  const user = await register("Collector");
  const tokens = [(await signIn(user)).token];
  // Sessions are ordered by the second they started, so make the first one
  // clearly the oldest.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  for (let i = 1; i < MAX_ACTIVE_SESSIONS + 2; i += 1) tokens.push((await signIn(user)).token);

  assert.equal(await activeSessions(user.id), MAX_ACTIVE_SESSIONS);
  assert.equal((await me(tokens.at(-1))).status, 200, "the newest sign-in works");
  assert.equal((await me(tokens[0])).status, 401, "the oldest was ended");
});

test("a suspended account is refused on the next request and at sign-in, then recovers", async () => {
  const user = await register("Paused");
  const { token } = await signIn(user);
  assert.equal((await me(token)).status, 200);

  await db.query("UPDATE users SET status = 'suspended' WHERE user_id = ?", [user.id]);
  const blocked = await me(token);
  assert.equal(blocked.status, 403);
  assert.equal((await call("GET", "/questions", { token })).status, 403, "forum routes too");

  const before = Number((await one("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?", [user.id])).n);
  const login = await call("POST", "/auth/login", { body: { email: user.email, password: PASSWORD } });
  assert.equal(login.status, 403);
  assert.equal(Number((await one("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?", [user.id])).n), before, "no session was created");
  const wrong = await call("POST", "/auth/login", { body: { email: user.email, password: "wrong-password-here" } });
  assert.equal(wrong.status, 401, "a wrong password does not reveal the suspension");

  await db.query("UPDATE users SET status = 'active' WHERE user_id = ?", [user.id]);
  assert.equal((await me(token)).status, 200, "the same session works again");
});

test("only an administrator can change roles, and a change shows on the very next request", async () => {
  const admin = await createUser("Chief");
  await changeUserRole({ actorUserId: null, targetUserId: admin.id, newRole: "admin", source: "script" });
  const instructor = await createUser("Teacher", "instructor");
  const moderator = await createUser("Keeper", "moderator");
  const member = await createUser("Learner");
  const target = await createUser("Target");

  // Refused: nobody without the permission changes anything.
  for (const [who, expected] of [[member, 403], [instructor, 403], [moderator, 403]]) {
    const result = await call("PATCH", `/admin/users/${target.id}/role`, { token: who.token, body: { role: "admin" } });
    assert.equal(result.status, expected, who.name);
  }
  assert.equal((await call("PATCH", `/admin/users/${target.id}/role`, { body: { role: "admin" } })).status, 401);
  // Nobody changes their own role.
  assert.equal((await call("PATCH", `/admin/users/${member.id}/role`, { token: member.token, body: { role: "admin" } })).status, 403);
  assert.equal((await call("PATCH", `/admin/users/${admin.id}/role`, { token: admin.token, body: { role: "member" } })).status, 403);
  assert.equal(await roleOf(target.id), "member");
  assert.equal(await roleOf(member.id), "member");
  assert.equal(await roleOf(admin.id), "admin");
  assert.equal((await auditRows(target.id)).length, 0);

  // Allowed: the administrator changes the role.
  const changed = await call("PATCH", `/admin/users/${target.id}/role`, { token: admin.token, body: { role: "instructor" } });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  assert.deepEqual(changed.body.data, { id: target.id, role: "instructor", previousRole: "member", changed: true });
  assert.equal(await roleOf(target.id), "instructor");
  // The target's existing session sees it at once.
  assert.equal((await me(target.token)).body.user.role, "instructor");

  const audit = await auditRows(target.id);
  assert.equal(audit.length, 1);
  assert.deepEqual(
    { actor: audit[0].actor_user_id, source: audit[0].source, action: audit[0].action, old: audit[0].old_value, now: audit[0].new_value },
    { actor: admin.id, source: "api", action: "user.role_changed", old: "member", now: "instructor" },
  );
  const age = await one("SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS seconds FROM audit_log WHERE audit_id = ?", [audit[0].audit_id]);
  assert.ok(age.seconds >= 0 && age.seconds < 120, "the time of the change is recorded");

  // Asking for the same role changes nothing and records nothing.
  const same = await call("PATCH", `/admin/users/${target.id}/role`, { token: admin.token, body: { role: "instructor" } });
  assert.equal(same.status, 200);
  assert.equal(same.body.data.changed, false);
  assert.equal((await auditRows(target.id)).length, 1);

  // Invalid input and unknown users.
  for (const role of ["owner", "Admin", "", null, 3]) {
    assert.equal((await call("PATCH", `/admin/users/${target.id}/role`, { token: admin.token, body: { role } })).status, 400, String(role));
  }
  assert.equal((await call("PATCH", "/admin/users/2000000000/role", { token: admin.token, body: { role: "member" } })).status, 404);
  assert.equal(await roleOf(target.id), "instructor");

  // Demoting takes effect on the next request too.
  assert.equal((await call("PATCH", `/admin/users/${target.id}/role`, { token: admin.token, body: { role: "member" } })).status, 200);
  assert.equal((await me(target.token)).body.user.role, "member");
  assert.equal((await auditRows(target.id)).length, 2);

  // An instructor gained nothing beyond their own permissions.
  assert.equal(
    (await call("PATCH", `/admin/users/${member.id}/role`, { token: instructor.token, body: { role: "member" } })).status,
    403,
  );
});

test("an administrator who is no longer one is refused immediately", async () => {
  const first = await createUser("Alpha");
  const second = await createUser("Beta");
  await changeUserRole({ actorUserId: null, targetUserId: first.id, newRole: "admin", source: "script" });
  await changeUserRole({ actorUserId: null, targetUserId: second.id, newRole: "admin", source: "script" });
  const victim = await createUser("Victim");

  assert.equal((await call("PATCH", `/admin/users/${victim.id}/role`, { token: second.token, body: { role: "moderator" } })).status, 200);
  assert.equal((await call("PATCH", `/admin/users/${second.id}/role`, { token: first.token, body: { role: "member" } })).status, 200);
  // Beta's session is still valid, but Beta is a member now.
  assert.equal((await call("PATCH", `/admin/users/${victim.id}/role`, { token: second.token, body: { role: "member" } })).status, 403);
});

test("the last administrator cannot be demoted, one by one or both at once", async () => {
  const admins = await rows("SELECT user_id FROM users WHERE role = 'admin' AND status = 'active'");
  const ours = new Set(createdUserIds);
  assert.ok(
    admins.every((a) => ours.has(a.user_id)),
    "the test database holds an administrator these tests did not create: clear it first",
  );
  // Start from no administrator of ours.
  await db.query("UPDATE users SET role = 'member' WHERE role = 'admin' AND user_id IN (?)", [createdUserIds]);

  const a = await createUser("Gamma");
  const b = await createUser("Delta");
  await changeUserRole({ actorUserId: null, targetUserId: a.id, newRole: "admin", source: "script" });

  // One administrator: the script (no acting user) cannot remove them.
  await assert.rejects(
    changeUserRole({ actorUserId: null, targetUserId: a.id, newRole: "member", source: "script" }),
    (error) => error.statusCode === 409,
  );
  assert.equal(await roleOf(a.id), "admin");
  assert.equal((await auditRows(a.id)).filter((r) => r.new_value === "member").length, 0, "a refused change leaves no audit row");

  // Two administrators demoting each other at the same moment: exactly one wins.
  for (let round = 0; round < 3; round += 1) {
    await changeUserRole({ actorUserId: null, targetUserId: b.id, newRole: "admin", source: "script" });
    const outcomes = await Promise.allSettled([
      changeUserRole({ actorUserId: a.id, targetUserId: b.id, newRole: "member" }),
      changeUserRole({ actorUserId: b.id, targetUserId: a.id, newRole: "member" }),
    ]);
    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1, `round ${round}`);
    const refused = outcomes.find((o) => o.status === "rejected");
    assert.equal(refused.reason.statusCode, 409, `round ${round}`);
    const remaining = await rows("SELECT user_id FROM users WHERE role = 'admin' AND user_id IN (?)", [[a.id, b.id]]);
    assert.equal(remaining.length, 1, `round ${round}: one administrator is left`);
    // Put the demoted one back as a member of the next round's start.
    await db.query("UPDATE users SET role = 'member' WHERE user_id IN (?)", [[a.id, b.id]]);
    await changeUserRole({ actorUserId: null, targetUserId: a.id, newRole: "admin", source: "script" });
  }
});

test("the first-administrator script promotes an existing account and records it", async () => {
  const user = await register("Founder");
  const lines = [];
  const first = await promoteToAdmin(["--email", user.email.toUpperCase()], { log: (line) => lines.push(line) });
  assert.deepEqual(first, { id: user.id, alreadyAdmin: false });
  assert.equal(await roleOf(user.id), "admin");
  assert.doesNotMatch(lines.join("\n"), /@example\.com/);

  const [entry] = await auditRows(user.id);
  assert.deepEqual(
    { actor: entry.actor_user_id, source: entry.source, old: entry.old_value, now: entry.new_value },
    { actor: null, source: "script", old: "member", now: "admin" },
  );

  const again = await promoteToAdmin(["--email", user.email], { log: (line) => lines.push(line) });
  assert.equal(again.alreadyAdmin, true);
  assert.equal((await auditRows(user.id)).length, 1);

  await assert.rejects(promoteToAdmin(["--email", `nobody-${run}@example.com`], { log: () => {} }), /Register it first/);
  const paused = await register("Frozen");
  await db.query("UPDATE users SET status = 'suspended' WHERE user_id = ?", [paused.id]);
  await assert.rejects(promoteToAdmin(["--email", paused.email], { log: () => {} }), /only an active account/);
  assert.equal(await roleOf(paused.id), "member");
});

test("there is no public way to become an administrator", async () => {
  const user = await createUser("Hopeful");
  for (const [method, url, body] of [
    ["POST", "/auth/register", { firstName: "Sneaky", lastName: "Tester", email: `sneaky-${run}@example.com`, password: PASSWORD, role: "admin" }],
    ["PATCH", `/admin/users/${user.id}/role`, { role: "admin" }],
    ["PUT", `/admin/users/${user.id}/role`, { role: "admin" }],
    ["POST", "/admin/users", { role: "admin" }],
    ["PATCH", `/auth/users/${user.id}`, { role: "admin" }],
  ]) {
    const result = await call(method, url, { token: user.token, body });
    if (result.status === 201) createdUserIds.push(result.body.user.id);
    assert.notEqual(result.status, 200, `${method} ${url}`);
  }
  assert.equal(await roleOf(user.id), "member");
  const sneaky = await one("SELECT role FROM users WHERE email = ?", [`sneaky-${run}@example.com`]);
  assert.equal(sneaky.role, "member");
});
