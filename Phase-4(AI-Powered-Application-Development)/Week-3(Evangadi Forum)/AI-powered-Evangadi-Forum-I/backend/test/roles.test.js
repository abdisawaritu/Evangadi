import assert from "node:assert/strict";
import { test } from "node:test";

process.env.JWT_SECRET ||= "roles-test-secret";

const roles = await import("../src/config/roles.js");
const { requirePermission } = await import("../src/middleware/authorization.js");
const frontendRoles = await import("../../frontend/src/lib/roles.js");

const { ROLES, PERMISSIONS, roleHasPermission, isRole, isPermission } = roles;

// The approved matrix, written out here on purpose: changing config/roles.js
// alone must break this test.
const APPROVED = {
  "forum.participate": ["member", "instructor", "moderator", "admin"],
  "documents.own": ["member", "instructor", "moderator", "admin"],
  "support.use": ["member", "instructor", "moderator", "admin"],
  "categories.manage": ["instructor", "admin"],
  "discussions.lock": ["instructor", "moderator", "admin"],
  "moderation.review": ["moderator", "admin"],
  "moderation.log.view": ["moderator", "admin"],
  "users.manage": ["admin"],
  "audit.view": ["admin"],
  "support.manage": ["admin"],
};

test("the four roles are exactly member, instructor, moderator and admin", () => {
  assert.deepEqual([...ROLES], ["member", "instructor", "moderator", "admin"]);
  assert.equal(roles.DEFAULT_ROLE, "member");
  assert.deepEqual([...roles.STATUSES], ["active", "suspended"]);
  assert.equal(roles.DEFAULT_STATUS, "active");
});

test("every role against every permission matches the approved matrix", () => {
  assert.deepEqual(Object.keys(PERMISSIONS).sort(), Object.keys(APPROVED).sort());
  for (const [permission, allowed] of Object.entries(APPROVED)) {
    for (const role of ROLES) {
      assert.equal(
        roleHasPermission(role, permission),
        allowed.includes(role),
        `${role} / ${permission}`,
      );
    }
  }
});

test("admin holds every permission; an instructor holds no moderator or admin one", () => {
  for (const permission of Object.keys(PERMISSIONS)) {
    assert.equal(roleHasPermission("admin", permission), true, permission);
  }
  for (const permission of [
    "moderation.review",
    "moderation.log.view",
    "users.manage",
    "audit.view",
    "support.manage",
  ]) {
    assert.equal(roleHasPermission("instructor", permission), false, permission);
  }
  // Moderators do not manage categories or users.
  assert.equal(roleHasPermission("moderator", "categories.manage"), false);
  assert.equal(roleHasPermission("moderator", "users.manage"), false);
});

test("unknown roles and permissions are refused", () => {
  for (const role of [undefined, null, "", "Admin", "ADMIN", "root", "superuser", 1, {}, ["admin"]]) {
    assert.equal(roleHasPermission(role, "users.manage"), false, String(role));
    assert.equal(isRole(role), false, String(role));
  }
  assert.equal(roleHasPermission("admin", "no.such.permission"), false);
  assert.equal(isPermission("users.manage"), true);
  assert.equal(isPermission("toString"), false);
  assert.equal(isPermission("__proto__"), false);
});

test("the front end repeats the backend's roles and permissions exactly", () => {
  assert.deepEqual([...frontendRoles.ROLES], [...ROLES]);
  assert.equal(frontendRoles.DEFAULT_ROLE, roles.DEFAULT_ROLE);
  assert.deepEqual([...frontendRoles.STATUSES], [...roles.STATUSES]);
  assert.equal(frontendRoles.DEFAULT_STATUS, roles.DEFAULT_STATUS);
  assert.deepEqual(
    JSON.parse(JSON.stringify(frontendRoles.PERMISSIONS)),
    JSON.parse(JSON.stringify(PERMISSIONS)),
  );
  assert.deepEqual(Object.keys(frontendRoles.ROLE_LABELS), [...ROLES]);
  for (const permission of Object.keys(PERMISSIONS)) {
    for (const role of [...ROLES, "nobody"]) {
      assert.equal(
        frontendRoles.hasPermission(role, permission),
        roleHasPermission(role, permission),
        `${role} / ${permission}`,
      );
    }
  }
});

const run = (middleware, req) => {
  let continued = false;
  let error;
  try {
    middleware(req, {}, () => {
      continued = true;
    });
  } catch (caught) {
    error = caught;
  }
  return { continued, status: error?.statusCode, message: error?.message };
};

test("requirePermission: no user is 401, a role without the permission is 403, otherwise it continues", () => {
  assert.deepEqual(run(requirePermission("users.manage"), {}), {
    continued: false,
    status: 401,
    message: "Authentication invalid",
  });

  for (const [permission, allowed] of Object.entries(APPROVED)) {
    const guard = requirePermission(permission);
    for (const role of ROLES) {
      const result = run(guard, { user: { id: 1, role } });
      if (allowed.includes(role)) {
        assert.deepEqual(result, { continued: true, status: undefined, message: undefined }, `${role} / ${permission}`);
      } else {
        assert.equal(result.continued, false, `${role} / ${permission}`);
        assert.equal(result.status, 403, `${role} / ${permission}`);
      }
    }
  }
});

test("requirePermission ignores a role the user claims in the request", () => {
  const guard = requirePermission("users.manage");
  const req = { user: { id: 1, role: "member" }, body: { role: "admin" }, headers: { "x-role": "admin" } };
  assert.equal(run(guard, req).status, 403);
  assert.equal(run(guard, { user: { id: 1, role: "owner" } }).status, 403);
  assert.equal(run(guard, { user: { id: 1 } }).status, 403);
});

test("a mistyped permission fails when the route is defined", () => {
  assert.throws(() => requirePermission("users.manages"), /Unknown permission/);
  assert.throws(() => requirePermission(undefined), /Unknown permission/);
});
