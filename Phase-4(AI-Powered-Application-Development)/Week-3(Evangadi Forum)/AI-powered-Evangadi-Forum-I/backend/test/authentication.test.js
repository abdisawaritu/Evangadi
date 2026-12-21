import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";
import express from "express";

process.env.JWT_SECRET ||= "authentication-test-secret";

const { default: jwt } = await import("jsonwebtoken");
const { authenticateUser } = await import("../src/middleware/authentication.js");
const { requirePermission } = await import("../src/middleware/authorization.js");
const { setSessionLoader } = await import("../src/middleware/session-loader.js");
const { errorHandler } = await import("../src/middleware/error-handler.js");
const { testSessionLoader, createTestToken } = await import("../db/unit-test-session.js");

const SESSION = "a".repeat(32);
const account = (overrides = {}) => ({
  sessionId: SESSION,
  userId: 7,
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  role: "member",
  status: "active",
  ...overrides,
});
const sign = (claims = {}, options = {}, secret = process.env.JWT_SECRET) =>
  jwt.sign({ id: 7, sid: SESSION, ...claims }, secret, options);

let asked = [];
const useLoader = (result) => {
  asked = [];
  setSessionLoader(async (sessionId) => {
    asked.push(sessionId);
    if (result instanceof Error) throw result;
    return typeof result === "function" ? result(sessionId) : result;
  });
};
afterEach(() => setSessionLoader(testSessionLoader));

const authenticate = async (authorization) => {
  const req = { headers: authorization === undefined ? {} : { authorization } };
  let continued = false;
  try {
    await authenticateUser(req, {}, () => {
      continued = true;
    });
    return { continued, req };
  } catch (error) {
    return { continued, req, status: error.statusCode, message: error.message, error };
  }
};

test("a valid token for a valid session signs the request in", async () => {
  useLoader(account());
  const result = await authenticate(`Bearer ${sign()}`);
  assert.equal(result.continued, true);
  assert.deepEqual(result.req.user, {
    id: 7,
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    role: "member",
    status: "active",
    sessionId: SESSION,
  });
  assert.deepEqual(asked, [SESSION]);
});

test("role, name and status come from the session, never from the token", async () => {
  useLoader(account({ role: "member" }));
  const token = sign({ role: "admin", status: "active", firstName: "Mallory", isAdmin: true });
  const { req } = await authenticate(`Bearer ${token}`);
  assert.equal(req.user.role, "member");
  assert.equal(req.user.firstName, "Ada");
  assert.equal("isAdmin" in req.user, false);
});

test("a role change shows on the very next request", async () => {
  const token = sign();
  useLoader(account({ role: "member" }));
  assert.equal((await authenticate(`Bearer ${token}`)).req.user.role, "member");
  useLoader(account({ role: "instructor" }));
  assert.equal((await authenticate(`Bearer ${token}`)).req.user.role, "instructor");
});

test("missing, malformed, forged and expired tokens are all the same 401 and never ask for a session", async () => {
  useLoader(account());
  const none = jwt.sign({ id: 7, sid: SESSION }, "", { algorithm: "none" });
  const hs512 = jwt.sign({ id: 7, sid: SESSION }, process.env.JWT_SECRET, { algorithm: "HS512" });
  const cases = {
    "no header": undefined,
    "empty header": "",
    "wrong scheme": `Basic ${sign()}`,
    "no token": "Bearer ",
    garbage: "Bearer not-a-token",
    "another secret": `Bearer ${sign({}, {}, "some-other-secret")}`,
    expired: `Bearer ${sign({}, { expiresIn: -60 })}`,
    "algorithm none": `Bearer ${none}`,
    "another algorithm": `Bearer ${hs512}`,
  };
  for (const [name, header] of Object.entries(cases)) {
    const result = await authenticate(header);
    assert.equal(result.continued, false, name);
    assert.equal(result.status, 401, name);
    assert.equal(result.message, "Authentication invalid", name);
  }
  assert.deepEqual(asked, []);
});

test("a token without a session id is refused: tokens from before sessions no longer work", async () => {
  useLoader(account());
  for (const claims of [{ sid: undefined }, { sid: "" }, { sid: 123 }, { sid: "x".repeat(65) }, { sid: null }]) {
    const result = await authenticate(`Bearer ${sign(claims)}`);
    assert.equal(result.status, 401, JSON.stringify(claims));
  }
  const legacy = jwt.sign({ id: 7, firstName: "Old", lastName: "Token" }, process.env.JWT_SECRET, { expiresIn: "1d" });
  assert.equal((await authenticate(`Bearer ${legacy}`)).status, 401);
  assert.deepEqual(asked, []);
});

test("an ended, expired or unknown session is a 401", async () => {
  // The session lookup only returns sessions that are neither ended nor expired.
  useLoader(undefined);
  const result = await authenticate(`Bearer ${sign()}`);
  assert.equal(result.status, 401);
  assert.equal(result.message, "Authentication invalid");
});

test("a session that belongs to someone else is a 401", async () => {
  useLoader(account({ userId: 8 }));
  assert.equal((await authenticate(`Bearer ${sign({ id: 7 })}`)).status, 401);
  useLoader(account({ userId: 7 }));
  assert.equal((await authenticate(`Bearer ${sign({ id: "7" })}`)).continued, true);
});

test("a suspended or unknown-status account is refused with 403", async () => {
  for (const status of ["suspended", "banned", "", null, undefined]) {
    useLoader(account({ status }));
    const result = await authenticate(`Bearer ${sign()}`);
    assert.equal(result.continued, false, String(status));
    assert.equal(result.status, 403, String(status));
  }
});

test("a database failure is never read as permission", async () => {
  useLoader(Object.assign(new Error("connection lost"), { code: "ECONNREFUSED" }));
  const result = await authenticate(`Bearer ${sign()}`);
  assert.equal(result.continued, false);
  assert.equal(result.status, undefined, "it is not a 401: it is an unexpected error");
  assert.match(result.message, /connection lost/);
});

test("the stand-in loader used by the unit tests only accepts its own session ids", async () => {
  assert.equal((await authenticate(`Bearer ${createTestToken(5)}`)).req.user.id, 5);
  assert.equal((await authenticate(`Bearer ${sign()}`)).status, 401);
});

test("over HTTP: 401 without a session, 403 without the permission, 200 with it", async () => {
  const accounts = {
    1: account({ userId: 1, role: "member" }),
    2: account({ userId: 2, role: "instructor" }),
    3: account({ userId: 3, role: "moderator" }),
    4: account({ userId: 4, role: "admin" }),
  };
  setSessionLoader(async (sessionId) => accounts[sessionId.slice(-1)]);
  const app = express();
  app.get("/manage-users", authenticateUser, requirePermission("users.manage"), (req, res) => res.json({ ok: true }));
  app.get("/lock", authenticateUser, requirePermission("discussions.lock"), (req, res) => res.json({ ok: true }));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async (path, userId) =>
    (await fetch(base + path, {
      headers: userId ? { Authorization: `Bearer ${sign({ id: userId, sid: `${"b".repeat(31)}${userId}` })}` } : {},
    })).status;
  for (const [id, manage, lock] of [[1, 403, 403], [2, 403, 200], [3, 403, 200], [4, 200, 200]]) {
    assert.equal(await get("/manage-users", id), manage, `user ${id} manage-users`);
    assert.equal(await get("/lock", id), lock, `user ${id} lock`);
  }
  assert.equal(await get("/manage-users"), 401);
});
