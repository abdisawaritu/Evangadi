import { hasPermission } from "../../lib/roles.js";

/**
 * The navigation rows a role may see. A row without `permission` is for
 * everyone. Hiding a row is a convenience: the server checks every request.
 */
export const visibleNavItems = (items, role) =>
  items.filter((item) => !item.permission || hasPermission(role, item.permission));
