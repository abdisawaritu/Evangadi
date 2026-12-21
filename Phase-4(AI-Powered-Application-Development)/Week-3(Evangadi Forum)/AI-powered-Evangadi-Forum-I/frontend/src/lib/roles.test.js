import { describe, expect, it } from "vitest";
import { PERMISSIONS, ROLES, ROLE_LABELS, hasPermission, roleLabel } from "./roles.js";

// The approved matrix, written out on purpose. The backend has a test that the
// two copies of the rules are identical.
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

describe("roles", () => {
  it("has the four approved roles and a label for each", () => {
    expect(ROLES).toEqual(["member", "instructor", "moderator", "admin"]);
    expect(ROLE_LABELS).toEqual({
      member: "Member",
      instructor: "Instructor",
      moderator: "Moderator",
      admin: "Admin",
    });
  });

  it.each(Object.entries(APPROVED))("%s is held by exactly the approved roles", (permission, allowed) => {
    for (const role of ROLES) {
      expect(hasPermission(role, permission)).toBe(allowed.includes(role));
    }
    expect(PERMISSIONS[permission]).toEqual(allowed);
  });

  it("refuses unknown roles and permissions", () => {
    for (const role of [undefined, null, "", "Admin", "owner", 1]) {
      expect(hasPermission(role, "users.manage")).toBe(false);
    }
    expect(hasPermission("admin", "no.such.permission")).toBe(false);
    expect(hasPermission("admin", "toString")).toBe(false);
  });

  it("shows an unknown role as a member", () => {
    expect(roleLabel("admin")).toBe("Admin");
    expect(roleLabel(undefined)).toBe("Member");
    expect(roleLabel("owner")).toBe("Member");
  });
});
