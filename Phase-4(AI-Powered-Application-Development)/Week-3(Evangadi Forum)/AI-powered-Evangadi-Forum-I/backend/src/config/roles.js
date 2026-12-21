// Roles, account statuses and what each role may do. The one place the rules
// live: routes ask for a permission (middleware/authorization.js), never for a
// role name. frontend/src/lib/roles.js repeats these values for the screens;
// test/roles.test.js fails if the two copies differ.

export const ROLES = Object.freeze(["member", "instructor", "moderator", "admin"]);
export const DEFAULT_ROLE = "member";

export const STATUSES = Object.freeze(["active", "suspended"]);
export const DEFAULT_STATUS = "active";

// Each permission lists the roles that hold it. Admin holds every permission;
// an instructor holds none of the moderator or administrator ones.
//
// Enforced today: users.manage (role changes). The others name features that
// later stages build; they use the same middleware when they do.
export const PERMISSIONS = Object.freeze({
  // Ask, answer other people's questions, comment, vote, report (later stages
  // add comments, votes and reports). Nobody may answer their own question or
  // vote on their own post: that is checked against ownership, not the role.
  "forum.participate": ["member", "instructor", "moderator", "admin"],
  // Own private documents and conversations; never anyone else's.
  "documents.own": ["member", "instructor", "moderator", "admin"],
  // The help assistant, and creating and following own tickets.
  "support.use": ["member", "instructor", "moderator", "admin"],
  // Categories and tags (Stage 6).
  "categories.manage": ["instructor", "admin"],
  // Lock and unlock discussions (Stage 7).
  "discussions.lock": ["instructor", "moderator", "admin"],
  // Review reports; remove and restore content (Stage 7).
  "moderation.review": ["moderator", "admin"],
  // The moderation log (Stage 7).
  "moderation.log.view": ["moderator", "admin"],
  // Users, roles and suspensions (role changes today, suspensions in Stage 7).
  "users.manage": ["admin"],
  // The full audit log and the dashboard (Stage 7).
  "audit.view": ["admin"],
  // Help documents and all tickets (Stage 9).
  "support.manage": ["admin"],
});

const permissionTable = new Map(
  Object.entries(PERMISSIONS).map(([name, roles]) => [name, new Set(roles)]),
);

export const isRole = (value) => typeof value === "string" && ROLES.includes(value);

export const isPermission = (value) => permissionTable.has(value);

/**
 * Does this role hold the permission? An unknown role or permission is refused.
 * @param {unknown} role
 * @param {string} permission
 */
export const roleHasPermission = (role, permission) =>
  isRole(role) && (permissionTable.get(permission)?.has(role) ?? false);
