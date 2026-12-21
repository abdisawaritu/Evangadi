/**
 * Roles and permissions for the screens, repeating backend/src/config/roles.js.
 * They only decide what to show: the server checks every request itself, and
 * backend/test/roles.test.js fails if the two files differ.
 */
export const ROLES = Object.freeze(["member", "instructor", "moderator", "admin"]);
export const DEFAULT_ROLE = "member";

export const ROLE_LABELS = Object.freeze({
  member: "Member",
  instructor: "Instructor",
  moderator: "Moderator",
  admin: "Admin",
});

export const STATUSES = Object.freeze(["active", "suspended"]);
export const DEFAULT_STATUS = "active";

export const PERMISSIONS = Object.freeze({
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
});

/** The label of a role; an unknown value is shown as a member. */
export const roleLabel = (role) => ROLE_LABELS[role] ?? ROLE_LABELS[DEFAULT_ROLE];

/** Does this role hold the permission? Unknown roles and permissions: no. */
export const hasPermission = (role, permission) =>
  Object.hasOwn(PERMISSIONS, permission) && PERMISSIONS[permission].includes(role);
