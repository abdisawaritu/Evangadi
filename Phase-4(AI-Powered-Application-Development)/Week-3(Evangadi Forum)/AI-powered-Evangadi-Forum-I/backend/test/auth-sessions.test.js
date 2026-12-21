import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";

process.env.JWT_SECRET ||= "auth-sessions-test-secret";

const { default: bcrypt } = await import("bcryptjs");
const { default: jwt } = await import("jsonwebtoken");
const { db } = await import("../db/config.js");
const { createApp } = await import("../src/app.js");
const { createTestToken } = await import("../db/unit-test-session.js");

const originalExecute = db.execute;
const originalGetConnection = db.getConnection;
const originalConsoleError = console.error;

const server = createApp({}).listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;

afterEach(() => {
  db.execute = originalExecute;
  db.getConnection = originalGetConnection;
  console.error = originalConsoleError;
});
after(() => server.close());

const PASSWORD = "a-fine-test-password";
const hash = await bcrypt.hash(PASSWORD, 4);
const userRow = (overrides = {}) => ({
  user_id: 7,
  first_name: "Ada",
  last_name: "Lovelace",
  email: "ada@example.com",
  password_hash: hash,
  role: "member",
  status: "active",
  ...overrides,
});

/** Records every query; `reply(sql, params)` returns what the database would. */
const watchDatabase = (reply = () => [{ affectedRows: 0 }]) => {
  const calls = [];
  db.execute = async (sql, params) => {
    calls.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
    return reply(sql, params);
  };
  db.getConnection = async () => {
    calls.push({ sql: "getConnection" });
    throw new Error("no connection in this test");
  };
  return calls;
};

const send = async (method, url, { token, json, headers = {} } = {}) => {
  const response = await fetch(`${base}${url}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(json ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: json ? JSON.stringify(json) : undefined,
  });
  return { status: response.status, body: await response.json() };
};

const signInReply = (row) => (sql) => (sql.includes("FROM users") ? [[row]] : [{ affectedRows: 0 }]);
const sessionInsert = (calls) => calls.find((call) => call.sql.startsWith("INSERT INTO sessions"));

test("signing in starts a session with a random id, and the token names it", async () => {
  const calls = watchDatabase(signInReply(userRow({ role: "admin" })));
  const login = await send("POST", "/auth/login", {
    json: { email: "ada@example.com", password: PASSWORD },
    headers: { "User-Agent": "Test Browser/1.0" },
  });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  assert.equal(login.body.user.role, "admin");

  const claims = jwt.verify(login.body.token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  assert.match(claims.sid, /^[a-f0-9]{32}$/);
  assert.equal(claims.id, 7);
  // Nothing about the person or their rights is in the token.
  assert.deepEqual(Object.keys(claims).sort(), ["exp", "iat", "id", "sid"]);

  const insert = sessionInsert(calls);
  assert.match(insert.sql, /FROM_UNIXTIME\(\?\)/);
  assert.deepEqual(insert.params, [claims.sid, 7, claims.exp, "Test Browser/1.0"]);
});

test("every sign-in gets a new session id, and nothing in the request can choose it", async () => {
  const ids = new Set();
  for (let i = 0; i < 3; i += 1) {
    watchDatabase(signInReply(userRow()));
    const login = await send("POST", "/auth/login", {
      json: {
        email: "ada@example.com",
        password: PASSWORD,
        sid: "f".repeat(32),
        sessionId: "f".repeat(32),
        role: "admin",
      },
      headers: { "X-Session-Id": "f".repeat(32), Cookie: `sid=${"f".repeat(32)}` },
    });
    assert.equal(login.status, 200);
    ids.add(jwt.decode(login.body.token).sid);
    assert.equal(login.body.user.role, "member");
  }
  assert.equal(ids.size, 3);
  assert.equal(ids.has("f".repeat(32)), false);
});

test("a very long browser name is cut to fit the column", async () => {
  const calls = watchDatabase(signInReply(userRow()));
  await send("POST", "/auth/login", {
    json: { email: "ada@example.com", password: PASSWORD },
    headers: { "User-Agent": "A".repeat(600) },
  });
  assert.equal(sessionInsert(calls).params[3].length, 255);
});

test("a suspended account cannot sign in, and no session is created", async () => {
  const calls = watchDatabase(signInReply(userRow({ status: "suspended" })));
  const right = await send("POST", "/auth/login", { json: { email: "ada@example.com", password: PASSWORD } });
  assert.equal(right.status, 403);
  assert.equal(sessionInsert(calls), undefined);

  // With a wrong password the answer does not reveal that the account exists.
  const wrong = await send("POST", "/auth/login", { json: { email: "ada@example.com", password: "wrong-password" } });
  assert.equal(wrong.status, 401);
  assert.equal(sessionInsert(calls), undefined);
});

test("a wrong password or unknown email creates no session", async () => {
  const calls = watchDatabase(signInReply(userRow()));
  const wrong = await send("POST", "/auth/login", { json: { email: "ada@example.com", password: "nope-nope-nope" } });
  assert.equal(wrong.status, 401);
  watchDatabase(() => [[]]);
  const unknown = await send("POST", "/auth/login", { json: { email: "who@example.com", password: PASSWORD } });
  assert.equal(unknown.status, 401);
  assert.equal(sessionInsert(calls), undefined);
});

test("registration gives the member role and ignores any role in the request", async () => {
  const calls = watchDatabase((sql) => (sql.startsWith("INSERT") ? [{ insertId: 9 }] : [[]]));
  const registered = await send("POST", "/auth/register", {
    json: {
      firstName: "Grace",
      lastName: "Hopper",
      email: "grace@example.com",
      password: PASSWORD,
      role: "admin",
      status: "suspended",
    },
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.body));
  assert.equal(registered.body.user.role, "member");
  const insert = calls.find((call) => call.sql.startsWith("INSERT INTO users"));
  assert.doesNotMatch(insert.sql, /role|status/);
  assert.equal(insert.params.includes("admin"), false);
});

test("GET /auth/me needs a session and returns the server's view of the user", async () => {
  watchDatabase();
  assert.equal((await send("GET", "/auth/me")).status, 401);
  const me = await send("GET", "/auth/me", { token: createTestToken(7) });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.user, {
    id: 7,
    firstName: "Test",
    lastName: "User",
    email: "user7@example.com",
    role: "member",
    status: "active",
  });
});

test("logout ends exactly the session of the token", async () => {
  const calls = watchDatabase(() => [{ affectedRows: 1 }]);
  assert.equal((await send("POST", "/auth/logout")).status, 401);
  assert.equal(calls.length, 0);
  const result = await send("POST", "/auth/logout", { token: createTestToken(7) });
  assert.equal(result.status, 200);
  const update = calls.find((call) => call.sql.startsWith("UPDATE sessions"));
  assert.match(update.sql, /SET revoked_at = NOW\(\) WHERE session_id = \? AND user_id = \?/);
  assert.deepEqual(update.params, ["test-session-7", 7]);
});

test("logout-all ends every session of this user only", async () => {
  const calls = watchDatabase(() => [{ affectedRows: 3 }]);
  assert.equal((await send("POST", "/auth/logout-all")).status, 401);
  const result = await send("POST", "/auth/logout-all", { token: createTestToken(7) });
  assert.equal(result.status, 200);
  assert.equal(result.body.sessionsEnded, 3);
  const update = calls.find((call) => call.sql.startsWith("UPDATE sessions"));
  assert.match(update.sql, /WHERE user_id = \?/);
  assert.deepEqual(update.params, [7]);
});

test("a user lists their own sessions and the current one is marked", async () => {
  const calls = watchDatabase(() => [
    [
      { session_id: "test-session-7", created_at: "2026-12-01T10:00:00.000Z", expires_at: "2026-12-02T10:00:00.000Z", user_agent: "One" },
      { session_id: "c".repeat(32), created_at: "2026-11-30T10:00:00.000Z", expires_at: "2026-12-01T22:00:00.000Z", user_agent: null },
    ],
  ]);
  assert.equal((await send("GET", "/auth/sessions")).status, 401);
  const result = await send("GET", "/auth/sessions", { token: createTestToken(7) });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data.map((s) => [s.id, s.current]), [
    ["test-session-7", true],
    ["c".repeat(32), false],
  ]);
  assert.deepEqual(calls[0].params, [7]);
});

test("ending a session by id is limited to the user's own sessions", async () => {
  const calls = watchDatabase(() => [{ affectedRows: 0 }]);
  const token = createTestToken(7);
  const target = "d".repeat(32);

  // Someone else's session, an unknown one and one already ended all look alike.
  const refused = await send("DELETE", `/auth/sessions/${target}`, { token });
  assert.equal(refused.status, 404);
  assert.equal(refused.body.msg, "Session not found");
  assert.deepEqual(calls.find((call) => call.sql.startsWith("UPDATE sessions")).params, [target, 7]);

  assert.equal((await send("DELETE", `/auth/sessions/${target}`)).status, 401);

  for (const bad of ["abc", "D".repeat(32), "z".repeat(32), `${"d".repeat(31)}`, `${"d".repeat(33)}`]) {
    calls.length = 0;
    const result = await send("DELETE", `/auth/sessions/${bad}`, { token });
    assert.equal(result.status, 400, bad);
    assert.equal(calls.length, 0, `no database call for ${bad}`);
  }

  watchDatabase(() => [{ affectedRows: 1 }]);
  assert.equal((await send("DELETE", `/auth/sessions/${target}`, { token })).status, 200);
});

test("the old unauthenticated behaviour is kept: no token is a 401 on the forum routes", async () => {
  watchDatabase();
  for (const [method, url] of [["GET", "/questions"], ["GET", "/rag/documents"], ["POST", "/answers"]]) {
    assert.equal((await send(method, url)).status, 401, `${method} ${url}`);
  }
});
